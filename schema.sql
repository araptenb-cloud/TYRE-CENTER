-- Tyre Center: Supabase schema, Row Level Security, storage and order function.
-- Run once on a fresh project: Dashboard -> SQL Editor -> New query -> Run.

-- ============ 1. Tables ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tires (
  id bigint generated always as identity primary key,
  brand text not null check (char_length(brand) between 1 and 60),
  tier text not null check (tier in ('Premium', 'Mid', 'Budget')),
  tier_rank smallint not null,
  tire_size text not null check (tire_size ~ '^[0-9]{3}/[0-9]{2}R[0-9]{2}[A-Z]?$'),
  pattern text,
  unit_price_tzs integer not null check (unit_price_tzs >= 0),
  stock_status text not null default 'in_stock'
    check (stock_status in ('in_stock', 'low_stock', 'backorder', 'out_of_stock')),
  is_active boolean not null default true,
  image_url text check (image_url is null or image_url ~ '^https://'),
  created_at timestamptz not null default now(),
  constraint tires_tier_rank_match check (
    (tier = 'Premium' and tier_rank = 1) or
    (tier = 'Mid' and tier_rank = 2) or
    (tier = 'Budget' and tier_rank = 3)
  )
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null check (char_length(customer_name) between 3 and 80),
  phone text not null check (phone ~ '^\+255[67][0-9]{8}$'),
  delivery_method text not null check (delivery_method in ('dar', 'upcountry', 'office')),
  region text,
  stop_or_address text,
  landmark text,
  payment_ref text,
  notes text,
  items jsonb not null,
  subtotal_tzs integer not null check (subtotal_tzs >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists tires_catalog_idx on public.tires (is_active, tier_rank, brand);
create index if not exists orders_user_idx on public.orders (user_id);

-- ============ 2. Admin check and profile creation ============
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- ============ 3. Row Level Security ============
alter table public.profiles enable row level security;
alter table public.tires enable row level security;
alter table public.orders enable row level security;

-- Profiles: users may read only their own row. Nobody can edit is_admin from the client.
create policy profiles_self_read on public.profiles
  for select to authenticated using (id = auth.uid());

-- Tires: anyone can read active tires; admins can read and write everything.
create policy tires_public_read on public.tires
  for select to anon, authenticated using (is_active);
create policy tires_admin_read on public.tires
  for select to authenticated using (public.is_admin());
create policy tires_admin_insert on public.tires
  for insert to authenticated with check (public.is_admin());
create policy tires_admin_update on public.tires
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Orders: customers read their own orders; admins read and update all. Inserts go through place_order().
create policy orders_owner_read on public.orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy orders_admin_update on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.tires to anon, authenticated;
grant insert, update on public.tires to authenticated;
grant select on public.profiles to authenticated;
grant select, update on public.orders to authenticated;

-- ============ 4. Order placement (prices and stock are checked on the server) ============
create or replace function public.place_order(p_items jsonb, p_customer jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_item     jsonb;
  v_tire     public.tires%rowtype;
  v_qty      integer;
  v_subtotal integer := 0;
  v_lines    jsonb := '[]'::jsonb;
  v_method   text := p_customer->>'delivery_method';
  v_name     text := btrim(coalesce(p_customer->>'name', ''));
  v_phone    text := coalesce(p_customer->>'phone', '');
  v_region   text := btrim(coalesce(p_customer->>'region', ''));
  v_stop     text := btrim(coalesce(p_customer->>'stop', ''));
  v_landmark text := btrim(coalesce(p_customer->>'landmark', ''));
  v_ref      text := btrim(coalesce(p_customer->>'payment_ref', ''));
  v_notes    text := btrim(coalesce(p_customer->>'notes', ''));
  v_id       bigint;
begin
  if v_uid is null then
    raise exception 'Login required';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order is empty';
  end if;
  if jsonb_array_length(p_items) > 20 then
    raise exception 'Too many items in one order';
  end if;
  if v_method not in ('dar', 'upcountry', 'office') then
    raise exception 'Invalid delivery method';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 80 then
    raise exception 'Invalid name';
  end if;
  if v_phone !~ '^\+255[67][0-9]{8}$' then
    raise exception 'Invalid phone number';
  end if;
  if v_method <> 'office' and (char_length(v_region) = 0 or char_length(v_stop) = 0) then
    raise exception 'Location details are required';
  end if;
  if char_length(v_region) > 80 or char_length(v_stop) > 160 or char_length(v_landmark) > 160
     or char_length(v_ref) > 60 or char_length(v_notes) > 300 then
    raise exception 'A field is too long';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    select * into v_tire
    from public.tires
    where id = (v_item->>'tire_id')::bigint and is_active;
    if not found then
      raise exception 'A selected tire is no longer available';
    end if;
    if v_tire.stock_status = 'out_of_stock' then
      raise exception 'Out of stock: %', v_tire.brand || ' ' || v_tire.tire_size;
    end if;

    v_qty := (v_item->>'qty')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'Invalid quantity';
    end if;

    v_subtotal := v_subtotal + v_tire.unit_price_tzs * v_qty;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'tire_id', v_tire.id,
      'brand', v_tire.brand,
      'tire_size', v_tire.tire_size,
      'pattern', v_tire.pattern,
      'unit_price_tzs', v_tire.unit_price_tzs,
      'qty', v_qty
    ));
  end loop;

  insert into public.orders (
    user_id, customer_name, phone, delivery_method, region, stop_or_address,
    landmark, payment_ref, notes, items, subtotal_tzs
  ) values (
    v_uid, v_name, v_phone, v_method,
    nullif(v_region, ''), nullif(v_stop, ''), nullif(v_landmark, ''),
    nullif(v_ref, ''), nullif(v_notes, ''), v_lines, v_subtotal
  )
  returning id into v_id;

  return jsonb_build_object('order_id', v_id, 'subtotal_tzs', v_subtotal);
end;
$$;

revoke all on function public.place_order(jsonb, jsonb) from public;
grant execute on function public.place_order(jsonb, jsonb) to authenticated;

-- ============ 5. Product image storage (public read, admin write) ============
insert into storage.buckets (id, name, public)
values ('tire-images', 'tire-images', true)
on conflict (id) do nothing;

create policy tire_images_public_read on storage.objects
  for select to anon, authenticated using (bucket_id = 'tire-images');
create policy tire_images_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'tire-images' and public.is_admin());
create policy tire_images_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'tire-images' and public.is_admin());

-- ============ 6. Make your account an admin (run AFTER you sign in once on admin.html) ============
-- update public.profiles set is_admin = true where id = 'PASTE-USER-UUID-HERE';
