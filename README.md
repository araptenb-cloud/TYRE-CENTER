# Tyre Center

Static tire catalogue with phone OTP login, order checkout and an admin page.
The front end is plain HTML, CSS and ES modules, so it deploys to GitHub Pages with no build step.
The backend is Supabase (Auth, Postgres, Storage).

## Project structure

```
index.html            Customer catalogue, login, checkout
admin.html            Product management (admins only)
css/styles.css        All styling
js/config.js          Supabase URL, anon key, seller phone, delivery options
js/supabase.js        Supabase client
js/auth.js            Session, phone OTP send/verify, admin check
js/login-dialog.js    OTP login dialog UI
js/catalog.js         Fetch, search, filter, render product cards
js/cart.js            Order cart (localStorage)
js/checkout.js        Delivery options, order form, place_order call, WhatsApp/SMS
js/app.js             Customer page bootstrap
js/admin.js           Admin page bootstrap
js/utils.js           DOM helpers, phone normalisation, formatting
supabase/schema.sql   Tables, RLS policies, order function, storage bucket
assets/               Placeholder image and favicon
```

## 1. Create the Supabase project

1. Create a project at https://supabase.com.
2. Open **SQL Editor**, paste the whole of `supabase/schema.sql`, and run it once on the fresh project.
3. Open **Project Settings -> API** and copy the **Project URL** and the **anon public** key into `js/config.js`.

## 2. Enable real SMS OTP

1. **Authentication -> Providers -> Phone**: turn Phone on.
2. Choose an SMS provider (Twilio, Vonage, MessageBird, or another one Supabase supports) and enter its credentials.
3. Confirm with your provider that it delivers SMS to Tanzanian numbers (+255) and what sender ID rules apply.
   Supabase cannot send SMS until a provider is configured, and this project cannot verify delivery for you.
4. In **Authentication -> Rate Limits**, keep SMS limits on. In **Attack Protection**, turn on CAPTCHA if you can. Both protect against SMS abuse.

## 3. Create the first admin

1. Run the site locally or on Pages, open `admin.html`, and sign in with your own phone number.
2. In **Authentication -> Users**, copy your user UID.
3. In the SQL Editor run:
   ```sql
   update public.profiles set is_admin = true where id = 'YOUR-UID';
   ```
4. Reload `admin.html`. You can now add tires, upload images, and turn items on or off.

## 4. Deploy to GitHub Pages

1. Create a GitHub repository and push the contents of this folder to the root of its default branch.
2. **Settings -> Pages -> Build and deployment**: Source = *Deploy from a branch*, Branch = `main` (or your default), folder = `/ (root)`.
3. In Supabase **Authentication -> URL Configuration**, add your Pages URL (for example `https://USER.github.io/REPO/`) to the Site URL and Redirect URLs.

## Security model

- The anon key in `js/config.js` is public. Security comes from Row Level Security, not from hiding the key.
- Never add the `service_role` key to this project.
- Prices and stock are checked again by the `place_order` function on the server. The totals shown in the browser are estimates only.
- Only `is_admin = true` profiles can write tires or read all orders.

## Operational notes

- Orders are stored in the `orders` table. Use **Table Editor** in Supabase to view them, or the `status` column to track them.
- Delivery fees are not calculated automatically. The seller confirms them after the order arrives.
- Product images are limited to 2 MB and are stored in the public `tire-images` bucket.
- The catalogue loads live from Supabase. It has no offline mode.
