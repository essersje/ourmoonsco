// Unsubscribe from Our Moons follow-up emails: cancels any scheduled emails in the signed token
// and marks the contact unsubscribed. GET shows a confirm button (so link scanners can't unsubscribe
// people by accident); POST (the button, or one-click from the mail app) does it.
const email = require('../lib/email.js');
const lead = require('../lib/lead.js');

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Our Moons</title>
<style>body{margin:0;background:#F7F2EA;font:17px/1.6 Georgia,serif;color:#2A2F3D;display:flex;min-height:100vh;align-items:center;justify-content:center}main{max-width:460px;padding:32px;text-align:center}h1{font-weight:500;color:#141B2D;font-size:32px;margin:0 0 12px}button,a.btn{display:inline-block;margin-top:12px;padding:14px 26px;border:0;border-radius:999px;background:#141B2D;color:#F7F2EA;font:500 16px Arial,sans-serif;cursor:pointer;text-decoration:none}</style></head><body><main>${body}</main></body></html>`;

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const tok = url.searchParams.get('l');
  const parsed = lead.parseToken(tok);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!parsed) return res.status(404).send(page('Link not valid', '<h1>This link isn’t valid</h1><p>Email <a href="mailto:info@ourmoonsco.com">info@ourmoonsco.com</a> and we’ll unsubscribe you straight away.</p>'));
  if (req.method !== 'POST') {
    return res.status(200).send(page('Unsubscribe', `<h1>Unsubscribe?</h1><p>You won’t get any more emails from Our Moons about your saved design.</p><form method="post" action="/api/unsubscribe?l=${encodeURIComponent(tok)}"><button type="submit">Unsubscribe</button></form>`));
  }
  if (email.enabled()) {
    await Promise.all(parsed.ids.map((id) => email.cancel(id).catch(() => null)));
    await email.unsubscribeContact(parsed.contact).catch(() => null);
  }
  return res.status(200).send(page('Unsubscribed', '<h1>You’re unsubscribed</h1><p>We won’t email you about your saved design again. Your moons are still here whenever you want them.</p><a class="btn" href="/">Back to Our Moons</a>'));
};
