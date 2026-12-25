import { supabase } from './supabase.js';
import { CONFIG, STOCK, TIER_RANK } from './config.js';
import { el, fmtTZS, normText } from './utils.js';

const COLUMNS = 'id,brand,tier,tier_rank,tire_size,pattern,unit_price_tzs,stock_status,image_url';

export async function fetchTires() {
  const { data, error } = await supabase
    .from('tires')
    .select(COLUMNS)
    .eq('is_active', true)
    .order('tier_rank')
    .order('brand');
  if (error) throw error;
  return data ?? [];
}

const SORTERS = {
  tier: (a, b) => a.tier_rank - b.tier_rank || a.brand.localeCompare(b.brand),
  'price-asc': (a, b) => a.unit_price_tzs - b.unit_price_tzs,
  'price-desc': (a, b) => b.unit_price_tzs - a.unit_price_tzs,
};

export function filterTires(tires, { query = '', tier = 'all', brand = '', size = '', sort = 'tier' } = {}) {
  const q = normText(query);
  const matches = tires.filter((t) =>
    (tier === 'all' || t.tier === tier) &&
    (!brand || t.brand === brand) &&
    (!size || t.tire_size === size) &&
    (!q ||
      normText(t.tire_size).includes(q) ||
      normText(t.brand).includes(q) ||
      normText(t.pattern).includes(q)),
  );
  return matches.sort(SORTERS[sort] ?? SORTERS.tier);
}

function createCard(tire, { inCart, onAdd }) {
  const stock = STOCK[tire.stock_status] ?? STOCK.in_stock;
  const soldOut = tire.stock_status === 'out_of_stock';

  const img = el('img', {
    src: tire.image_url || CONFIG.PLACEHOLDER_IMAGE,
    alt: `${tire.brand} ${tire.tire_size}`,
    loading: 'lazy',
    decoding: 'async',
    width: 400,
    height: 300,
  });
  img.addEventListener('error', () => {
    if (!img.src.endsWith(CONFIG.PLACEHOLDER_IMAGE)) img.src = CONFIG.PLACEHOLDER_IMAGE;
  });

  const badges = [el('span', { class: `tier tier-${tire.tier_rank}` }, tire.tier)];
  if (inCart) badges.push(el('span', { class: 'in-cart-badge' }, 'Kwenye oda'));

  return el('article', { class: 'card', 'data-tire-id': tire.id }, [
    el('div', { class: 'card-media' }, [img, ...badges]),
    el('div', { class: 'card-body' }, [
      el('div', { class: 'card-top' }, [
        el('span', { class: 'brand-name' }, tire.brand),
        el('span', { class: `stock stock-${stock.tone}` }, stock.label),
      ]),
      el('h3', { class: 'size' }, tire.tire_size),
      el('p', { class: 'pattern' }, tire.pattern || 'Pattern haijawekwa'),
      el('p', { class: 'price' }, fmtTZS(tire.unit_price_tzs)),
      el('button', {
        type: 'button',
        class: 'btn btn-primary btn-block',
        disabled: soldOut,
        'data-action': 'add-to-order',
        'aria-label': `Ongeza ${tire.brand} ${tire.tire_size} kwenye oda`,
        onclick: () => onAdd(tire),
      }, soldOut ? 'Imeisha' : 'Ongeza kwenye Oda'),
    ]),
  ]);
}

export function renderCatalog(container, tires, { inCart = new Set(), onAdd }) {
  container.replaceChildren(
    ...tires.map((tire) => createCard(tire, { inCart: inCart.has(tire.id), onAdd })),
  );
}
