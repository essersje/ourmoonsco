// PRIVATE admin dashboard: Gelato product mapping, cost of goods and margins, and diagnostics.
// /api/admin?token=...&country=US   Never linked from the site; the token's hash is below.
const stripe = require('../lib/stripe.js');
const crypto = require('crypto');
const C = require('../assets/js/catalog.js');
const gelato = require('../lib/gelato.js');
const ADMIN_HASH = 'f9aec98fa9c64057ea1d44263a3b3d1d6ffb9b4cc6de216d4adcc27d05cdeb0e';
const COUNTRIES = { US: 'United States', CA: 'Canada', GB: 'United Kingdom', AU: 'Australia', DE: 'Germany', FR: 'France' };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (n) => (n == null || isNaN(n) ? '—' : '$' + Number(n).toFixed(2));
async function pool(items, size, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ error: e.message })); } }));
  return out;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timed out')), ms))]);

const CSS = `
:root{--ink:#141B2D;--cream:#F7F2EA;--card:#fff;--line:#E6DDCD;--muted:#5B6070;--gold:#7A5B24;--good:#2F6B3A;--goodbg:#E5F0E2;--warn:#8A5A00;--warnbg:#FFF1CC;--bad:#9B2C2C;--badbg:#FBE3E1}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--cream);color:var(--ink)}
.wrap{max-width:1100px;margin:0 auto;padding:20px 16px 60px}
header{background:var(--ink);color:#F3EBDD;padding:18px 16px}header .wrap{padding:0 16px}
h1{font:500 26px/1.2 Georgia,serif;margin:0}h2{font:500 22px/1.2 Georgia,serif;margin:32px 0 12px}
.sub{color:#C9C2B4;font-size:13px;margin-top:4px}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.tabs a{padding:8px 14px;border-radius:999px;border:1px solid var(--line);background:#fff;color:var(--ink);text-decoration:none;font-size:14px}
.tabs a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{padding:6px 12px;border-radius:999px;font-size:13px;background:#fff;border:1px solid var(--line)}
.chip.ok{background:var(--goodbg);color:var(--good);border-color:transparent}.chip.warn{background:var(--warnbg);color:var(--warn);border-color:transparent}.chip.bad{background:var(--badbg);color:var(--bad);border-color:transparent}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:16px}
.stat{background:#fff;border-radius:14px;padding:14px 16px;border:1px solid var(--line)}.stat b{display:block;font:500 24px Georgia,serif}.stat span{font-size:13px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.opt{background:#fff;border-radius:14px;border:1px solid var(--line);padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.opt h3{margin:0;font-size:15px;font-weight:600}.opt .top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.badge{font-size:11px;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:999px;white-space:nowrap}
.badge.ok{background:var(--goodbg);color:var(--good)}.badge.warn{background:var(--warnbg);color:var(--warn)}.badge.bad{background:var(--badbg);color:var(--bad)}
table{width:100%;border-collapse:collapse;font-size:14px}td{padding:3px 0}td:last-child{text-align:right;font-variant-numeric:tabular-nums}
tr.total td{border-top:1px solid var(--line);padding-top:6px;font-weight:600}
.margin{display:flex;justify-content:space-between;align-items:baseline;padding:8px 10px;border-radius:10px;background:var(--goodbg);color:var(--good);font-weight:600}
.margin.low{background:var(--warnbg);color:var(--warn)}.margin.neg{background:var(--badbg);color:var(--bad)}
.uid{font:11px/1.4 ui-monospace,Menlo,monospace;color:var(--muted);word-break:break-all}
.note{font-size:13px;color:var(--muted)}
details{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin-bottom:10px}summary{cursor:pointer;font-weight:600}
pre{white-space:pre-wrap;word-break:break-all;font:12px/1.5 ui-monospace,Menlo,monospace;background:var(--cream);padding:10px;border-radius:8px;margin:8px 0 0}
`;

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const token = url.searchParams.get('token') || '';
  if (crypto.createHash('sha256').update(token).digest('hex') !== ADMIN_HASH) return res.status(404).send('Not found');
  const country = COUNTRIES[(url.searchParams.get('country') || 'US').toUpperCase()] ? (url.searchParams.get('country') || 'US').toUpperCase() : 'US';
  const origin = (req.headers['x-forwarded-proto'] || 'https') + '://' + req.headers.host;

  // /api/admin?token=...&country=US&shipping=json  Every Gelato shipping method (standard and express)
  // for one product per format and size, as JSON. Used to set the Express shipping prices in catalog.js.
  if (url.searchParams.get('shipping') === 'json') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const out = { country, live_orders: process.env.GELATO_ORDER_TYPE !== 'draft', quotes: {} };
      const picks = [];
      for (const size of Object.keys(C.sizes)) {
        picks.push({ format: 'framed', size, frame: 'natural', paper: 'premium' }, { format: 'poster', size, paper: 'premium' }, { format: 'canvas', size, depth: 'slim' });
      }
      await withTimeout(gelato.catalogs(), 40000);
      await Promise.all(picks.map(async (sel) => {
        const r = await gelato.resolve(sel);
        const k = sel.format + ':' + sel.size;
        if (!r.productUid) { out.quotes[k] = { error: 'no product' }; return; }
        const [q, price] = await Promise.all([
          withTimeout(gelato.shippingQuote(r.productUid, country, origin + '/assets/img/sideboard.jpg'), 25000).catch((e) => ({ error: e.message })),
          withTimeout(gelato.productPrice(r.productUid, country), 15000).catch((e) => ({ error: e.message }))
        ]);
        out.quotes[k] = { productUid: r.productUid, productPrice: price && price.price, fulfillmentCountry: q.fulfillmentCountry, methods: q.methods, error: q.error };
      }));
      return res.status(200).json(out);
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }
  const sampleFile = origin + '/assets/img/sideboard.jpg';
  const started = Date.now();

  // Send the top of the page straight away so it never looks stuck.
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Our Moons admin</title><style>${CSS}</style></head><body>
<header><div class="wrap"><h1>Our Moons · Admin</h1><div class="sub">Gelato products, cost of goods and margins. Private: don’t share this link.</div></div></header><div class="wrap">
<p class="note" style="margin-top:16px">Reading your Gelato catalog and prices… this takes up to 20 seconds.</p>`);

  let cat = null, fatal = '';
  try { cat = await withTimeout(gelato.catalogs(), 30000); } catch (e) { fatal = e.message; }

  const combos = [];
  for (const format of ['framed', 'poster', 'canvas']) for (const size of Object.keys(C.sizes)) {
    if (format === 'framed') for (const frame of Object.keys(C.frames)) for (const paper of Object.keys(C.papers)) combos.push({ format, size, frame, paper });
    if (format === 'poster') for (const paper of Object.keys(C.papers)) combos.push({ format, size, paper });
    if (format === 'canvas') for (const depth of Object.keys(C.depths)) combos.push({ format, size, depth });
  }
  let rows = [];
  if (cat) {
    const resolved = await Promise.all(combos.map(async (sel) => ({ sel, r: await gelato.resolve(sel) })));
    // One shipping quote per format and size (frame and paper don't change shipping).
    const quoteKeys = {};
    resolved.forEach((x) => { if (x.r.productUid) { const k = x.sel.format + ':' + x.sel.size; if (!quoteKeys[k]) quoteKeys[k] = x.r.productUid; } });
    const quotes = {};
    await Promise.all(Object.entries(quoteKeys).map(async ([k, uid]) => {
      quotes[k] = await withTimeout(gelato.shippingQuote(uid, country, sampleFile), 20000).catch((e) => ({ error: e.message }));
    }));
    rows = await pool(resolved, 10, async (x) => {
      if (!x.r.productUid) return x;
      const price = await withTimeout(gelato.productPrice(x.r.productUid, country), 15000).catch((e) => ({ error: e.message }));
      return Object.assign(x, { price, quote: quotes[x.sel.format + ':' + x.sel.size] });
    });
  }

  // ---------- page ----------
  const matched = rows.filter((x) => x.r && x.r.productUid).length;
  const margins = [];
  // Lowest whole-dollar print price giving at least 50% margin, given costs (product + Gelato shipping).
  const need50 = (cogs) => {
    for (let p = 1; p < 2000; p++) { const r = p + C.shippingFor(p * 100) / 100; if ((r - cogs - (r * 0.029 + 0.3)) / r >= 0.5) return p; }
    return NaN;
  };
  // Express: what the customer pays (catalog.js), what Gelato charges, and the whole-order margin with it.
  const expressLine = (x, product) => {
    const ex = C.expressPrice(x.sel), q = x.quote && x.quote.express;
    if (ex == null) return '<div class="note">Express: not offered</div>';
    if (!q) return '<div class="note" style="color:var(--warn)">Express: offered at ' + $(ex / 100) + ', but Gelato quoted no express service here</div>';
    const rev = C.printPrice(x.sel) / 100 + ex / 100, cost = product + q.price, m = rev - cost - (rev * 0.029 + 0.3), pct = m / rev;
    return `<div class="note"${pct < 0.5 ? ' style="color:var(--warn)"' : ''}>Express: customer pays ${$(ex / 100)}, Gelato ${$(q.price)} (${esc(q.name)}, ${q.min}–${q.max} days) · margin ${Math.round(pct * 100)}%</div>`;
  };
  const optCard = (x) => {
    const name = C.describe(x.sel).replace(/ \(\d+ × \d+ in\)/, '').replace(' paper', '');
    if (!x.r || !x.r.productUid) return `<div class="opt"><div class="top"><h3>${esc(name)}</h3><span class="badge bad">No match</span></div><div class="note">No Gelato product found in this size. See diagnostics below.</div></div>`;
    const ours = C.printPrice(x.sel) / 100, ship = C.shippingFor(C.printPrice(x.sel)) / 100, revenue = ours + ship;
    const product = x.price && !x.price.error ? x.price.price : (x.quote && x.quote.productPrice);
    const gship = x.quote && x.quote.cheapest ? x.quote.cheapest.price : NaN;
    const cogs = product + gship, fee = revenue * 0.029 + 0.3, margin = revenue - cogs - fee, pct = margin / revenue;
    if (!isNaN(margin)) margins.push(pct);
    const cls = isNaN(margin) ? 'low' : margin < 0 ? 'neg' : pct < 0.5 ? 'low' : '';
    const badge = x.r.warn ? `<span class="badge warn">Check</span>` : `<span class="badge ok">Matched</span>`;
    const delivery = x.quote && x.quote.cheapest ? `${esc(x.quote.cheapest.name || 'Standard')}: ${x.quote.cheapest.min}–${x.quote.cheapest.max} days${x.quote.fulfillmentCountry ? ', made in ' + esc(x.quote.fulfillmentCountry) : ''}` : (x.quote && x.quote.error ? 'Shipping quote error: ' + esc(x.quote.error).slice(0, 140) : x.skipped ? 'Not priced (ran out of time, reload)' : 'No shipping quote');
    return `<div class="opt"><div class="top"><h3>${esc(name)}</h3>${badge}</div>
