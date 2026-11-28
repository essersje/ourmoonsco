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
async function call(method, path, body) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  const r = await fetch(BASE + path, {
    method,
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': VERSION },
    body: body ? form(body) : undefined
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Stripe ' + path + ': ' + ((j.error && j.error.message) || r.status));
  return j;
}
// Signs links to print files so only Gelato (via the order) can fetch a customer's artwork.
function sign(value) {
  return crypto.createHmac('sha256', process.env.STRIPE_SECRET_KEY || '').update('om-print:' + value).digest('hex').slice(0, 40);
}
function verify(value, sig) {
  const a = Buffer.from(sign(value)), b = Buffer.from(String(sig || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), sign, verify };
