import { supabase } from './supabase.js';
import { CONFIG, DELIVERY } from './config.js';
import { $, el, fmtTZS, normalizePhone, errorMessage, toast } from './utils.js';
import * as cart from './cart.js';

function buildMessage({ orderId, customer, lines, total }) {
  return [
    `Habari Tyre Center, naomba kuthibitisha oda #${orderId}:`,
    ...lines.map((l) => `- ${l.tire.brand} ${l.tire.tire_size} x${l.qty}`),
    `Makadirio ya jumla: ${fmtTZS(total)} (bei ya mwisho itathibitishwa na stock)`,
    `Jina: ${customer.name}`,
    `Simu: ${customer.phone}`,
    `Njia: ${DELIVERY[customer.delivery_method].label}`,
    ...(customer.region ? [`Mkoa/Eneo: ${customer.region}`] : []),
    ...(customer.stop ? [`Kituo/Anwani: ${customer.stop}`] : []),
    ...(customer.landmark ? [`Maelezo: ${customer.landmark}`] : []),
    `Ref ya malipo: ${customer.payment_ref || 'Bado'}`,
  ].join('\n');
}

export function createCheckout({ getTire }) {
  const dialog = $('#checkout-dialog');
  const form = $('#checkout-form');
  const optionsEl = $('#delivery-options');
  const summaryEl = $('#checkout-summary');
  const errorEl = $('#checkout-error');
  const submitBtn = $('#checkout-submit');
  const successDialog = $('#success-dialog');
  let method = 'dar';

  const lines = () => cart.getItems().map((item) => ({ ...item, tire: getTire(item.tire_id) }));

  function renderOptions() {
    optionsEl.replaceChildren(
      ...Object.entries(DELIVERY).map(([key, option]) =>
        el('label', { class: 'option' }, [
          el('input', {
            type: 'radio',
            name: 'delivery',
            value: key,
            checked: key === method,
            onchange: () => {
              method = key;
              applyMethod();
            },
          }),
          el('span', { class: 'option-body' }, [
            el('strong', {}, option.label),
            el('small', {}, option.hint),
          ]),
        ]),
      ),
    );
  }

  function applyMethod() {
    const option = DELIVERY[method];
    $('#location-fields').hidden = !option.needsLocation;
    $('[data-label="region"]').textContent = option.regionLabel;
    $('[data-label="stop"]').textContent = option.stopLabel;
    $('[data-label="landmark"]').textContent = option.landmarkLabel;
    form.elements.region.required = option.needsLocation;
    form.elements.stop.required = option.needsLocation;
  }

  function renderSummary() {
    const items = lines();
    if (!items.length) {
      summaryEl.replaceChildren(el('p', { class: 'muted' }, 'Oda yako ni tupu.'));
      return;
    }
    let total = 0;
    const rows = items.map((line) => {
      const { tire } = line;
      const unavailable = !tire || tire.stock_status === 'out_of_stock';
      const lineTotal = tire ? tire.unit_price_tzs * line.qty : 0;
      total += lineTotal;
      return el('div', { class: `sum-row${unavailable ? ' is-bad' : ''}` }, [
        el('div', { class: 'sum-info' }, [
          el('strong', {}, tire ? `${tire.brand} · ${tire.tire_size}` : 'Bidhaa haipatikani tena'),
          el('small', {}, tire ? `${fmtTZS(tire.unit_price_tzs)} kwa tairi` : 'Iondoe kwenye oda'),
        ]),
        el('div', { class: 'stepper' }, [
          el('button', {
            type: 'button',
            'aria-label': 'Punguza idadi',
            disabled: !tire,
            onclick: () => cart.setQty(line.tire_id, line.qty - 1),
          }, '−'),
          el('span', { 'aria-live': 'polite' }, String(line.qty)),
          el('button', {
            type: 'button',
            'aria-label': 'Ongeza idadi',
            disabled: !tire,
            onclick: () => cart.setQty(line.tire_id, line.qty + 1),
          }, '+'),
        ]),
        el('span', { class: 'sum-total' }, tire ? fmtTZS(lineTotal) : '—'),
        el('button', {
          type: 'button',
          class: 'link-btn danger',
          onclick: () => cart.removeItem(line.tire_id),
        }, 'Ondoa'),
      ]);
    });
    summaryEl.replaceChildren(
      ...rows,
      el('div', { class: 'total' }, [
        el('span', {}, 'Makadirio ya jumla'),
        el('strong', {}, fmtTZS(total)),
      ]),
    );
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? 'Inatuma…' : 'Thibitisha oda';
  }

  function showSuccess({ orderId, total, customer, lines: orderLines }) {
    const text = buildMessage({ orderId, customer, lines: orderLines, total });
    const seller = CONFIG.SELLER_PHONE;
    $('#success-order').textContent = `#${orderId}`;
    $('#success-total').textContent = fmtTZS(total);
    const wa = $('#success-wa');
    wa.href = `https://wa.me/${seller}?text=${encodeURIComponent(text)}`;
    const sms = $('#success-sms');
    sms.href = `sms:+${seller}?body=${encodeURIComponent(text)}`;
    successDialog.showModal();
  }

  function friendly(err) {
    if (/login required/i.test(err?.message || '')) return 'Tafadhali ingia tena ili kuendelea.';
    return errorMessage(err);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.textContent = '';
    const items = lines();
    if (!items.length) {
      errorEl.textContent = 'Oda yako ni tupu.';
      return;
    }
    const blocked = items.find((l) => !l.tire || l.tire.stock_status === 'out_of_stock');
    if (blocked) {
      errorEl.textContent = blocked.tire
        ? `${blocked.tire.brand} ${blocked.tire.tire_size} imeisha. Ondoa kwenye oda.`
        : 'Baadhi ya bidhaa hazipatikani tena. Ziondoe kwenye oda.';
      return;
    }

    const fd = new FormData(form);
    const option = DELIVERY[method];
    const name = String(fd.get('name') || '').trim();
    const phone = normalizePhone(fd.get('phone'));
    const region = option.needsLocation ? String(fd.get('region') || '').trim() : '';
    const stop = option.needsLocation ? String(fd.get('stop') || '').trim() : '';
    const landmark = String(fd.get('landmark') || '').trim();
    const paymentRef = String(fd.get('payment_ref') || '').trim();
    const notes = String(fd.get('notes') || '').trim();

    if (name.length < 3) {
      errorEl.textContent = 'Weka jina kamili (angalau herufi 3).';
      return;
    }
    if (!phone) {
      errorEl.textContent = 'Namba ya simu si sahihi. Mfano: 07XX XXX XXX.';
      return;
    }
    if (option.needsLocation && (!region || !stop)) {
      errorEl.textContent = `Jaza ${option.regionLabel} na ${option.stopLabel}.`;
      return;
    }

    const customer = {
      name,
      phone,
      delivery_method: method,
      region,
      stop,
      landmark,
      payment_ref: paymentRef,
      notes,
    };

    setBusy(true);
    try {
      // The server re-checks stock and recalculates prices. Client totals are only estimates.
      const { data, error } = await supabase.rpc('place_order', {
        p_items: items.map((l) => ({ tire_id: l.tire_id, qty: l.qty })),
        p_customer: customer,
      });
      if (error) throw error;
      if (!data?.order_id) throw new Error('Oda haikuhifadhiwa. Jaribu tena.');

      cart.clearCart();
      dialog.close();
      showSuccess({
        orderId: data.order_id,
        total: data.subtotal_tzs,
        customer,
        lines: items,
      });
    } catch (err) {
      errorEl.textContent = friendly(err);
    } finally {
      setBusy(false);
    }
  });

  cart.subscribe(() => {
    if (dialog.open) renderSummary();
  });

  return {
    open(user) {
      if (!cart.getItems().length) {
        toast('Oda yako ni tupu. Ongeza tairi kwanza.', true);
        return;
      }
      errorEl.textContent = '';
      renderOptions();
      applyMethod();
      renderSummary();
      if (user?.phone && !form.elements.phone.value) form.elements.phone.value = `+${user.phone}`;
      dialog.showModal();
    },
  };
}