<table><tr><td>Customer pays</td><td>${$(revenue)}</td></tr>
<tr><td class="note">&nbsp; ${$(ours)} + ${ship ? $(ship) + ' shipping' : 'free shipping'}</td><td></td></tr>
<tr><td>Gelato product</td><td>${$(product)}</td></tr><tr><td>Gelato shipping</td><td>${$(gship)}</td></tr>
<tr><td>Stripe fee (est.)</td><td>${$(fee)}</td></tr><tr class="total"><td>Total cost</td><td>${$(cogs + fee)}</td></tr></table>
<div class="margin ${cls}"><span>Margin</span><span>${$(margin)} · ${isNaN(pct) ? '—' : Math.round(pct * 100) + '%'}</span></div>
${!isNaN(pct) && pct < 0.5 ? `<div class="note" style="color:var(--warn)">Price for 50% margin: ${$(need50(cogs))}</div>` : ''}
<div class="note">${delivery}</div>${expressLine(x, product)}${x.r.warn ? `<div class="note" style="color:var(--warn)">${esc(x.r.warn)}</div>` : ''}
<div class="uid">${esc(x.r.productUid)}</div></div>`;
  };
  const section = (format, title) => `<h2>${title}</h2><div class="grid">${rows.filter((x) => x.sel.format === format).map(optCard).join('')}</div>`;
  const sectionsHtml = rows.length ? section('framed', 'Framed prints') + section('poster', 'Posters') + section('canvas', 'Canvas') : '';
  const avg = margins.length ? Math.round(margins.reduce((a, b) => a + b, 0) / margins.length * 100) + '%' : '—';
  const stripeCheck = await stripe.check().catch((e) => ({ works: false, error: e.message }));
  const chip = (ok, text, warn) => `<span class="chip ${ok ? (warn ? 'warn' : 'ok') : 'bad'}">${esc(text)}</span>`;
  const live = process.env.GELATO_ORDER_TYPE !== 'draft';


  const diag = cat ? Object.entries(cat.diag || {}).map(([k, d]) => `<details open><summary>${esc(k)} · catalog “${esc(d.catalog || 'none')}” · ${d.count != null ? d.count + ' products in our sizes' : 'no products'}${d.error ? ' · ERROR' : ''}</summary>
