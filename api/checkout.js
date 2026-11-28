// Our Moons — creates a Stripe Checkout session for one personalised print.
// Prices come from assets/js/catalog.js (the same file the website shows), so nothing
// needs to be created in Stripe. Vercel environment variables:
//   STRIPE_SECRET_KEY   sk_test_... while testing, sk_live_... to take real orders (required)
//   SITE_URL            optional, e.g. https://ourmoonsco.com
// Without STRIPE_SECRET_KEY this returns 503 and the page asks people to email instead.

const C = require('../assets/js/catalog.js');

// Every country Stripe Checkout can ship to (from the Stripe API's AllowedCountry list).
const COUNTRIES = ["AC", "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AT", "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CV", "CW", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MK", "ML", "MM", "MN", "MO", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA", "NC", "NE", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SZ", "TA", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VN", "VU", "WF", "WS", "XK", "YE", "YT", "ZA", "ZM", "ZW", "ZZ"];

const stripe = require('../lib/stripe.js');

// How the Stripe page looks: our name, colours and icon instead of the account's defaults.
const BRANDING = {
  display_name: 'Our Moons', background_color: '#F7F2EA', button_color: '#141B2D', border_style: 'rounded'
};
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const isTime = (v) => !v || /^\d{2}:\d{2}$/.test(v);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // GET /api/checkout: a quick health check of the Stripe set-up (never shows the key).
  if (req.method === 'GET') {
    const c = await stripe.check();
    return res.status(200).json({ checkout: c.works ? 'ready' : 'not working', key: c.type, key_preview: c.masked, live: c.live, had_extra_spaces: c.hadSpaces || undefined, problem: c.error });
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Invalid request' });
  if (!C.formats[b.format] || !C.sizes[b.size] || !C.themes[b.theme] || !isDate(b.a) || !isDate(b.b) || !isDate(b.c) || !isTime(b.ta) || !isTime(b.tb) || !isTime(b.t)) {
    return res.status(400).json({ error: 'Please check your dates and choices.' });
  }
  const info = stripe.keyInfo();
  if (!info.ok) return res.status(503).json({ error: 'Checkout is not set up yet.', detail: info.set ? 'The Stripe key in Vercel is not a secret key.' : 'STRIPE_SECRET_KEY is missing in Vercel.' });

  // Re-price on the server from the catalog; never trust prices sent by the browser.
  const sel = C.normalise({ format: b.format, size: b.size, frame: b.frame, paper: b.paper, depth: b.depth });
  const subtotal = C.subtotal(sel);
  const shipping = C.shippingFor(subtotal);
  const z = C.sizes[sel.size];
  const est = { minimum: { unit: 'business_day', value: 9 }, maximum: { unit: 'business_day', value: 13 } };

  const personalisation = {
    format: sel.format, size: sel.size, size_label: z.cm, frame: sel.frame || '', paper: sel.paper || '', depth: sel.depth || '',
    theme: b.theme,
    name_1: clean(b.n1, 40), birth_date_1: b.a, birth_time_1: clean(b.ta, 5) || 'unknown', birth_city_1: clean(b.pa, 120),
    name_2: clean(b.n2, 40), birth_date_2: b.b, birth_time_2: clean(b.tb, 5) || 'unknown', birth_city_2: clean(b.pb, 120),
    met_date: b.c, met_time: clean(b.t, 5) || '21:00', met_city: clean(b.city, 120),
    words: clean(b.words, 60), phases_preview: clean(b.phases, 200),
    lead: /^[A-Za-z0-9~._-]{0,400}$/.test(b.lead || '') ? (b.lead || '') : '',
    units: b.miles ? 'miles' : 'km'
  };
  const items = [{
    quantity: 1,
    price_data: {
      currency: C.currency, unit_amount: C.printPrice(sel), tax_behavior: 'exclusive',
      product_data: { name: 'Three Moons print: ' + C.formats[sel.format].name, description: C.describe(sel) + '. For ' + personalisation.name_1 + ' & ' + personalisation.name_2 + '.' }
    }
  }];

  try {
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const origin = process.env.SITE_URL || (proto + '://' + req.headers.host);
    const params = {
      mode: 'payment',
      line_items: items,
      shipping_address_collection: { allowed_countries: COUNTRIES },
      shipping_options: [{ shipping_rate_data: {
        type: 'fixed_amount', display_name: shipping ? 'Worldwide shipping' : 'Free worldwide shipping',
        fixed_amount: { amount: shipping, currency: C.currency }, delivery_estimate: est, tax_behavior: 'exclusive'
      } }],
      phone_number_collection: { enabled: true },
      billing_address_collection: 'auto',
      custom_text: { submit: { message: 'Made to order in 2–3 business days, delivered in 7–10 business days. Personalised items can’t be returned for a change of mind.' } },
      metadata: personalisation,
      payment_intent_data: { metadata: personalisation, statement_descriptor_suffix: 'OUR MOONS' },
      success_url: origin + '/thank-you?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/customize?step=review'
    };
    let session;
    try {
      session = await stripe.post('checkout/sessions', Object.assign({ branding_settings: BRANDING }, params));
    } catch (e) {
      // Older API versions or accounts may not accept some extras: retry with just the essentials.
      if (e.status !== 400 || !/branding_settings|statement_descriptor/.test((e.param || '') + ' ' + e.message)) throw e;
      console.warn('checkout: retrying without extras:', e.message);
      delete params.payment_intent_data.statement_descriptor_suffix;
      session = await stripe.post('checkout/sessions', params);
    }
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('checkout error', e && e.message);
    return res.status(502).json({ error: 'Checkout is unavailable right now.', detail: e && e.message });
  }
};
