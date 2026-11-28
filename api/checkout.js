// Our Moons — creates a Stripe Checkout session for one personalised print.
// Needs these environment variables in Vercel (Project → Settings → Environment Variables):
//   STRIPE_SECRET_KEY                 sk_live_... (or sk_test_... while testing)
//   STRIPE_PRICE_POSTER / STRIPE_PRICE_FRAMED / STRIPE_PRICE_CANVAS / STRIPE_PRICE_CARD   price_... IDs
//   STRIPE_SHIPPING_RATE_STANDARD     shr_... rate for orders under the free-shipping threshold
//   STRIPE_SHIPPING_RATE_FREE         shr_... $0 rate for orders at or over the threshold
//   FREE_SHIPPING_THRESHOLD           in cents, default 9900 ($99)
// Until STRIPE_SECRET_KEY and the price IDs are set, this returns 503 and the page asks people to email instead.

// Every country Stripe Checkout can ship to (from the Stripe API's AllowedCountry list).
const COUNTRIES = ["AC", "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AT", "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CV", "CW", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MK", "ML", "MM", "MN", "MO", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA", "NC", "NE", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SZ", "TA", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VN", "VU", "WF", "WS", "XK", "YE", "YT", "ZA", "ZM", "ZW", "ZZ"];

const STRIPE = 'https://api.stripe.com/v1/';
const FORMAT_PRICE = { poster: 'STRIPE_PRICE_POSTER', framed: 'STRIPE_PRICE_FRAMED', canvas: 'STRIPE_PRICE_CANVAS' };
const THEMES = ['midnight', 'ivory', 'dusk'];

function form(obj, prefix, out) {
  out = out || [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}
async function stripe(path, key, body) {
  const r = await fetch(STRIPE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: body ? form(body) : undefined
  });
  const j = await r.json();
  if (!r.ok) throw new Error((j.error && j.error.message) || 'Stripe error');
  return j;
}
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const isTime = (v) => !v || /^\d{2}:\d{2}$/.test(v);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const key = process.env.STRIPE_SECRET_KEY;
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Invalid request' });

  const format = FORMAT_PRICE[b.format] ? b.format : null;
  if (!format || !THEMES.includes(b.theme) || !isDate(b.a) || !isDate(b.b) || !isDate(b.c) || !isTime(b.ta) || !isTime(b.tb) || !isTime(b.t)) {
    return res.status(400).json({ error: 'Please check your dates and choices.' });
  }
  const priceId = process.env[FORMAT_PRICE[format]];
  const cardId = process.env.STRIPE_PRICE_CARD;
  if (!key || !priceId) return res.status(503).json({ error: 'Checkout is not configured yet.' });

  try {
    const items = [{ price: priceId, quantity: 1 }];
    if (b.card === true && cardId) items.push({ price: cardId, quantity: 1 });
    const prices = await Promise.all(items.map((i) => stripe('prices/' + encodeURIComponent(i.price), key)));
    const subtotal = prices.reduce((s, p) => s + (p.unit_amount || 0), 0);
    const threshold = parseInt(process.env.FREE_SHIPPING_THRESHOLD || '9900', 10);
    const rate = subtotal >= threshold ? process.env.STRIPE_SHIPPING_RATE_FREE : process.env.STRIPE_SHIPPING_RATE_STANDARD;

    const personalisation = {
      format, theme: b.theme, reading_card: b.card === true && cardId ? 'yes' : 'no',
      name_1: clean(b.n1, 40), birth_date_1: b.a, birth_time_1: clean(b.ta, 5) || 'unknown', birth_city_1: clean(b.pa, 120),
      name_2: clean(b.n2, 40), birth_date_2: b.b, birth_time_2: clean(b.tb, 5) || 'unknown', birth_city_2: clean(b.pb, 120),
      met_date: b.c, met_time: clean(b.t, 5) || '21:00', met_city: clean(b.city, 120),
      words: clean(b.words, 60), phases_preview: clean(b.phases, 200)
    };
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const origin = process.env.SITE_URL || (proto + '://' + req.headers.host);
    const session = await stripe('checkout/sessions', key, {
      mode: 'payment',
      line_items: items,
      shipping_address_collection: { allowed_countries: COUNTRIES },
      shipping_options: rate ? [{ shipping_rate: rate }] : undefined,
      phone_number_collection: { enabled: true },
      billing_address_collection: 'auto',
      metadata: personalisation,
      payment_intent_data: { metadata: personalisation },
      success_url: origin + '/thank-you?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/#create'
    });
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('checkout error', e && e.message);
    return res.status(502).json({ error: 'Checkout is unavailable right now.' });
  }
};
