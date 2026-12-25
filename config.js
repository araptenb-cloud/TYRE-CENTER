/**
 * Tyre Center configuration.
 * Replace the two Supabase values with your project's values
 * (Supabase Dashboard -> Project Settings -> API).
 *
 * The anon key is PUBLIC by design. Data safety comes from Row Level Security
 * defined in supabase/schema.sql. Never put the service_role key in this project.
 */
export const CONFIG = Object.freeze({
  SUPABASE_URL: 'https://qtvhgbwkwxnwxuagzket.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_qAClUVBzZJanlwAgrogNBQ_ELxdYtIW',
  SELLER_PHONE: '255765596581',
  OFFICE_ADDRESS: 'Ofisi kuu, Dar es Salaam (weka anwani kamili hapa)',
  OFFICE_MAP_URL: '',
  STORAGE_BUCKET: 'tire-images',
  MAX_IMAGE_BYTES: 2 * 1024 * 1024,
  OTP_RESEND_SECONDS: 45,
  PLACEHOLDER_IMAGE: 'assets/placeholder-tire.svg',
});

export const isConfigured = () =>
  !CONFIG.SUPABASE_URL.includes('YOUR-PROJECT-REF') &&
  !CONFIG.SUPABASE_ANON_KEY.includes('YOUR-SUPABASE-ANON-KEY');

export const TIERS = Object.freeze(['Premium', 'Mid', 'Budget']);
export const TIER_RANK = Object.freeze({ Premium: 1, Mid: 2, Budget: 3 });

export const STOCK = Object.freeze({
  in_stock: { label: 'Ipo stock', tone: 'ok' },
  low_stock: { label: 'Stock chache', tone: 'warn' },
  backorder: { label: 'Inasubiri stock', tone: 'wait' },
  out_of_stock: { label: 'Imeisha', tone: 'out' },
});

export const DELIVERY = Object.freeze({
  dar: {
    label: 'Dar Delivery',
    hint: 'Tunasafirisha ndani ya Dar es Salaam. Gharama itathibitishwa na muuzaji.',
    needsLocation: true,
    regionLabel: 'Eneo (Wilaya / Kata)',
    stopLabel: 'Mtaa / anwani kamili',
    landmarkLabel: 'Alama ya kutambulika (hiari)',
  },
  upcountry: {
    label: 'Mikoani (Upcountry)',
    hint: 'Tunatuma kwa basi au kampuni ya usafirishaji. Gharama inategemea mkoa na uzito.',
    needsLocation: true,
    regionLabel: 'Mkoa',
    stopLabel: 'Kituo cha basi / kampuni ya usafirishaji',
    landmarkLabel: 'Wilaya na maelezo ya ziada (hiari)',
  },
  office: {
    label: 'Ofisini (Pickup)',
    hint: 'Chukua ofisini baada ya muuzaji kuthibitisha stock. Ramani iko kwenye ukurasa mkuu.',
    needsLocation: false,
    regionLabel: '',
    stopLabel: '',
    landmarkLabel: '',
  },
});
