/** Order cart kept in localStorage. Only ids and quantities are stored; prices are always read from the server. */
const KEY = 'tyrecenter.cart.v1';
const MAX_QTY = 50;
const listeners = new Set();

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) => Number.isInteger(item.tire_id) && Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= MAX_QTY,
    );
  } catch {
    return [];
  }
}

let items = load();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage unavailable: cart still works for this page session */
  }
  const snapshot = getItems();
  listeners.forEach((fn) => fn(snapshot));
}

export const getItems = () => items.map((item) => ({ ...item }));

export function subscribe(fn) {
  listeners.add(fn);
  fn(getItems());
  return () => listeners.delete(fn);
}

export function addItem(tire, qty = 1) {
  const existing = items.find((item) => item.tire_id === tire.id);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
  else items.push({ tire_id: tire.id, qty: Math.min(MAX_QTY, qty) });
  persist();
}

export function setQty(tireId, qty) {
  if (qty < 1) return removeItem(tireId);
  const existing = items.find((item) => item.tire_id === tireId);
  if (!existing) return;
  existing.qty = Math.min(MAX_QTY, qty);
  persist();
}

export function removeItem(tireId) {
  items = items.filter((item) => item.tire_id !== tireId);
  persist();
}

export function clearCart() {
  items = [];
  persist();
}
