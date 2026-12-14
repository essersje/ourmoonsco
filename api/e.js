// First-party funnel events (a visitor reached a stage). Anonymous: no personal data is stored.
const ev = require('../lib/events.js');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(204).end();
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(204).end();

  const ua = String(req.headers['user-agent'] || '');
  if (!ev.validVid(b.vid) || ev.isBot(ua) || ev.isInternal(req)) return res.status(204).end();

  const names = (Array.isArray(b.names) ? b.names : []).filter((n) => typeof n === 'string' && ev.CLIENT_EVENTS.test(n)).slice(0, 20);
  if (!names.length) return res.status(204).end();

  const common = Object.assign({
    vid: b.vid,
    path: typeof b.path === 'string' ? b.path.slice(0, 200) : null,
    device: ev.deviceFromUA(ua),
    country: req.headers['x-vercel-ip-country'] || null
  }, ev.attribution(b.attr));
  await ev.logEvents(names.map((name) => Object.assign({ name }, common)));
  return res.status(204).end();
};
