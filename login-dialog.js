import { CONFIG } from './config.js';
import { $, toast, normalizePhone } from './utils.js';
import { sendOtp, verifyOtp, friendlyAuthError } from './auth.js';

const maskPhone = (phone) => `+${phone.slice(1, 4)} •••• ${phone.slice(-3)}`;

/**
 * Phone OTP login dialog. Expects #login-dialog and its child elements in the page.
 * open(next) runs next(session) after a successful verification.
 */
export function createLoginDialog({ onSuccess } = {}) {
  const dialog = $('#login-dialog');
  const phoneForm = $('#login-phone-form');
  const codeForm = $('#login-code-form');
  const phoneInput = $('#login-phone');
  const codeInput = $('#login-code');
  const sentTo = $('#login-sent-to');
  const errorEl = $('#login-error');
  const resendBtn = $('#login-resend');
  const changeBtn = $('#login-change');

  let phone = null;
  let timer = null;
  let pending = null;

  const setError = (message) => { errorEl.textContent = message || ''; };
  const setBusy = (form, busy) => {
    form.querySelectorAll('button, input').forEach((control) => {
      if (control !== resendBtn) control.disabled = busy;
    });
  };
  const stopTimer = () => { clearInterval(timer); timer = null; };

  function startCooldown() {
    stopTimer();
    let left = CONFIG.OTP_RESEND_SECONDS;
    resendBtn.disabled = true;
    const tick = () => {
      if (left <= 0) {
        resendBtn.textContent = 'Tuma tena';
        resendBtn.disabled = false;
        stopTimer();
        return;
      }
      resendBtn.textContent = `Tuma tena baada ya ${left}s`;
      left -= 1;
    };
    tick();
    timer = setInterval(tick, 1000);
  }

  function showPhoneStep() {
    stopTimer();
    phoneForm.hidden = false;
    codeForm.hidden = true;
    setError('');
  }

  function showCodeStep() {
    phoneForm.hidden = true;
    codeForm.hidden = false;
    codeInput.value = '';
    sentTo.textContent = `Msimbo wa tarakimu 6 umetumwa kwa ${maskPhone(phone)}.`;
    setError('');
    startCooldown();
    codeInput.focus();
  }

  phoneForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');
    const normalized = normalizePhone(phoneInput.value);
    if (!normalized) {
      setError('Namba si sahihi. Mfano: 07XX XXX XXX au +255 7XX XXX XXX.');
      return;
    }
    setBusy(phoneForm, true);
    try {
      await sendOtp(normalized);
      phone = normalized;
      showCodeStep();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(phoneForm, false);
    }
  });

  codeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');
    const token = codeInput.value.trim();
    if (!/^\d{6}$/.test(token)) {
      setError('Weka msimbo wa tarakimu 6.');
      return;
    }
    setBusy(codeForm, true);
    try {
      const session = await verifyOtp(phone, token);
      const next = pending;
      pending = null;
      dialog.close();
      toast('Umeingia kwa mafanikio.');
      onSuccess?.(session);
      next?.(session);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(codeForm, false);
    }
  });

  resendBtn.addEventListener('click', async () => {
    setError('');
    resendBtn.disabled = true;
    try {
      await sendOtp(phone);
      toast('Msimbo mpya umetumwa.');
      startCooldown();
    } catch (err) {
      setError(friendlyAuthError(err));
      resendBtn.disabled = false;
    }
  });

  changeBtn.addEventListener('click', showPhoneStep);
  dialog.addEventListener('close', () => {
    stopTimer();
    pending = null;
  });

  return {
    open(next) {
      pending = typeof next === 'function' ? next : null;
      phoneInput.value = '';
      showPhoneStep();
      dialog.showModal();
      phoneInput.focus();
    },
  };
}
