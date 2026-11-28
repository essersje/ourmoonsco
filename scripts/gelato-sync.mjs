#!/usr/bin/env node
// Reads your Gelato catalog and checks every Our Moons option against real Gelato products.
//
//   GELATO_API_KEY=... node scripts/gelato-sync.mjs            # writes scripts/gelato-catalog.json
//
// 1. Lists Gelato's catalogs and the attributes of the poster, framed poster and canvas catalogs
//    (paper types, frame colours, sizes, canvas depths), so options can be matched exactly.
// 2. Searches each catalog for our three sizes and saves the productUids it finds.
// The output is what we use to fill in the `gelato` fields in assets/js/catalog.js.

import fs from 'node:fs';
const key = process.env.GELATO_API_KEY;
if (!key) { console.error('Set GELATO_API_KEY first.'); process.exit(1); }
const H = { 'X-API-KEY': key, 'Content-Type': 'application/json' };
const get = async (u) => { const r = await fetch(u, { headers: H }); if (!r.ok) throw new Error(u + ' ' + r.status + ' ' + await r.text()); return r.json(); };
const post = async (u, b) => { const r = await fetch(u, { method: 'POST', headers: H, body: JSON.stringify(b) }); if (!r.ok) throw new Error(u + ' ' + r.status + ' ' + await r.text()); return r.json(); };

const out = { fetchedAt: new Date().toISOString(), catalogs: [], details: {}, products: {} };
const list = await get('https://product.gelatoapis.com/v3/catalogs');
out.catalogs = list.data || list;
const wanted = (out.catalogs || []).filter((c) => /poster|frame|canvas/i.test(c.catalogUid + ' ' + c.title));
for (const c of wanted) {
  out.details[c.catalogUid] = await get(`https://product.gelatoapis.com/v3/catalogs/${c.catalogUid}`);
  const found = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await post(`https://product.gelatoapis.com/v3/catalogs/${c.catalogUid}/products:search`, { limit: 100, offset });
    const items = page.products || [];
    found.push(...items.filter((p) => /300x400|400x500|500x700/.test(p.productUid)));
    if (items.length < 100) break;
  }
  out.products[c.catalogUid] = found.map((p) => ({ productUid: p.productUid, attributes: p.attributes }));
  console.log(`${c.catalogUid}: ${found.length} products in our sizes`);
}
fs.writeFileSync(new URL('./gelato-catalog.json', import.meta.url), JSON.stringify(out, null, 2));
console.log('Saved scripts/gelato-catalog.json');
