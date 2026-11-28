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
// 1) A one-product search returns `hits.attributeHits`: every attribute and value Gelato uses, with counts.
// 2) From that we pick Gelato's exact value names for our sizes (and vertical orientation) and filter on them.
// 3) We fetch the matching products 500 at a time, all catalogs in parallel.
const SIZE_PATTERNS = {
  s: /(300x400|30x40|12x16)(?![0-9])/i,
  m: /(400x500|40x50|16x20|406x508)(?![0-9])/i,
  l: /(500x700|50x70|20x28|508x711)(?![0-9])/i,
  card: /(5x7|127x178)(?![0-9])|(^|[^a-z0-9])5r([^a-z0-9]|$)/i
};
const ANY_SIZE = /(300x400|30x40|12x16|400x500|40x50|16x20|406x508|500x700|50x70|20x28|508x711|5x7-|5x7_|127x178)/i;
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
let cache = null, cacheAt = 0;
async function catalogs(log) {
  if (cache && Date.now() - cacheAt < 30 * 60 * 1000) return cache;
  log = log || (() => {});
  const list = await req('GET', PRODUCT + 'catalogs');
  const all = list.data || list || [];
  const exact = (id) => all.find((c) => c.catalogUid === id);
  const pick = (re) => all.find((c) => re.test(String(c.catalogUid) + ' ' + String(c.title)));
  const env = (k) => process.env['GELATO_CATALOG_' + k] && exact(process.env['GELATO_CATALOG_' + k]);
  const uids = {
    poster: env('POSTER') || exact('posters') || pick(/poster/i),
    framed: env('FRAMED') || exact('framed-posters') || pick(/framed[-_ ]?posters?/i),
    canvas: env('CANVAS') || exact('canvas') || pick(/canvas/i),
    card: env('CARD') || exact('cards') || pick(/^cards?$/i)
  };
  const products = {}, diag = {}, sizeValues = {};
  // Always send attributeFilters (even empty) and a normal page size; some Gelato setups reject a bare body.
  const search = (uid, body) => req('POST', `${PRODUCT}catalogs/${encodeURIComponent(uid)}/products:search`, Object.assign({ attributeFilters: {}, limit: 100, offset: 0 }, body));
  await Promise.all(Object.entries(uids).map(async ([k, c]) => {
    diag[k] = { catalog: c && c.catalogUid };
    products[k] = [];
    if (!c) { diag[k].error = 'no catalog found'; return; }
    try {
      let first;
      try { first = await search(c.catalogUid, { limit: 50 }); }
      catch (e1) { diag[k].firstTryError = e1.message; first = await search(c.catalogUid, {}); }
      const hits = (first.hits && first.hits.attributeHits) || {};
      diag[k].attributes = Object.fromEntries(Object.entries(hits).map(([a, v]) => [a, Object.keys(v || {})]));
      // Choose ONE size attribute (the one holding most of our sizes, preferring names like "format"/"size").
      sizeValues[k] = {};
      const wanted = k === 'card' ? ['card'] : ['s', 'm', 'l'];
      let best = null, orient = null;
      for (const [attr, vals] of Object.entries(hits)) {
        const names = Object.keys(vals || {});
        const matches = {};
        for (const key of wanted) { const v = names.filter((n) => SIZE_PATTERNS[key].test(n)); if (v.length) matches[key] = v; }
        const n = Object.keys(matches).length + (/format|size/i.test(attr) ? 0.5 : 0);
        if (Object.keys(matches).length && (!best || n > best.n)) best = { attr, matches, n };
        if (/orientation/i.test(attr) && names.includes('ver') && k !== 'card') orient = attr;
      }
      if (best) sizeValues[k] = best.matches;
      const sizeFilter = best ? { [best.attr]: [].concat(...Object.values(best.matches)) } : null;
      const attempts = [];
      if (sizeFilter && orient) attempts.push(Object.assign({ [orient]: ['ver'] }, sizeFilter));
      if (sizeFilter) attempts.push(sizeFilter);
      diag[k].filterAttempts = [];
      let found = [];
      const fetchAll = async (filters, maxPages) => {
        const out = [];
        for (let start = 0; start < maxPages; start += 5) {
          const pages = await Promise.all([0, 1, 2, 3, 4].map((i) => search(c.catalogUid, { attributeFilters: filters, limit: 100, offset: (start + i) * 100 }).then((r) => r.products || []).catch(() => [])));
          pages.forEach((p) => out.push(...p));
          if (pages.some((p) => p.length < 100)) break;
        }
        return out;
      };
      for (const f of attempts) {
        found = await fetchAll(f, 20);
        diag[k].filterAttempts.push({ filters: f, results: found.length });
        if (found.length) break;
      }
      if (!found.length) {
        const raw = await fetchAll({}, 40);
        found = raw.filter((p) => ANY_SIZE.test(p.productUid + ' ' + Object.values(p.attributes || {}).join(' ')));
        diag[k].filterAttempts.push({ filters: 'none (catalog scan)', scanned: raw.length, results: found.length });
      }
      products[k] = found;
      diag[k].count = products[k].length;
      diag[k].sample = products[k].slice(0, 6).map((p) => p.productUid);
      diag[k].sampleAttributes = products[k][0] ? products[k][0].attributes : (first.products && first.products[0] && first.products[0].attributes);
      diag[k].sampleWholeCatalog = (first.products || []).map((p) => p.productUid);
      log(`${k}: "${c.catalogUid}" → ${products[k].length} products`);
    } catch (e) {
      diag[k].error = e.message;
      log(`${k}: ERROR ${e.message}`);
    }
  }));
  cache = { all, uids: Object.fromEntries(Object.entries(uids).map(([k, c]) => [k, c && c.catalogUid])), products, diag, sizeValues };
  cacheAt = Date.now();
  return cache;
}
const hay = (p) => (p.productUid + ' ' + Object.entries(p.attributes || {}).map(([k, v]) => k + ':' + v).join(' ')).toLowerCase();

