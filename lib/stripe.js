// Minimal Stripe REST helpers (no SDK needed).
const crypto = require('crypto');
const BASE = 'https://api.stripe.com/v1/';
const VERSION = '2024-06-20';

function form(obj, prefix, out) {
  out = out || [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}
// The secret key, with any stray spaces, quotes or line breaks from copy-pasting removed.
const secret = () => String(process.env.STRIPE_SECRET_KEY || '').trim().replace(/^["']|["']$/g, '').trim();
// What kind of key is set (never returns the key itself).
function keyInfo() {
  const k = secret();
  if (!k) return { set: false, type: 'missing' };
  const type = /^sk_live_/.test(k) ? 'live secret' : /^sk_test_/.test(k) ? 'test secret' : /^rk_live_/.test(k) ? 'live restricted' : /^rk_test_/.test(k) ? 'test restricted' : /^pk_/.test(k) ? 'publishable (wrong key)' : 'unrecognised';
  return { set: true, type, ok: /^(sk|rk)_(live|test)_/.test(k), live: /_live_/.test(k), masked: k.slice(0, 8) + '…' + k.slice(-4), hadSpaces: k !== String(process.env.STRIPE_SECRET_KEY || '') };
}
async function call(method, path, body) {
  const key = secret();
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  const r = await fetch(BASE + path, {
    method,
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': VERSION },
    body: body ? form(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((j.error && j.error.message) || ('Stripe returned ' + r.status));
    err.status = r.status; err.param = j.error && j.error.param; err.code = j.error && j.error.code;
    throw err;
  }
  return j;
}
// Checks the key against Stripe with a harmless read. Returns { ok, error }.
async function check() {
  const info = keyInfo();
  if (!info.ok) return Object.assign(info, { works: false, error: info.set ? 'This is not a secret key (it should start with sk_live_ or sk_test_).' : 'STRIPE_SECRET_KEY is not set in Vercel.' });
  try { await call('GET', 'checkout/sessions?limit=1'); return Object.assign(info, { works: true }); }
  catch (e) { return Object.assign(info, { works: false, error: e.message }); }
}
// Signs links to print files so only Gelato (via the order) can fetch a customer's artwork.
function sign(value) {
  return crypto.createHmac('sha256', secret()).update('om-print:' + value).digest('hex').slice(0, 40);
}
function verify(value, sig) {
  const a = Buffer.from(sign(value)), b = Buffer.from(String(sig || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), sign, verify, keyInfo, check, secret };
