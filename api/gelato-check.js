// Admin check: shows which Gelato product each Our Moons option maps to, and a sample print file.
// Open /api/gelato-check?token=YOUR_ADMIN_TOKEN (the token's hash is below; the token itself isn't in the code).
const crypto = require('crypto');
const C = require('../assets/js/catalog.js');
const gelato = require('../lib/gelato.js');
const ADMIN_HASH = 'f9aec98fa9c64057ea1d44263a3b3d1d6ffb9b4cc6de216d4adcc27d05cdeb0e';

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const token = url.searchParams.get('token') || '';
  if (crypto.createHash('sha256').update(token).digest('hex') !== ADMIN_HASH) return res.status(404).send('Not found');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.statusCode = 200;
  // Stream each line as soon as we have it.
  const log = (s) => res.write(s + '\n');
  log('Our Moons → Gelato check, ' + new Date().toISOString());
  log('GELATO_API_KEY set: ' + Boolean(process.env.GELATO_API_KEY) + ' · STRIPE_SECRET_KEY set: ' + Boolean(process.env.STRIPE_SECRET_KEY) + ' · order type: ' + (process.env.GELATO_ORDER_TYPE === 'order' ? 'order (live production)' : 'draft'));
  const deadline = setTimeout(() => { log('\nStopped after 50 seconds. Paste what you see above.'); res.end(); }, 50000);
  try {
    log('\nReading your Gelato catalogs…');
    const cat = await gelato.catalogs(log);
    if (url.searchParams.get('attrs')) {
      for (const [k, d] of Object.entries(cat.details)) {
        log(`\n${k} attributes:`);
        for (const at of d.productAttributes || []) log(`  ${at.productAttributeUid}: ${(at.values || []).map((v) => v.productAttributeValueUid).join(', ')}`);
      }
    }
    log('\nOption → Gelato product');
    const combos = [];
    for (const size of Object.keys(C.sizes)) {
      for (const frame of Object.keys(C.frames)) for (const paper of Object.keys(C.papers)) combos.push({ format: 'framed', size, frame, paper });
      for (const paper of Object.keys(C.papers)) combos.push({ format: 'poster', size, paper });
      for (const depth of Object.keys(C.depths)) combos.push({ format: 'canvas', size, depth });
    }
    for (const sel of combos) {
      const r = await gelato.resolve(sel);
      log(`${r.productUid ? 'OK     ' : 'MISSING'} ${C.describe(sel)}\n        → ${r.productUid || '(none)'}`);
    }
    const card = await gelato.resolveCard();
    log(`\n${card.productUid ? 'OK     ' : 'MISSING'} Reading card → ${card.productUid || '(none)'}`);
    log('\nDone.');
  } catch (e) {
    log('\nERROR: ' + (e && e.message));
  }
  clearTimeout(deadline);
  if (!res.writableEnded) res.end();
};
