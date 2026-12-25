import { configured, supabase } from './supabase.js';
import { CONFIG, STOCK, TIERS, TIER_RANK } from './config.js';
import { $, el, fmtTZS, toast, errorMessage, bindCloseButtons } from './utils.js';
import { getSession, isAdmin, signOut } from './auth.js';
import { createLoginDialog } from './login-dialog.js';

bindCloseButtons();

const tireDialog = $('#tire-dialog');
const tireForm = $('#tire-form');
const tireError = $('#tire-error');
const preview = $('#tire-preview');
const saveBtn = $('#tire-save');
let tires = [];

const login = createLoginDialog({ onSuccess: () => refresh() });

function showGate(message, allowLogin) {
  $('#gate').hidden = false;
  $('#admin-view').hidden = true;
  $('#gate-msg').textContent = message;
  $('#gate-login').hidden = !allowLogin;
}

async function refresh() {
  let session = null;
  try {
    session = await getSession();
  } catch (err) {
    showGate(errorMessage(err), true);
    return;
  }
  $('#admin-logout').hidden = !session;
  if (!session) {
    showGate('Ingia kwa namba ya simu yenye ruhusa ya admin.', true);
    return;
  }
  let admin = false;
  try {
    admin = await isAdmin(session.user.id);
  } catch (err) {
    showGate(errorMessage(err), false);
    return;
  }
  if (!admin) {
    showGate('Akaunti hii haina ruhusa ya admin. Msimamizi anaweza kuiwezesha kwenye jedwali la profiles.', false);
    return;
  }
  $('#gate').hidden = true;
  $('#admin-view').hidden = false;
  await loadTires();
}

async function loadTires() {
  const status = $('#admin-status');
  status.textContent = 'Inapakia…';
  const { data, error } = await supabase
    .from('tires')
    .select('*')
    .order('tier_rank')
    .order('brand');
  if (error) {
    status.textContent = errorMessage(error);
    status.classList.add('is-error');
    return;
  }
  status.classList.remove('is-error');
  tires = data ?? [];
  status.textContent = `${tires.length} bidhaa`;
  renderList();
}

function renderList() {
  $('#admin-list').replaceChildren(
    ...tires.map((t) =>
      el('li', { class: `admin-row${t.is_active ? '' : ' is-off'}` }, [
        el('img', {
          class: 'thumb-sm',
          src: t.image_url || CONFIG.PLACEHOLDER_IMAGE,
          alt: '',
          loading: 'lazy',
          onerror: (e) => {
            if (!e.currentTarget.dataset.fb) {
              e.currentTarget.dataset.fb = '1';
              e.currentTarget.src = CONFIG.PLACEHOLDER_IMAGE;
            }
          },
        }),
        el('div', { class: 'admin-info' }, [
          el('strong', {}, `${t.brand} · ${t.tire_size}`),
          el('span', { class: 'muted' }, `${t.tier} · ${t.pattern || '—'} · ${STOCK[t.stock_status]?.label ?? t.stock_status}`),
          el('span', {}, fmtTZS(t.unit_price_tzs)),
        ]),
        el('div', { class: 'admin-actions' }, [
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', dataset: { edit: t.id } }, 'Hariri'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', dataset: { toggle: t.id } }, t.is_active ? 'Zima' : 'Washa'),
        ]),
      ]),
    ),
  );
}

function setPreview(src) {
  preview.replaceChildren();
  if (src) preview.append(el('img', { src, alt: 'Picha ya bidhaa' }));
}

function openTireDialog(tire) {
  tireForm.reset();
  tireError.textContent = '';
  const f = tireForm.elements;
  $('#tire-dialog-title').textContent = tire ? 'Hariri bidhaa' : 'Bidhaa mpya';
  f.tire_id.value = tire?.id ?? '';
  f.brand.value = tire?.brand ?? '';
  f.tire_size.value = tire?.tire_size ?? '';
  f.tier.value = tire?.tier ?? 'Mid';
  f.pattern.value = tire?.pattern ?? '';
  f.unit_price_tzs.value = tire?.unit_price_tzs ?? '';
  f.stock_status.value = tire?.stock_status ?? 'in_stock';
  f.is_active.checked = tire ? tire.is_active : true;
  tireForm.dataset.currentImage = tire?.image_url ?? '';
  setPreview(tire?.image_url ?? '');
  tireDialog.showModal();
}

