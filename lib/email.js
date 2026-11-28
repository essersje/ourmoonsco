// Sends email through Resend (https://resend.com). Everything is skipped quietly until
// RESEND_API_KEY is set in Vercel. Optional: EMAIL_FROM, RESEND_AUDIENCE_ID, BUSINESS_ADDRESS.
const API = 'https://api.resend.com';
const enabled = () => !!process.env.RESEND_API_KEY;
const FROM = () => process.env.EMAIL_FROM || 'Our Moons <hello@ourmoonsco.com>';
const REPLY_TO = 'info@ourmoonsco.com';

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch (e) {}
  if (!r.ok) throw new Error(`Resend ${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
  return j || {};
}

/* Send now, or later with scheduledAt (a Date, up to 30 days ahead). Returns the email id. */
async function send({ to, subject, html, text, scheduledAt, unsubscribeUrl }) {
  const body = { from: FROM(), to: [to], reply_to: REPLY_TO, subject, html, text };
  if (scheduledAt) body.scheduled_at = new Date(scheduledAt).toISOString();
  if (unsubscribeUrl) body.headers = { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  const j = await call('POST', '/emails', body);
  return j.id;
}
const cancel = (id) => call('POST', '/emails/' + encodeURIComponent(id) + '/cancel');

async function addContact(email, firstName) {
  const aud = process.env.RESEND_AUDIENCE_ID;
  if (!aud) return null;
  const j = await call('POST', `/audiences/${aud}/contacts`, { email, first_name: firstName || undefined, unsubscribed: false });
  return j.id || null;
}
async function unsubscribeContact(id) {
  const aud = process.env.RESEND_AUDIENCE_ID;
  if (!aud || !id) return;
  await call('PATCH', `/audiences/${aud}/contacts/${encodeURIComponent(id)}`, { unsubscribed: true });
}

/* ---------- branded layout ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function layout({ preheader, body, unsubscribeUrl, origin }) {
  const address = process.env.BUSINESS_ADDRESS || 'Montréal, Québec, Canada';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:#F7F2EA;font-family:Georgia,'Times New Roman',serif;color:#2A2F3D">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F2EA"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 22px;font:500 12px/1 Arial,Helvetica,sans-serif;letter-spacing:5px;color:#7A5B24">OUR MOONS</td></tr>
<tr><td style="background:#FFFFFF;border-radius:14px;padding:34px 30px">${body}</td></tr>
<tr><td align="center" style="padding:22px 10px 0;font:12px/1.6 Arial,Helvetica,sans-serif;color:#7C8190">
Our Moons · ${esc(address)}<br><a href="mailto:${REPLY_TO}" style="color:#7C8190">${REPLY_TO}</a> · <a href="${origin}" style="color:#7C8190">ourmoonsco.com</a>
${unsubscribeUrl ? `<br><a href="${unsubscribeUrl}" style="color:#7C8190">Unsubscribe</a>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}
const h1 = (t) => `<h1 style="margin:0 0 14px;font:500 30px/1.2 Georgia,'Times New Roman',serif;color:#141B2D">${t}</h1>`;
const p = (t, style) => `<p style="margin:0 0 16px;font:17px/1.6 Georgia,'Times New Roman',serif;color:#2A2F3D;${style || ''}">${t}</p>`;
const small = (t) => `<p style="margin:0 0 12px;font:13px/1.6 Arial,Helvetica,sans-serif;color:#5B6070">${t}</p>`;
const kicker = (t) => `<p style="margin:0 0 6px;font:500 11px/1.4 Arial,Helvetica,sans-serif;letter-spacing:2.5px;color:#7A5B24;text-transform:uppercase">${t}</p>`;
const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="background:#141B2D;border-radius:999px"><a href="${href}" style="display:inline-block;padding:15px 28px;font:500 16px/1 Arial,Helvetica,sans-serif;color:#F7F2EA;text-decoration:none">${label}</a></td></tr></table>`;
const textOf = (html) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|h1|tr|li)>/g, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();

module.exports = { enabled, send, cancel, addContact, unsubscribeContact, layout, h1, p, small, kicker, button, esc, textOf };
