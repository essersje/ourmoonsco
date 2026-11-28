// Gelato: find the right product for each order and place the order.
const C = require('../assets/js/catalog.js');
const PRODUCT = 'https://product.gelatoapis.com/v3/';
const ORDER = 'https://order.gelatoapis.com/v4/orders';

function headers() {
  const key = process.env.GELATO_API_KEY;
  if (!key) throw new Error('GELATO_API_KEY is not set');
  return { 'X-API-KEY': key, 'Content-Type': 'application/json' };
}
async function req(method, url, body) {
  const r = await fetch(url, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch (e) { j = { raw: text }; }
  if (!r.ok) throw new Error(`Gelato ${method} ${url.replace(/^https:\/\/[^/]+/, '')}: ${r.status} ${text.slice(0, 300)}`);
  return j;
}

/* ---------- catalog ---------- */
// Reads each catalog's attribute list first, then fetches only the products in our sizes,
// with the catalogs searched in parallel, so this stays well inside Vercel's time limit.
const SIZE_RE = /(300x400|400x500|500x700|5x7|127x178)/i;
// Gelato returns attribute values as an array of objects, an array of strings, or an object map.
function attrValues(at) {
  const v = at && at.values;
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : x.productAttributeValueUid || x.uid || x.title)).filter(Boolean);
  if (v && typeof v === 'object') return Object.keys(v);
  return [];
}
function attrList(d) {
  const a = d && d.productAttributes;
  if (Array.isArray(a)) return a.map((at) => ({ uid: at.productAttributeUid || at.uid || at.title, values: attrValues(at) }));
  if (a && typeof a === 'object') return Object.entries(a).map(([uid, at]) => ({ uid, values: attrValues(at) }));
  return [];
}
let cache = null;
async function catalogs(log) {
  if (cache) return cache;
  log = log || (() => {});
  const list = await req('GET', PRODUCT + 'catalogs');
  const all = list.data || list || [];
  log('Catalogs: ' + all.map((c) => c.catalogUid).join(', '));
  const exact = (id) => all.find((c) => c.catalogUid === id);
  const pick = (re) => all.find((c) => re.test(String(c.catalogUid) + ' ' + String(c.title)));
  // Override any of these with GELATO_CATALOG_POSTER / _FRAMED / _CANVAS / _CARD if needed.
  const env = (k) => process.env['GELATO_CATALOG_' + k] && exact(process.env['GELATO_CATALOG_' + k]);
  const uids = {
    poster: env('POSTER') || exact('posters') || pick(/poster/i),
    framed: env('FRAMED') || exact('framed-posters') || pick(/framed[-_ ]?posters?/i),
    canvas: env('CANVAS') || exact('canvas') || pick(/canvas/i),
    card: env('CARD') || exact('cards') || pick(/^cards?$/i)
  };
  const details = {}, products = {}, filters = {}, diag = {};
  const search = async (uid, body, maxPages) => {
    const found = [];
    for (let page = 0; page < maxPages; page++) {
      const r = await req('POST', `${PRODUCT}catalogs/${encodeURIComponent(uid)}/products:search`, Object.assign({ limit: 100, offset: page * 100 }, body));
      const items = r.products || r.data || [];
      found.push(...items);
      if (items.length < 100) break;
    }
    return found;
  };
  const inSize = (p) => SIZE_RE.test(String(p.productUid) + ' ' + Object.values(p.attributes || {}).join(' '));
  await Promise.all(Object.entries(uids).map(async ([k, c]) => {
    diag[k] = { catalog: c && c.catalogUid };
    if (!c) { products[k] = []; diag[k].error = 'no catalog found'; return; }
    try {
      const d = await req('GET', `${PRODUCT}catalogs/${encodeURIComponent(c.catalogUid)}`);
      details[k] = d;
      const attrs = attrList(d);
      diag[k].attributes = attrs.map((a) => ({ uid: a.uid, values: a.values.slice(0, 40) }));
      diag[k].rawKeys = Object.keys(d || {});
      const f = {};
      for (const at of attrs) {
        const sizeVals = at.values.filter((v) => SIZE_RE.test(v));
        if (sizeVals.length && sizeVals.length < at.values.length) f[at.uid] = sizeVals;
      }
      filters[k] = f; diag[k].filters = f;
      let found = [];
      if (Object.keys(f).length) {
        try { found = (await search(c.catalogUid, { attributeFilters: f }, 10)).filter(inSize); } catch (e) { diag[k].filterError = e.message; }
      }
      diag[k].filteredCount = found.length;
      if (!found.length) {
        // Fallback: scan the catalog without filters and keep our sizes.
        const raw = await search(c.catalogUid, {}, 20);
        diag[k].scanned = raw.length;
        diag[k].sampleAll = raw.slice(0, 6).map((p) => p.productUid);
        found = raw.filter(inSize);
        diag[k].fallback = true;
      }
      products[k] = found;
      diag[k].count = found.length;
      diag[k].sample = found.slice(0, 8).map((p) => p.productUid);
      diag[k].sampleAttributes = found[0] ? found[0].attributes : null;
      log(`${k}: "${c.catalogUid}" → ${found.length} products in our sizes${diag[k].fallback ? ' (catalog scan)' : ''}`);
    } catch (e) {
      products[k] = products[k] || [];
      diag[k].error = e.message;
      log(`${k}: ERROR ${e.message}`);
    }
  }));
  cache = { all, uids: Object.fromEntries(Object.entries(uids).map(([k, c]) => [k, c && c.catalogUid])), products, details, filters, diag };
  return cache;
}
const hay = (p) => (p.productUid + ' ' + Object.values(p.attributes || {}).join(' ')).toLowerCase();

