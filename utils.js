export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/**
 * Small DOM builder. Strings are inserted as text, never as HTML,
 * so product data cannot inject markup.
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child === undefined || child === null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export const fmtTZS = (amount) => `${Number(amount || 0).toLocaleString('en-US')} TZS`;

/** Lowercase, letters and digits only. "205/55 r16" and "205/55R16" both become "20555r16". */
export const normText = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Accepts 07XX XXX XXX, 255XXXXXXXXX or +255 XXX XXX XXX. Returns "+255XXXXXXXXX" or null. */
export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (/^0[67]\d{8}$/.test(digits)) digits = `255${digits.slice(1)}`;
  else if (/^[67]\d{8}$/.test(digits)) digits = `255${digits}`;
  return /^255[67]\d{8}$/.test(digits) ? `+${digits}` : null;
}

export function errorMessage(err) {
  return err?.message || 'Hitilafu imetokea. Jaribu tena.';
}

let toastTimer;
export function toast(message, isError = false) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.className = `toast show${isError ? ' is-error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 3200);
}

/** Wires every [data-close-dialog="id"] button to close that dialog. */
export function bindCloseButtons() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-close-dialog]');
    if (button) document.getElementById(button.dataset.closeDialog)?.close();
  });
}
