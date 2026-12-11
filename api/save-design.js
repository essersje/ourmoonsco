// "Email me my moons": sends her design now and, if she agreed, two follow-ups.
// GET → { enabled } so the page only shows the form once email is set up.
const email = require('../lib/email.js');
const emails = require('../lib/emails.js');
const lead = require('../lib/lead.js');
const stripe = require('../lib/stripe.js');
const config = require('../lib/config.js');
const C = require('../assets/js/catalog.js');

const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const HOUR = 36e5;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ enabled: email.enabled() && !!process.env.STRIPE_SECRET_KEY });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (!email.enabled()) return res.status(503).json({ error: 'Email is not set up yet.' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  const to = String((b && b.email) || '').trim().toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || to.length > 200) return res.status(400).json({ error: 'Please check your email address.' });
  const fields = lead.cleanFields(b.fields);
  if (!isDate(fields.a) || !isDate(fields.b) || !isDate(fields.c)) return res.status(400).json({ error: 'Please add all three dates.' });
  const theme = C.themes[b.theme] ? b.theme : 'midnight';
  const miles = !!b.miles, consent = b.consent === true;

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = process.env.SITE_URL || (proto + '://' + req.headers.host);
  const d = lead.encodeDesign(fields, theme);
  const image = `${origin}/api/preview?d=${d}&sig=${stripe.sign('preview:' + d)}`;
  const unsubUrl = (tok) => `${origin}/api/unsubscribe?l=${encodeURIComponent(tok)}`;
  const page = ['/', '/for-her', '/for-us', '/for-him'].includes(b.page) ? b.page : '/';
  const linkWith = (tok) => `${origin}${page === '/' ? '/' : page}?d=${lead.encodeDesign(fields, theme, tok)}#create`;

  try {
    const now = Date.now();
    let ids = [], contact = null;
    if (consent) {
      contact = await email.addContact(to, fields.n1).catch((e) => { console.error('contact', e.message); return null; });
      // When to nudge: three days from now, or the day before the holiday deadline if that comes first.
      const h = config.holiday(new Date(now));
      let t3 = now + 72 * HOUR;
      if (h && h.phase === 'before' && h.cutoff.getTime() - 20 * HOUR < t3) t3 = Math.max(now + 30 * HOUR, h.cutoff.getTime() - 20 * HOUR);
      if (h && h.phase === 'express' && h.expressCutoff.getTime() - 20 * HOUR < t3) t3 = Math.max(now + 30 * HOUR, h.expressCutoff.getTime() - 20 * HOUR);
      const t2 = Math.min(now + 24 * HOUR, t3 - 6 * HOUR);
      // Created last-first, so each email's unsubscribe link can cancel the ones after it.
      const tok3 = lead.token([], contact);
      const m3 = emails.nudge({ fields, miles, link: linkWith(tok3), holiday: config.holiday(new Date(t3)), sendAt: new Date(t3), unsubscribeUrl: unsubUrl(tok3), origin });
      const id3 = await email.send({ to, ...m3, scheduledAt: new Date(t3), unsubscribeUrl: unsubUrl(tok3) });
      const tok2 = lead.token([id3], contact);
      const m2 = emails.story({ fields, miles, link: linkWith(tok2), unsubscribeUrl: unsubUrl(tok2), origin });
      const id2 = await email.send({ to, ...m2, scheduledAt: new Date(t2), unsubscribeUrl: unsubUrl(tok2) });
      ids = [id2, id3];
    }
    const tok = (ids.length || contact) ? lead.token(ids, contact) : null;
    const m1 = emails.saved({ fields, miles, link: linkWith(tok), image, holiday: config.holiday(new Date(now)), unsubscribeUrl: tok ? unsubUrl(tok) : null, origin });
    await email.send({ to, ...m1, unsubscribeUrl: tok ? unsubUrl(tok) : undefined });
    return res.status(200).json({ ok: true, lead: tok });
  } catch (e) {
    console.error('save-design error', e && e.message);
    return res.status(502).json({ error: 'We could not send that right now.' });
  }
};
