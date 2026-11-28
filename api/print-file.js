// Serves the print-ready PNG for a paid order. Gelato downloads files from here.
// URL: /api/print-file?s=<checkout session id>&k=print|card&sig=<signature>
const stripe = require('../lib/stripe.js');
const render = require('../lib/render.js');
const { orderFromSession } = require('../lib/order.js');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const s = url.searchParams.get('s'), k = url.searchParams.get('k') || 'print', sig = url.searchParams.get('sig');
  if (!s || !/^cs_[A-Za-z0-9_]+$/.test(s) || !['print', 'card'].includes(k) || !stripe.verify(s + ':' + k, sig)) {
    return res.status(404).send('Not found');
  }
  try {
    const session = await stripe.get('checkout/sessions/' + encodeURIComponent(s));
    const order = orderFromSession(session);
    const png = k === 'card' ? render.renderCard(order) : render.renderPrint(order);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="our-moons-${k}-${s.slice(-8)}.png"`);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(200).send(png);
  } catch (e) {
    console.error('print-file error', e && e.message);
    return res.status(500).send('Could not render this file');
  }
};
