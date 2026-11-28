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
let cache = null;
async function catalogs(log) {
  if (cache) return cache;
  log = log || (() => {});
  const list = await req('GET', PRODUCT + 'catalogs');
  const all = list.data || list || [];
  log('Catalogs: ' + all.map((c) => c.catalogUid).join(', '));
  const pick = (re) => all.find((c) => re.test(String(c.catalogUid) + ' ' + String(c.title)));
  const uids = {
    poster: pick(/^posters?$/i) || pick(/poster/i),
    framed: pick(/framed[-_ ]?posters?/i) || pick(/frame/i),
    canvas: pick(/^canvas/i) || pick(/canvas/i),
    card: pick(/^cards?$/i) || pick(/card/i)
  };
  const details = {}, products = {}, filters = {};
  await Promise.all(Object.entries(uids).map(async ([k, c]) => {
    if (!c) { products[k] = []; return; }
    const d = await req('GET', `${PRODUCT}catalogs/${encodeURIComponent(c.catalogUid)}`);
    details[k] = d;
    const attrs = d.productAttributes || [];
    const f = {};
    for (const at of attrs) {
      const vals = (at.values || []).map((v) => v.productAttributeValueUid);
      const sizeVals = vals.filter((v) => SIZE_RE.test(v));
      if (sizeVals.length && sizeVals.length < vals.length) f[at.productAttributeUid] = sizeVals;
      if (/orientation/i.test(at.productAttributeUid) && vals.includes('ver')) f[at.productAttributeUid] = ['ver'];
    }
    filters[k] = f;
    const found = [];
    for (let offset = 0; offset < 2000; offset += 100) {
      const page = await req('POST', `${PRODUCT}catalogs/${encodeURIComponent(c.catalogUid)}/products:search`, { attributeFilters: f, limit: 100, offset });
      const items = page.products || [];
      found.push(...items);
      if (items.length < 100) break;
    }
    products[k] = found.filter((p) => SIZE_RE.test(p.productUid + ' ' + Object.values(p.attributes || {}).join(' ')));
    log(`${k}: catalog "${c.catalogUid}", ${products[k].length} products in our sizes (filters ${JSON.stringify(f)})`);
  }));
  cache = { all, uids: Object.fromEntries(Object.entries(uids).map(([k, c]) => [k, c && c.catalogUid])), products, details, filters };
  return cache;
}
const hay = (p) => (p.productUid + ' ' + Object.values(p.attributes || {}).join(' ')).toLowerCase();

/* Score every product in the format's catalog against our option and pick the best match.
   Option tokens come from the `gelato` fields in catalog.js. */
function wants(sel) {
  const z = C.sizes[sel.size].gelato.split('-')[0];  // e.g. "400x500"
  const need = [z], like = ['ver'], avoid = ['hor', 'glossy', 'semi-glossy', 'metal', 'aluminium', 'acrylic', 'hanger', 'passepartout'];
  if (sel.paper) like.push(sel.paper === 'museum' ? '250-gsm' : '200-gsm', sel.paper === 'museum' ? 'archival' : 'uncoated', 'matte');
  if (sel.frame) { need.push(C.frames[sel.frame].gelato.split('-')[0]); like.push('wood'); }
  if (sel.depth) like.push(...(sel.depth === 'thick' ? ['thick', '4-cm', '40-mm', '38-mm'] : ['slim', 'thin', '2-cm', '20-mm']));
  return { need, like, avoid };
}
function score(p, w) {
  const h = hay(p);
  if (!w.need.every((t) => h.includes(t))) return -1;
  return w.like.reduce((s, t) => s + (h.includes(t) ? 2 : 0), 0) - w.avoid.reduce((s, t) => s + (h.includes(t) ? 3 : 0), 0);
}
async function resolve(selection) {
  const sel = C.normalise(selection);
  const cat = await catalogs();
  const list = cat.products[sel.format] || [];
  const w = wants(sel);
  const ranked = list.map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  return { productUid: ranked[0] && ranked[0].p.productUid, score: ranked[0] && ranked[0].s, alternatives: ranked.slice(1, 4).map((x) => x.p.productUid), catalog: cat.uids[sel.format], considered: list.length };
}
async function resolveCard() {
  if (process.env.GELATO_CARD_PRODUCT_UID) return { productUid: process.env.GELATO_CARD_PRODUCT_UID };
  const cat = await catalogs();
  const w = { need: ['5x7'], like: ['ver', 'flat', 'uncoated', '1-0', '4-0'], avoid: ['hor', 'folded', 'envelope'] };
  const ranked = (cat.products.card || []).map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  return { productUid: ranked[0] && ranked[0].p.productUid, alternatives: ranked.slice(1, 4).map((x) => x.p.productUid), catalog: cat.uids.card };
}

/* ---------- orders ---------- */
async function createOrder(order) {
  return req('POST', ORDER, order);
}

module.exports = { catalogs, resolve, resolveCard, createOrder };
