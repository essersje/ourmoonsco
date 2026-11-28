// PRIVATE: cost of goods and margin for every option. Protected by the admin token; never linked from the site.
// /api/admin-costs?token=...&country=US   (US, CA, GB, AU, DE or FR)
const crypto = require('crypto');
const C = require('../assets/js/catalog.js');
const gelato = require('../lib/gelato.js');
const ADMIN_HASH = 'f9aec98fa9c64057ea1d44263a3b3d1d6ffb9b4cc6de216d4adcc27d05cdeb0e';
const money = (n) => (n == null || isNaN(n) ? '   n/a' : '$' + n.toFixed(2)).padStart(8);
const pct = (n) => (isNaN(n) ? 'n/a' : Math.round(n * 100) + '%').padStart(5);

async function pool(items, size, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ error: e.message })); } }));
  return out;
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (crypto.createHash('sha256').update(url.searchParams.get('token') || '').digest('hex') !== ADMIN_HASH) return res.status(404).send('Not found');
  const country = (url.searchParams.get('country') || 'US').toUpperCase();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.statusCode = 200;
  const log = (s) => res.write(s + '\n');
  const deadline = setTimeout(() => { log('\nStopped after 55 seconds.'); res.end(); }, 55000);
  const origin = (req.headers['x-forwarded-proto'] || 'https') + '://' + req.headers.host;
  const sampleFile = origin + '/assets/img/sideboard.jpg';
  log(`OUR MOONS · COST OF GOODS · shipping to ${country} · ${new Date().toISOString().slice(0, 16)}Z · USD`);
  log('Revenue = our price + the shipping we charge ($9.95 under $99, free at $99+). COGS = Gelato product + Gelato cheapest shipping.');
  log('Stripe fee estimate: 2.9% + $0.30 (add ~1.5% for international cards). Taxes and duties excluded.\n');
  try {
    await gelato.catalogs();
    const combos = [];
    for (const size of Object.keys(C.sizes)) {
      for (const frame of Object.keys(C.frames)) for (const paper of Object.keys(C.papers)) combos.push({ format: 'framed', size, frame, paper });
      for (const paper of Object.keys(C.papers)) combos.push({ format: 'poster', size, paper });
      for (const depth of Object.keys(C.depths)) combos.push({ format: 'canvas', size, depth });
    }
    const rows = await pool(combos, 8, async (sel) => {
      const r = await gelato.resolve(sel);
      if (!r.productUid) return { sel, missing: true };
      const [price, quote] = await Promise.all([gelato.productPrice(r.productUid, country).catch(() => null), gelato.shippingQuote(r.productUid, country, sampleFile).catch((e) => ({ error: e.message }))]);
      return { sel, uid: r.productUid, price, quote };
    });
    const m2 = (n) => (n == null || isNaN(n) ? 'n/a' : '$' + n.toFixed(2));
    for (const row of rows) {
      const name = C.describe(row.sel).replace(/ \(\d+ × \d+ in\)/, '').replace(' paper', '');
      if (!row || row.missing) { log(name + '\n   MISSING Gelato product\n'); continue; }
      if (row.error) { log(name + '\n   ERROR ' + row.error + '\n'); continue; }
      const ours = C.printPrice(row.sel) / 100;
      const shipCharge = C.shippingFor(C.printPrice(row.sel)) / 100;
      const product = row.price ? row.price.price : (row.quote && row.quote.productPrice);
      const gship = row.quote && row.quote.cheapest ? row.quote.cheapest.price : NaN;
      const cogs = product + gship;
      const revenue = ours + shipCharge;
      const stripeFee = revenue * 0.029 + 0.3;
      const margin = revenue - cogs - stripeFee;
      const days = row.quote && row.quote.cheapest ? `${row.quote.cheapest.min}–${row.quote.cheapest.max} days (${row.quote.cheapest.name})` : (row.quote && row.quote.error ? 'shipping quote error' : 'n/a');
      log(name);
      log(`   Customer pays ${m2(revenue)} (${m2(ours)} + ${shipCharge ? m2(shipCharge) + ' shipping' : 'free shipping'})`);
      log(`   COGS ${m2(cogs)} = Gelato ${m2(product)} + Gelato shipping ${m2(gship)} · Stripe ~${m2(stripeFee)}`);
      log(`   MARGIN ${m2(margin)} (${pct(margin / revenue).trim()}) · Gelato delivery ${days}`);
      log('');
    }
    const errs = rows.filter((r) => r && r.quote && r.quote.error);
    if (errs.length) log('\nShipping quote error (first): ' + errs[0].quote.error);
    const raw = rows.find((r) => r && r.quote && r.quote.raw);
    if (raw && url.searchParams.get('debug')) log('\nRaw quote response: ' + JSON.stringify(raw.quote.raw).slice(0, 1500));
    // reading card add-on
    const card = await gelato.resolveCard();
    if (card.productUid) {
      const cp = await gelato.productPrice(card.productUid, country).catch(() => null);
      const cardCost = cp ? cp.price : NaN;
      log(`\nReading card (${card.productUid})\n  We charge ${money(C.card.price / 100).trim()} · Gelato product ${money(cardCost).trim()} · margin before shipping ${money(C.card.price / 100 - cardCost).trim()} (ships with the print; extra shipping not included)`);
    } else log('\nReading card: no Gelato product matched yet.');
    log('\nOther countries: add &country=CA, GB, AU, DE or FR to this link.');
  } catch (e) {
    log('\nERROR: ' + (e && e.message));
  }
  clearTimeout(deadline);
  if (!res.writableEnded) res.end();
};