/* Score every product in the format's catalog against our option and pick the best match.
   Option tokens come from the `gelato` fields in catalog.js. */
function wants(sel) {
  const z = C.sizes[sel.size].gelato.split('-')[0];  // e.g. "400x500"
  const need = [z], like = [['ver', 2]], avoid = ['_hor', 'hor_', 'glossy', 'metal', 'aluminium', 'acrylic', 'hanger', 'passepartout'];
  const strong = [];
  if (sel.paper) { strong.push(sel.paper === 'museum' ? '250-gsm' : '200-gsm'); like.push([sel.paper === 'museum' ? 'archival' : 'uncoated', 2], ['matte', 1]); }
  if (sel.frame) { strong.push(C.frames[sel.frame].gelato.split('-')[0]); like.push(['wood', 3]); }
  if (sel.depth) like.push(...(sel.depth === 'thick' ? ['thick', '4-cm', '40-mm', '38-mm'] : ['slim', 'thin', '2-cm', '20-mm']).map((t) => [t, 4]));
  return { need, like, avoid, strong };
}
function score(p, w) {
  const h = hay(p);
  if (!w.need.every((t) => h.includes(t))) return -1;
  let s = w.strong.reduce((n, t) => n + (h.includes(t) ? 10 : 0), 0);
  s += w.like.reduce((n, [t, v]) => n + (h.includes(t) ? v : 0), 0);
  s -= w.avoid.reduce((n, t) => n + (h.includes(t) ? 6 : 0), 0);
  return s;
}
async function resolve(selection) {
  const sel = C.normalise(selection);
  const cat = await catalogs();
  const list = cat.products[sel.format] || [];
  const w = wants(sel);
  const ranked = list.map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  const best = ranked[0] && ranked[0].p;
  const missingStrong = best ? w.strong.filter((t) => !hay(best).includes(t)) : [];
  return { productUid: best && best.productUid, score: ranked[0] && ranked[0].s, warn: missingStrong.length ? 'closest match lacks: ' + missingStrong.join(', ') : '', alternatives: ranked.slice(1, 4).map((x) => x.p.productUid), catalog: cat.uids[sel.format], considered: list.length };
}
async function resolveCard() {
  if (process.env.GELATO_CARD_PRODUCT_UID) return { productUid: process.env.GELATO_CARD_PRODUCT_UID };
  const cat = await catalogs();
  const w = { need: [], strong: ['5x7'], like: [['ver', 2], ['flat', 2], ['uncoated', 1], ['4-0', 1]], avoid: ['folded', 'envelope', 'pack'] };
  const ranked = (cat.products.card || []).map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 10).sort((a, b) => b.s - a.s);
  return { productUid: ranked[0] && ranked[0].p.productUid, alternatives: ranked.slice(1, 4).map((x) => x.p.productUid), catalog: cat.uids.card };
}

/* ---------- costs ---------- */
const SAMPLE_ADDRESS = {
  US: { city: 'New York', postCode: '10001', state: 'NY', addressLine1: '350 5th Ave' },
  CA: { city: 'Toronto', postCode: 'M5V 2T6', state: 'ON', addressLine1: '290 Bremner Blvd' },
  GB: { city: 'London', postCode: 'SW1A 1AA', state: '', addressLine1: '1 The Mall' },
  AU: { city: 'Sydney', postCode: '2000', state: 'NSW', addressLine1: '1 Macquarie St' },
  DE: { city: 'Berlin', postCode: '10115', state: '', addressLine1: 'Invalidenstrasse 1' },
  FR: { city: 'Paris', postCode: '75001', state: '', addressLine1: '1 Rue de Rivoli' }
};
async function productPrice(productUid, country) {
  const r = await req('GET', `${PRODUCT}products/${encodeURIComponent(productUid)}/prices?country=${country}&currency=USD`);
  const rows = Array.isArray(r) ? r : r.prices || r.data || [];
  const one = rows.filter((x) => Number(x.quantity) === 1)[0] || rows[0];
  return one ? { price: Number(one.price), currency: one.currency || 'USD' } : null;
}
async function shippingQuote(productUid, country, fileUrl) {
  const a = SAMPLE_ADDRESS[country] || SAMPLE_ADDRESS.US;
  const r = await req('POST', ORDER + ':quote', {
    orderReferenceId: 'quote-' + Date.now(), customerReferenceId: 'quote', currency: 'USD', allowMultipleQuotes: false,
    recipient: Object.assign({ country, firstName: 'Quote', lastName: 'Check', email: 'quote@example.com' }, a),
    products: [{ itemReferenceId: 'item-1', productUid, quantity: 1, files: [{ type: 'default', url: fileUrl }] }]
  });
  const q = (r.quotes || [])[0] || {};
  const methods = (q.shipmentMethods || []).map((m) => ({ name: m.name, price: Number(m.price), min: m.minDeliveryDays, max: m.maxDeliveryDays, type: m.type }))
    .filter((m) => !isNaN(m.price)).sort((x, y) => x.price - y.price);
  const prod = (q.products || [])[0];
  return { cheapest: methods[0] || null, methods, productPrice: prod && Number(prod.price), fulfillmentCountry: q.fulfillmentCountry, raw: methods.length ? undefined : r };
}

/* ---------- orders ---------- */
async function createOrder(order) {
  return req('POST', ORDER, order);
}

module.exports = { catalogs, resolve, resolveCard, createOrder, productPrice, shippingQuote, attrList, SAMPLE_ADDRESS };