<pre>${esc(JSON.stringify({ error: d.error, firstTryError: d.firstTryError, sizeValuesFound: d.sizeValues, filterAttempts: d.filterAttempts, sampleInOurSizes: d.sample, sampleAttributes: d.sampleAttributes, firstProductInCatalog: d.sampleWholeCatalog }, null, 2))}</pre>
<pre>${esc(Object.entries(d.attributes || {}).map(([a, v]) => a + ': ' + v.join(', ')).join('\n'))}</pre></details>`).join('') : '';
  const html = `
<div class="chips">${chip(stripeCheck.works, stripeCheck.works ? 'Stripe checkout ready (' + stripeCheck.type + ')' : 'Stripe: ' + (stripeCheck.error || 'not working'))}${chip(!!process.env.GELATO_API_KEY, 'Gelato key ' + (process.env.GELATO_API_KEY ? 'set' : 'missing'))}${chip(true, live ? 'Orders go straight to production' : 'Orders arrive in Gelato as drafts', !live)}</div>
<div class="tabs">${Object.entries(COUNTRIES).map(([c, n]) => `<a class="${c === country ? 'on' : ''}" href="?token=${encodeURIComponent(token)}&country=${c}">${n}</a>`).join('')}</div>
${fatal ? `<div class="opt" style="border-color:var(--bad)"><h3 style="color:var(--bad)">Couldn’t read the Gelato catalog</h3><div class="note">${esc(fatal)}</div></div>` : ''}
${cat ? Object.entries(cat.diag || {}).filter(([, d]) => d.error || d.firstTryError).map(([k, d]) => `<div class="opt" style="border-color:var(--bad);margin-bottom:10px"><h3 style="color:var(--bad)">Gelato error · ${esc(k)} (catalog “${esc(d.catalog || 'none')}”)</h3><pre>${esc([d.error, d.firstTryError && 'First try: ' + d.firstTryError].filter(Boolean).join('\n\n'))}</pre></div>`).join('') : ''}
<div class="stats"><div class="stat"><b>${matched} / ${combos.length}</b><span>options matched to Gelato</span></div>
<div class="stat"><b>${avg}</b><span>average margin, shipping to ${esc(COUNTRIES[country])}</span></div>
<div class="stat"><b>${$(C.shipping / 100)}</b><span>shipping we charge under ${$(C.freeShippingThreshold / 100)}</span></div></div>
<p class="note">Cost of goods = Gelato product + Gelato’s cheapest shipping to ${esc(COUNTRIES[country])} + estimated Stripe fee (2.9% + $0.30; add about 1.5% for international cards). Taxes and import duties are not included. Margins under 50% are highlighted, with the price you would need to reach 50%.</p>
${sectionsHtml}

<h2>Diagnostics</h2>${diag || '<p class="note">No catalog data.</p>'}
<p class="note">Generated in ${((Date.now() - started) / 1000).toFixed(1)}s · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
</div></body></html>`;
  res.end(html);
};