async function uploadImage(file) {
  const ext = ((file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)) || 'jpg';
  const path = `tires/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const bucket = supabase.storage.from(CONFIG.STORAGE_BUCKET);
  const { error } = await bucket.upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

async function saveTire(event) {
  event.preventDefault();
  tireError.textContent = '';
  const f = tireForm.elements;
  const fail = (message) => { tireError.textContent = message; };

  const brand = f.brand.value.trim();
  const size = f.tire_size.value.trim().toUpperCase().replace(/\s+/g, '');
  const price = Number(f.unit_price_tzs.value);
  const tier = f.tier.value;
  if (!brand) return fail('Weka brand.');
  if (!/^\d{3}\/\d{2}R\d{2}[A-Z]?$/.test(size)) return fail('Ukubwa si sahihi. Mfano: 205/55R16.');
  if (!Number.isInteger(price) || price < 0) return fail('Bei lazima iwe namba kamili ya TZS.');
  if (!TIERS.includes(tier)) return fail('Chagua tier.');

  saveBtn.disabled = true;
  try {
    let imageUrl = tireForm.dataset.currentImage || null;
    const file = f.image.files[0];
    const typedUrl = f.image_url.value.trim();

    if (file) {
      if (!file.type.startsWith('image/')) return fail('Faili lazima liwe picha.');
      if (file.size > CONFIG.MAX_IMAGE_BYTES) return fail('Picha ni kubwa kuliko 2MB. Punguza ukubwa kisha ujaribu tena.');
      imageUrl = await uploadImage(file);
    } else if (typedUrl) {
      let parsed;
      try { parsed = new URL(typedUrl); } catch { return fail('Kiungo cha picha si sahihi.'); }
      if (parsed.protocol !== 'https:') return fail('Kiungo cha picha lazima kianze na https://');
      imageUrl = parsed.href;
    }

    const row = {
      brand,
      tire_size: size,
      tier,
      tier_rank: TIER_RANK[tier],
      pattern: f.pattern.value.trim() || null,
      unit_price_tzs: price,
      stock_status: f.stock_status.value,
      is_active: f.is_active.checked,
      image_url: imageUrl,
    };

    const id = f.tire_id.value;
    const result = id
      ? await supabase.from('tires').update(row).eq('id', id)
      : await supabase.from('tires').insert(row);
    if (result.error) throw result.error;

    tireDialog.close();
    toast('Bidhaa imehifadhiwa.');
    await loadTires();
  } catch (err) {
    fail(errorMessage(err));
  } finally {
    saveBtn.disabled = false;
  }
}

async function onListClick(event) {
  const editBtn = event.target.closest('[data-edit]');
  const toggleBtn = event.target.closest('[data-toggle]');
  if (editBtn) {
    openTireDialog(tires.find((t) => String(t.id) === editBtn.dataset.edit));
    return;
  }
  if (toggleBtn) {
    const tire = tires.find((t) => String(t.id) === toggleBtn.dataset.toggle);
    if (!tire) return;
    const { error } = await supabase.from('tires').update({ is_active: !tire.is_active }).eq('id', tire.id);
    if (error) toast(errorMessage(error), true);
    else {
      toast('Hali ya bidhaa imebadilishwa.');
      loadTires();
    }
  }
}

if (!configured) {
  $('#gate-msg').textContent = 'Haijasanidiwa: weka SUPABASE_URL na SUPABASE_ANON_KEY kwenye js/config.js.';
  $('#gate-login').hidden = true;
} else {
  $('#gate-login').addEventListener('click', () => login.open());
  $('#admin-logout').addEventListener('click', async () => {
    try {
      await signOut();
      location.reload();
    } catch (err) {
      toast(errorMessage(err), true);
    }
  });
  $('#new-tire').addEventListener('click', () => openTireDialog(null));
  $('#admin-list').addEventListener('click', onListClick);
  tireForm.addEventListener('submit', saveTire);
  tireForm.elements.image.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return setPreview(tireForm.dataset.currentImage || '');
    if (!file.type.startsWith('image/')) return;
    setPreview(URL.createObjectURL(file));
  });
  refresh();
}
