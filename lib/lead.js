// Saved designs and email follow-ups, without a database.
// - A design travels in links as base64url JSON: { f: fields, t: theme, l: lead token }.
// - A lead token lists the scheduled follow-up email ids (and Resend contact id), signed, so an
//   unsubscribe link or a later purchase can cancel them.
const stripe = require('./stripe.js');

const FIELDS = ['n1', 'a', 'ta', 'pa', 'n2', 'b', 'tb', 'pb', 'c', 't', 'city', 'words'];
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

function cleanFields(f) {
  const out = {};
  FIELDS.forEach((k) => { if (f && f[k] != null) out[k] = String(f[k]).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60); });
  return out;
}
const encodeDesign = (fields, theme, lead) => b64(JSON.stringify(lead ? { f: fields, t: theme, l: lead } : { f: fields, t: theme }));
function decodeDesign(d) {
  try { const j = JSON.parse(unb64(d)); return j && j.f ? { fields: cleanFields(j.f), theme: j.t, lead: j.l || null } : null; } catch (e) { return null; }
}

const ID = /^[A-Za-z0-9-]{8,64}$/;
function token(ids, contact) {
  const list = ids.filter((x) => ID.test(x));
  const body = list.join('~') + '.' + (contact && ID.test(contact) ? contact : '');
  return body + '.' + stripe.sign('lead:' + body);
}
function parseToken(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 3) return null;
  const body = parts[0] + '.' + parts[1];
  if (!stripe.verify('lead:' + body, parts[2])) return null;
  return { ids: parts[0] ? parts[0].split('~').filter((x) => ID.test(x)) : [], contact: ID.test(parts[1]) ? parts[1] : null };
}

module.exports = { FIELDS, cleanFields, encodeDesign, decodeDesign, token, parseToken, b64, unb64 };
