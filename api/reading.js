// The relationship moon reading as a designed PDF, for a paid order.
// /api/reading?s=<checkout session id>&sig=<signature>   (signed link, for emails)
// /api/reading?session_id=<checkout session id>          (from the thank-you page; Stripe session ids are secret)
const stripe = require('../lib/stripe.js');
const { orderFromSession } = require('../lib/order.js');
const { renderReadingPDF } = require('../lib/reading-pdf.js');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const signed = url.searchParams.get('s'), sig = url.searchParams.get('sig');
  const id = signed || url.searchParams.get('session_id');
  if (!id || !/^cs_[A-Za-z0-9_]+$/.test(id) || (signed && !stripe.verify(id + ':reading', sig))) return res.status(404).send('Not found');
  try {
    const session = await stripe.get('checkout/sessions/' + encodeURIComponent(id));
    if (session.payment_status !== 'paid' || !session.metadata || !session.metadata.format) return res.status(404).send('Not found');
    const order = orderFromSession(session);
    const pdf = await renderReadingPDF(order);
    const slug = [order.fields.n1, order.fields.n2].map((n) => String(n || '').trim().split(/\s+/)[0]).filter(Boolean).join('-').normalize('NFKD').replace(/[^A-Za-z0-9-]/g, '').toLowerCase();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${url.searchParams.get('download') ? 'attachment' : 'inline'}; filename="our-moon-reading${slug ? '-' + slug : ''}.pdf"`);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Robots-Tag', 'noindex');
    return res.status(200).send(pdf);
  } catch (e) {
    console.error('reading pdf error', e && e.message);
    return res.status(500).send('Could not create your reading. Please email info@ourmoonsco.com and we will send it to you.');
  }
};
