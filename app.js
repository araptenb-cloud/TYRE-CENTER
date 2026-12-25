import { configured } from './supabase.js';
import { CONFIG } from './config.js';
import { $, $$, el, fmtTZS, toast, bindCloseButtons } from './utils.js';
import { fetchTires, filterTires, renderCatalog } from './catalog.js';
import * as cart from './cart.js';
import { onAuthChange, signOut } from './auth.js';
import { createLoginDialog } from './login-dialog.js';
import { createCheckout } from './checkout.js';

bindCloseButtons();

function showStatus(message, isError = false) {
  const status = $('#status');
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

if (!configured) {
  showStatus('Huduma haijasanidiwa. Weka SUPABASE_URL na SUPABASE_ANON_KEY kwenye js/config.js.', true);
  $('#btn-login').disabled = true;
} else {
  start();
}

function start() {
  const state = {
    tires: [],
    query: '',
    tier: 'all',
    brand: '',
    size: '',
    sort: 'tier',
    user: null,
  };

  const tireById = (id) => state.tires.find((t) => t.id === id);
  const checkout = createCheckout({ getTire: tireById });
  const login = createLoginDialog();

  function updateAccount() {
    const user = state.user;
    $('#btn-login').hidden = Boolean(user);
    $('#btn-logout').hidden = !user;
    const account = $('#account');
    account.hidden = !user;
    account.textContent = user?.phone ? `+${user.phone}` : '';
  }

  function fillSelect(select, values, allLabel, current) {
    select.replaceChildren(
      el('option', { value: '' }, allLabel),
      ...values.map((value) => el('option', { value, selected: value === current }, value)),
    );
  }

  function populateFilters() {
    const brands = [...new Set(state.tires.map((t) => t.brand))].sort((a, b) => a.localeCompare(b));
    const sizes = [...new Set(state.tires.map((t) => t.tire_size))].sort();
    fillSelect($('#filter-brand'), brands, 'Brand zote', state.brand);
    fillSelect($('#filter-size'), sizes, 'Size zote', state.size);
  }

  function render() {
    const list = filterTires(state.tires, state);
    const inCart = new Set(cart.getItems().map((item) => item.tire_id));
    renderCatalog($('#catalog'), list, { inCart, onAdd: addToOrder });
    showStatus(
      list.length
        ? `${list.length} ${list.length === 1 ? 'tairi' : 'matairi'}`
        : 'Hakuna tairi linalolingana na utafutaji wako.',
    );
    $$('.chip').forEach((chip) => {
      const on = chip.dataset.tier === state.tier;
      chip.classList.toggle('is-on', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  }

  function addToOrder(tire) {
    cart.addItem(tire, 1);
    toast(`${tire.brand} ${tire.tire_size} imeongezwa kwenye oda.`);
  }

  function updateCartBar(items) {
    const count = items.reduce((sum, item) => sum + item.qty, 0);
    const total = items.reduce((sum, item) => {
      const tire = tireById(item.tire_id);
      return sum + (tire ? tire.unit_price_tzs * item.qty : 0);
    }, 0);
    $('#cart-bar').hidden = count === 0;
    document.body.classList.toggle('has-cart', count > 0);
    $('#cart-count').textContent = `${count} bidhaa`;
    $('#cart-total').textContent = `${fmtTZS(total)} (makadirio)`;
  }

  onAuthChange((session) => {
    state.user = session?.user ?? null;
    updateAccount();
  });

  $('#btn-login').addEventListener('click', () => login.open());
  $('#btn-logout').addEventListener('click', async () => {
    try {
      await signOut();
      toast('Umetoka kwenye akaunti.');
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#cart-open').addEventListener('click', () => {
    if (state.user) checkout.open(state.user);
    else login.open((session) => checkout.open(session?.user));
  });

  $('#search').addEventListener('input', (e) => { state.query = e.target.value; render(); });
  $('#filter-brand').addEventListener('change', (e) => { state.brand = e.target.value; render(); });
  $('#filter-size').addEventListener('change', (e) => { state.size = e.target.value; render(); });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; render(); });
  $('.chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-tier]');
    if (!chip) return;
    state.tier = chip.dataset.tier;
    render();
  });

  $('#office-text').textContent = CONFIG.OFFICE_ADDRESS;
  if (CONFIG.OFFICE_MAP_URL) {
    const map = $('#office-map');
    map.href = CONFIG.OFFICE_MAP_URL;
    map.hidden = false;
  }

  cart.subscribe((items) => {
    updateCartBar(items);
    if (state.tires.length) render();
  });

  fetchTires()
    .then((tires) => {
      state.tires = tires;
      populateFilters();
      render();
    })
    .catch((err) => {
      console.error(err);
      showStatus('Imeshindikana kupakia katalogi. Angalia muunganisho na ujaribu tena.', true);
    });
}
