// Temporary: sends one test Purchase to TikTok's Events API using the Vercel env vars.
// Works only while TIKTOK_TEST_EVENT_CODE is set, so the event lands in Events Manager's
// "Test events" tab and never in live data. Remove this file once testing is done.
const tiktok = require('../lib/tiktok.js');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const live = req.query.live === '1'; // one-off: a real (non-test) purchase to unlock Purchase optimisation
  if (!live && !String(process.env.TIKTOK_TEST_EVENT_CODE || '').trim()) return res.status(403).json({ error: 'TIKTOK_TEST_EVENT_CODE is not set' });
  if (!tiktok.enabled()) return res.status(503).json({ error: 'TIKTOK_ACCESS_TOKEN is not set' });
  if (req.query.send !== '1') return res.status(200).json({ ready: true, hint: 'add ?send=1 to send a test purchase' });
  const id = (live ? 'seed_' : 'test_') + Date.now();
  try {
    const reply = await tiktok.send({
      event: 'Purchase',
      live,
      eventId: id,
      url: 'https://ourmoonsco.com/customize?step=review',
      user: {
        email: 'test@ourmoonsco.com', phone: '+15555550123', externalId: 'test@ourmoonsco.com',
        ip: String(req.headers['x-real-ip'] || '').trim() || undefined, ua: String(req.headers['user-agent'] || '').slice(0, 400) || undefined
      },
      properties: {
        currency: 'USD', value: live ? 145 : 129, order_id: id, content_type: 'product',
        contents: [{ content_id: live ? 'framed-m' : 'framed-A3', content_type: 'product', content_name: 'Three Moons print', quantity: 1, price: live ? 145 : 119 }]
      }
    });
    return res.status(200).json({ sent: true, live, event_id: id, tiktok: reply });
  } catch (e) {
    return res.status(502).json({ sent: false, error: e.message });
  }
};
