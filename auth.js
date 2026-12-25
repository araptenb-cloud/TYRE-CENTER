import { supabase } from './supabase.js';

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

/** Sends a real SMS one-time code through the Supabase phone provider. phone must be E.164 (+255...). */
export async function sendOtp(phone) {
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyOtp(phone, token) {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  return data.session;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function isAdmin(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.is_admin);
}

export function friendlyAuthError(err) {
  const message = String(err?.message || '').toLowerCase();
  if (message.includes('expired') || message.includes('invalid')) {
    return 'Msimbo si sahihi au umeisha muda. Tuma msimbo mpya.';
  }
  if (message.includes('too many') || message.includes('rate')) {
    return 'Umejaribu mara nyingi. Subiri dakika chache kisha ujaribu tena.';
  }
  if (message.includes('provider') || message.includes('sms') || message.includes('phone')) {
    return 'Huduma ya SMS haipatikani kwa sasa. Jaribu tena baadaye.';
  }
  return err?.message || 'Hitilafu imetokea. Jaribu tena.';
}
