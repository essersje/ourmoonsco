#!/usr/bin/env node
// Creates the Our Moons products, prices and shipping rates in Stripe, then prints
// the environment variables to paste into Vercel.
//
//   STRIPE_SECRET_KEY=sk_test_... node scripts/setup-stripe.mjs \
//     --currency usd --poster 45 --framed 95 --canvas 109 --card 12 --shipping 9.95
//
// Run it once in test mode (sk_test_...) and once in live mode (sk_live_...).
// Prices are in whole currency units; the script converts them to cents.

const key = process.env.STRIPE_SECRET_KEY;
if (!key) { console.error('Set STRIPE_SECRET_KEY first.'); process.exit(1); }

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]]);
  return acc;
}, []));
const currency = (args.currency || 'usd').toLowerCase();
const need = ['poster', 'framed', 'canvas', 'card', 'shipping'];
for (const n of need) if (!args[n] || isNaN(Number(args[n]))) { console.error(`Missing --${n} <amount>`); process.exit(1); }
const cents = (v) => Math.round(Number(v) * 100);

function form(obj, prefix, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const name = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, name, out);
    else out.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}
async function post(path, body) {
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form(body)
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error && j.error.message}`);
  return j;
}

const products = [
  ['POSTER', 'Three Moons print: Poster', 'A personalised print of your two birth moons and the moon the night you met.', args.poster],
  ['FRAMED', 'Three Moons print: Framed poster', 'A personalised framed print of your two birth moons and the moon the night you met.', args.framed],
  ['CANVAS', 'Three Moons print: Canvas', 'A personalised canvas of your two birth moons and the moon the night you met.', args.canvas],
  ['CARD', 'Relationship moon reading card', 'Your relationship moon reading, printed on cotton card.', args.card]
];

const env = {};
for (const [k, name, description, amount] of products) {
  const p = await post('products', {
    name, description, shippable: true,
    default_price_data: { currency, unit_amount: cents(amount), tax_behavior: 'exclusive' },
    metadata: { ourmoons: k.toLowerCase() }
  });
  env[`STRIPE_PRICE_${k}`] = p.default_price;
}
const est = { minimum: { unit: 'business_day', value: 9 }, maximum: { unit: 'business_day', value: 13 } };
const standard = await post('shipping_rates', {
  display_name: 'Worldwide shipping (made in 2–3 days, delivered in 7–10)', type: 'fixed_amount',
  fixed_amount: { amount: cents(args.shipping), currency }, delivery_estimate: est, tax_behavior: 'exclusive'
});
const free = await post('shipping_rates', {
  display_name: 'Free worldwide shipping (made in 2–3 days, delivered in 7–10)', type: 'fixed_amount',
  fixed_amount: { amount: 0, currency }, delivery_estimate: est, tax_behavior: 'exclusive'
});
env.STRIPE_SHIPPING_RATE_STANDARD = standard.id;
env.STRIPE_SHIPPING_RATE_FREE = free.id;
env.FREE_SHIPPING_THRESHOLD = String(cents(args.threshold || 99));

console.log('\nAdd these in Vercel → Project → Settings → Environment Variables, along with STRIPE_SECRET_KEY:\n');
for (const [k, v] of Object.entries(env)) console.log(`${k}=${v}`);
console.log('\nAnd set the matching display prices in assets/js/config.js.');