/* Score every product in the format's catalog against our option and pick the best match. */
function wants(sel) {
  const need = SIZE_PATTERNS[sel.size];
  const like = [['ver', 2]], avoid = ['hor', 'glossy', 'metal', 'aluminium', 'acrylic', 'hanger', 'passepartout'], strong = [];
  if (sel.paper) { strong.push(sel.paper === 'museum' ? '250-gsm' : '200-gsm'); like.push([sel.paper === 'museum' ? 'archival' : 'uncoated', 2], ['matte', 1]); }
  if (sel.frame) { strong.push(C.frames[sel.frame].gelato); like.push(['wood', 3]); }
  const frameColor = sel.frame ? C.frames[sel.frame].gelato : null;
  if (sel.depth) like.push(...(sel.depth === 'thick' ? ['thick', '4-cm', '40-mm', '38-mm'] : ['slim', 'thin', '2-cm', '20-mm']).map((t) => [t, 4]));
  return { need, like, avoid, strong, frameColor };
}
/* Whole-token match, so "white" does not match "offwhite" and "activated" does not match "deactivated". */
const tok = (h, t) => new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(h);
const attr = (p, name) => { const a = p.attributes || {}; const k = Object.keys(a).find((x) => x.toLowerCase() === name); return k ? String(a[k]).toLowerCase() : null; };
function score(p, w) {
  const h = hay(p);
  if (w.need && !w.need.test(h)) return -1;
  let s = w.strong.reduce((n, t) => n + (tok(h, t) ? 10 : 0), 0);
  s += w.like.reduce((n, [t, v]) => n + (tok(h, t) ? v : 0), 0);
  s -= w.avoid.reduce((n, t) => n + (tok(h, t) ? 6 : 0), 0);
  // Frame colour must be exactly right when Gelato tells us the colour.
  const fc = w.frameColor && attr(p, 'framecolor');
  if (fc) s += fc === w.frameColor ? 15 : -40;
  // Never pick products Gelato has retired.
  const st = attr(p, 'productstatus') || (/(^|[^a-z])(deactivated|deprecated)([^a-z]|$)/.test(h) ? 'deactivated' : null);
  if (st) s += st === 'activated' ? 3 : -60;
  return s;
}
async function resolve(selection) {
  const sel = C.normalise(selection);
  const cat = await catalogs();
  const list = cat.products[sel.format] || [];
  const w = wants(sel);
  const ranked = list.map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  const best = ranked[0] && ranked[0].p;
  const missingStrong = best ? w.strong.filter((t) => !tok(hay(best), t)) : [];
  return { productUid: best && best.productUid, score: ranked[0] && ranked[0].s, warn: missingStrong.length ? 'closest match lacks: ' + missingStrong.join(', ') : '', alternatives: ranked.slice(1, 4).map((x) => x.p.productUid), catalog: cat.uids[sel.format], considered: list.length };
}
async function resolveCard() {
  if (process.env.GELATO_CARD_PRODUCT_UID) return { productUid: process.env.GELATO_CARD_PRODUCT_UID };
  const cat = await catalogs();
  const w = { need: SIZE_PATTERNS.card, strong: [], like: [['ver', 2], ['flat', 2], ['uncoated', 2], ['4-0', 2], ['300-gsm', 2], ['350-gsm', 2]], avoid: ['folded', 'envelope', 'envelopes', 'pack', 'glossy', 'protection', '4-4', 'hor'] };
  const ranked = (cat.products.card || []).map((p) => ({ p, s: score(p, w) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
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
  // Prices come in quantity tiers; we sell one at a time, so use the smallest quantity tier.
  const one = rows.slice().sort((a, b) => Number(a.quantity) - Number(b.quantity))[0];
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
