// Our Moons — creates a Stripe Checkout session for one personalised print.
// Prices come from assets/js/catalog.js (the same file the website shows), so nothing
// needs to be created in Stripe. Vercel environment variables:
//   STRIPE_SECRET_KEY   sk_test_... while testing, sk_live_... to take real orders (required)
//   SITE_URL            optional, e.g. https://ourmoonsco.com
// Without STRIPE_SECRET_KEY this returns 503 and the page asks people to email instead.

const C = require('../assets/js/catalog.js');

const stripe = require('../lib/stripe.js');
const ev = require('../lib/events.js');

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
  // We ship to the US only. Standard shipping, plus paid Express for framed prints and canvas.
  // Delivery estimates are Gelato's US order-to-door times (printing included), in calendar days.
  const expressPrice = C.expressPrice(sel);
  const offerExpress = expressPrice != null;
  const span = (d) => ({ minimum: { unit: 'day', value: d[0] }, maximum: { unit: 'day', value: d[1] } });
  const shippingOptions = [{ shipping_rate_data: {
    type: 'fixed_amount',
    display_name: shipping ? 'Standard shipping' : 'Free standard shipping',
    fixed_amount: { amount: shipping, currency: C.currency }, delivery_estimate: span(C.express.standardDays[sel.format]), tax_behavior: 'exclusive',
    metadata: { gelato_method: 'normal' }
  } }];
  if (offerExpress) shippingOptions.push({ shipping_rate_data: {
    type: 'fixed_amount', display_name: C.express.name,
    fixed_amount: { amount: expressPrice, currency: C.currency }, delivery_estimate: span(C.express.days[sel.format]), tax_behavior: 'exclusive',
    metadata: { gelato_method: 'express' }
  } });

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
  // For the /admin dashboard: which (anonymous) visitor, campaign and landing page led to this order.
  // Orders from your own browser (marked when you log into /admin) are tagged internal and left out.
  const internal = ev.isInternal(req);
  const om = b.om && typeof b.om === 'object' ? b.om : {};
  Object.assign(personalisation, ev.attribution(om.attr), {
    vid: ev.validVid(om.vid) ? om.vid : '',
    device: ev.deviceFromUA(req.headers['user-agent']),
    country: clean(req.headers['x-vercel-ip-country'], 4),
    internal: internal ? '1' : ''
  });
  // TikTok Events API: only if she accepted marketing cookies and her browser sends no GPC signal.
  const ads = b.ads && typeof b.ads === 'object' ? b.ads : {};
  const gpc = String(req.headers['sec-gpc'] || '') === '1';
  if (ads.mk === true && !gpc && !internal) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    personalisation.tt_ok = '1';
    personalisation.tt_ttp = /^[A-Za-z0-9._|-]{1,200}$/.test(ads.ttp || '') ? ads.ttp : '';
    personalisation.tt_clid = /^[A-Za-z0-9._-]{1,300}$/.test(ads.ttclid || '') ? ads.ttclid : '';
    personalisation.tt_ip = clean(req.headers['x-real-ip'] || fwd, 64);
    personalisation.tt_ua = clean(req.headers['user-agent'], 400);
    personalisation.tt_url = clean(req.headers.referer, 400);
  }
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
      shipping_address_collection: { allowed_countries: C.shipsTo },
      shipping_options: shippingOptions,
      phone_number_collection: { enabled: true },
      billing_address_collection: 'auto',
      custom_text: { submit: { message: (offerExpress ? 'Printed and shipped in the US. Need it sooner? Choose Express shipping above. ' : 'Printed and shipped in the US, tracked to your door. ') + 'Personalised items can’t be returned for a change of mind.' } },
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
