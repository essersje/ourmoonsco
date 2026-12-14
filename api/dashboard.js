// PRIVATE sales dashboard at /admin (rewritten here in vercel.json): visitor funnel per landing page,
// sales page and quiz drop-off, print options funnel, campaigns, and money from Stripe.
// Password-protected: your browser asks for a username (anything) and a password, which is
// ADMIN_PASSWORD from Vercel, or the same admin token as /api/admin.
// Logging in marks your browser as yours, so your own visits are left out of stats, Meta and TikTok.
const crypto = require('crypto');
const stripe = require('../lib/stripe.js');
const C = require('../assets/js/catalog.js');
const { hasDb, query } = require('../lib/db.js');
const A = require('../lib/analytics.js');
const { orderFromSession } = require('../lib/order.js');

const ADMIN_HASH = 'f9aec98fa9c64057ea1d44263a3b3d1d6ffb9b4cc6de216d4adcc27d05cdeb0e'; // same token as /api/admin
const TZ = 'America/Toronto';
const RANGES = [1, 7, 30, 90, 365];

// ---------- formatting ----------
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pctNum = (a, b) => (b ? (a / b) * 100 : 0);
const pct = (a, b) => { if (!b) return '—'; const p = pctNum(a, b); return (p < 10 && p > 0 ? p.toFixed(1) : Math.round(p)) + '%'; };
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const num = (n) => Number(n || 0).toLocaleString('en-US');
const when = (d) => new Date(d).toLocaleString('en-CA', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' });
const minutes = (m) => (m < 1 ? '< 1 min' : m < 90 ? Math.round(m) + ' min' : m < 2880 ? (m / 60).toFixed(1) + ' hrs' : (m / 1440).toFixed(1) + ' days');

// ---------- what we track ----------
const PAGE_NAMES = { '/': 'Main page (for him)', '/for-him': '/for-him (for him)', '/for-her': '/for-her (for her)', '/for-us': '/for-us (any couple)', '/quiz': '/quiz (moon quiz)' };
const pageName = (k) => PAGE_NAMES[k] || k;

const FUNNEL = [
  { key: 'landed', label: 'Visited a landing page', hint: '' },
  { key: 'moons', label: 'Made their moons (creator or quiz result)', hint: 'Most visitors leave before they make their moons. Look at the headline and the first screen: on the sales pages, how quickly people reach the moon creator (drop-off map below); on the quiz, which question loses them.' },
  { key: 'continue', label: 'Clicked “Choose size & frame”', hint: 'People see their moons but don’t move on. Look at the preview, the moon reading and the button itself, and whether the price (“From $…”) puts them off.' },
  { key: 'customize_view', label: 'Reached print options', hint: 'Clicks aren’t turning into page loads. Check /customize loads quickly, especially on mobile.' },
  { key: 'cz_review', label: 'Reached review', hint: 'People drop out while choosing format, size, frame and paper. The print options table below shows which step.' },
  { key: 'checkout_click', label: 'Clicked checkout (went to Stripe)', hint: 'People see the total and don’t click checkout. Look at the review page: total, shipping, delivery dates and trust signals.' },
  { key: 'purchase', label: 'Paid', hint: 'People open Stripe checkout but don’t pay. Check the shipping price shown at checkout, declined cards in Stripe, and the abandoned checkouts below.' }
];

// Sales page sections, top to bottom (each <section> in index.html, keyed by its id or heading id).
const SECTIONS = [
  ['hero', 'Top: “The universe kept a record of the night you met”'],
  ['why', '“He’s impossible to buy for” / “She’s had flowers”'],
  ['create', 'Moon creator (“See your three moons”)'],
  ['moon_reading_pdf', 'Moon reading PDF'],
  ['story', '“Before you were us”'],
  ['three', '“One print. Three nights that made you.”'],
  ['gift', '“The gift that makes him go quiet”'],
  ['classic', '“Three moons, one story”'],
  ['steps', '“Make yours in three steps”'],
  ['after', 'What happens after you order'],
  ['promise', 'Our promise'],
  ['occasions', '“For the moments that matter”'],
  ['faq', 'FAQ'],
  ['close', 'Closing: “You were always on your way to each other”']
];

const QUIZ = [
  ['intro', 'Start screen'], ['q1', 'Q1 What do you love most about your story?'], ['q2', 'Q2 Do you remember the moon the night you met?'],
  ['q3', 'Q3 Who are your moons for?'], ['b1', 'Bridge 1'], ['q4', 'Q4 What’s the occasion?'], ['q5', 'Q5 When is it?'],
  ['q6', 'Q6 First names'], ['b2', 'Bridge 2 (“Halfway there”)'], ['q7a', 'Q7a First birthday and city'], ['q7b', 'Q7b Second birthday and city'],
  ['q8', 'Q8 The night you met'], ['b3', 'Bridge 3 (“Almost there”)'], ['q9', 'Q9 Gift habits / your home'], ['q10', 'Q10 “Most gifts get forgotten”'],
  ['q11', 'Q11 The thing I’d hate most'], ['q12', 'Q12 “Our story is worth keeping”'], ['loading', 'Calculating screen'], ['email', 'Email step'], ['result', 'Result (their moons)']
];

const OPTIONS = [
  ['customize_view', 'Opened print options'], ['cz_format', 'Format (framed, poster, canvas)'], ['cz_size', 'Size'], ['cz_frame', 'Frame (framed only)'],
  ['cz_paper', 'Paper (framed and poster)'], ['cz_depth', 'Depth (canvas only)'], ['cz_review', 'Review'], ['checkout_click', 'Clicked checkout'], ['purchase', 'Paid']
];

// ---------- auth ----------
function authorised(req) {
  const h = String(req.headers.authorization || '');
  if (!h.startsWith('Basic ')) return false;
  const decoded = Buffer.from(h.slice(6), 'base64').toString('utf8');
  const given = decoded.slice(decoded.indexOf(':') + 1);
  if (!given) return false;
  const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const pass = String(process.env.ADMIN_PASSWORD || '').trim();
  if (pass && eq(given, pass)) return true;
  return eq(crypto.createHash('sha256').update(given).digest('hex'), ADMIN_HASH);
}

// ---------- Stripe ----------
async function listAll(path, gte) {
  const out = [];
  let after = '';
  for (let page = 0; page < 40; page++) {
    const j = await stripe.get(`${path}?limit=100&created%5Bgte%5D=${gte}${after ? '&starting_after=' + after : ''}`);
    out.push(...(j.data || []));
    if (!j.has_more || !j.data.length) break;
    after = j.data[j.data.length - 1].id;
  }
  return out;
}

async function stripeNumbers(f, resetAt) {
  const gte = Math.max(Math.floor(Date.now() / 1000) - f.days * 86400, resetAt ? Math.floor(resetAt.getTime() / 1000) : 0);
  let sessions = [], refunds = [], error = '';
  try {
    [sessions, refunds] = await Promise.all([listAll('checkout/sessions', gte), listAll('refunds', gte)]);
  } catch (e) {
    error = e.message || 'Couldn’t reach Stripe.';
  }
  const m = (s) => s.metadata || {};
  const matches = (md) => (!f.campaign || (md.utm_campaign || '(none)') === f.campaign) && (!f.source || (md.utm_source || '(direct)') === f.source)
    && (!f.landing || (md.landing || '(unknown)') === f.landing) && (!f.device || md.device === f.device);
  const mine = sessions.filter((s) => m(s).format && m(s).internal !== '1' && matches(m(s)));
  const paid = mine.filter((s) => s.status === 'complete' && s.payment_status === 'paid');
  const piOf = (s) => (typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent && s.payment_intent.id);
  const piIds = new Set(paid.map(piOf));
  const revenue = paid.reduce((t, s) => t + (s.amount_total || 0) / 100, 0);
  const refunded = refunds.filter((r) => r.status === 'succeeded' && piIds.has(typeof r.payment_intent === 'string' ? r.payment_intent : r.payment_intent && r.payment_intent.id))
    .reduce((t, r) => t + r.amount / 100, 0);
  const isExpress = (s) => ((s.shipping_cost && s.shipping_cost.amount_total) || 0) > C.shippingFor(s.amount_subtotal || 0);
  const byFormat = {};
  paid.forEach((s) => {
    const k = m(s).format;
    byFormat[k] = byFormat[k] || { orders: 0, revenue: 0 };
    byFormat[k].orders++; byFormat[k].revenue += (s.amount_total || 0) / 100;
  });
  const paidKeys = new Set(paid.map((s) => [m(s).name_1, m(s).name_2, m(s).met_date].join('|')));
  // Opened Stripe checkout but didn't pay (and didn't buy the same print in another session).
  const abandoned = mine.filter((s) => s.status === 'expired' || (s.status === 'open' && s.created < Date.now() / 1000 - 3600))
    .filter((s) => !paidKeys.has([m(s).name_1, m(s).name_2, m(s).met_date].join('|')));
  return { error, opened: mine.length, orders: paid.length, revenue, refunded, express: paid.filter(isExpress).length, byFormat, paid, abandoned, isExpress };
}

const describe = (s) => { try { return C.describe(orderFromSession(s)); } catch (e) { return (s.metadata && s.metadata.format) || ''; } };

// ---------- page pieces ----------
const kpi = (label, value, sub) => `<div class="kpi"><small>${esc(label)}</small><b>${esc(value)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const bar = (value, label) => `<div class="bar"><span style="width:${Math.min(100, Math.max(0, value))}%"></span><em>${esc(label)}</em></div>`;

const CSS = `
:root{--ink:#141B2D;--cream:#F7F2EA;--line:#E6DDCD;--muted:#5B6070;--gold:#C8A96A;--goldd:#7A5B24;--good:#2F6B3A;--goodbg:#E5F0E2;--warn:#8A5A00;--warnbg:#FFF1CC;--bad:#9B2C2C;--badbg:#FBE3E1}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--cream);color:var(--ink)}
header{background:var(--ink);color:#F3EBDD;padding:18px 0}header .sub{color:#C9C2B4;font-size:13px;margin-top:4px}
.wrap{max-width:1150px;margin:0 auto;padding:0 16px}main.wrap{padding-top:16px;padding-bottom:60px}
h1{font:500 26px/1.2 Georgia,serif;margin:0}h2{font:500 22px/1.2 Georgia,serif;margin:36px 0 10px}
.fine{font-size:13px;color:var(--muted);margin:4px 0 12px}
.note{background:var(--warnbg);color:var(--warn);border-radius:12px;padding:12px 14px;margin:12px 0}.note.ok{background:var(--goodbg);color:var(--good)}.note.bad{background:var(--badbg);color:var(--bad)}
.filters{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:12px 0}
.filters label{display:flex;flex-direction:column;font-size:12px;color:var(--muted);gap:3px}
.filters select,.filters input{font:inherit;color:var(--ink);padding:6px 8px;border:1px solid #CFC5B3;border-radius:8px;background:#fff}
.filters button{font:inherit;background:var(--ink);color:#fff;border:0;border-radius:999px;padding:8px 16px;cursor:pointer}.filters button.danger{background:var(--bad)}
.filters a{font-size:13px;color:var(--goldd)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}
.kpi{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}
.kpi b{font:500 24px/1.2 Georgia,serif}.kpi small{font-size:12px;color:var(--muted)}
.insights{background:#fff;border:1px solid var(--line);border-left:4px solid var(--gold);border-radius:14px;padding:6px 16px;margin:14px 0}.insights p{margin:10px 0}
.tw{overflow-x:auto;background:#fff;border:1px solid var(--line);border-radius:14px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:8px 12px;text-align:left;border-bottom:1px solid #F0E9DC;vertical-align:middle}
th{font-size:12px;font-weight:600;color:var(--muted);background:#FBF8F2;white-space:nowrap}tr:last-child td{border-bottom:0}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.lost{color:var(--bad)}
.bar{position:relative;background:#F0E9DC;border-radius:6px;height:22px;min-width:120px}.bar span{position:absolute;inset:0 auto 0 0;background:var(--gold);border-radius:6px}
.bar em{position:relative;font-style:normal;font-size:12px;line-height:22px;padding-left:8px;font-variant-numeric:tabular-nums}
.ranges{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}.ranges a{padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:#fff;color:var(--ink);text-decoration:none;font-size:13px}
.ranges a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
tr.best td{background:#FBF5E6}
`;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (!authorised(req)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Our Moons admin", charset="UTF-8"');
    return res.status(401).send('Authentication required');
  }
  // Mark this browser as yours, so your own visits are left out of stats, Meta and TikTok.
  res.setHeader('Set-Cookie', 'om_internal=1; Path=/; Max-Age=63072000; SameSite=Lax; Secure');

  const url = new URL(req.url, 'http://x');
  const sp = Object.fromEntries(url.searchParams.entries());

  // ---------- start fresh (POST from the form at the bottom) ----------
  if (req.method === 'POST') {
    let b = req.body;
    if (typeof b === 'string') b = Object.fromEntries(new URLSearchParams(b));
    const back = (ok, msg) => { res.statusCode = 303; res.setHeader('Location', `/admin?reset=${ok ? 'ok' : 'error'}&msg=${encodeURIComponent(msg)}#reset`); res.end(); };
    if (String((b && b.confirm) || '').trim().toUpperCase() !== 'WIPE') return back(false, 'Type WIPE to confirm.');
    if (!hasDb()) return back(false, 'No database connected.');
    try {
      const del = await query(`with d as (delete from events where name <> 'admin_reset' returning 1) select count(*)::int as n from d`);
      await query(`insert into events (vid, name) values ('admin', 'admin_reset')`);
      return back(true, `Wiped ${del[0] ? del[0].n : 0} events. Stats now start from this moment.`);
    } catch (e) {
      return back(false, String(e.message || 'Couldn’t wipe.').slice(0, 300));
    }
  }

  const days = RANGES.includes(Number(sp.days)) ? Number(sp.days) : 30;
  const f = { days, campaign: sp.campaign || undefined, source: sp.source || undefined, landing: sp.landing || undefined, device: sp.device || undefined };
  const by = sp.by && A.DIMENSIONS[sp.by] ? sp.by : 'campaign';
  const db = hasDb();

  const resetAt = db ? await A.lastReset().catch(() => null) : null;
  const [money, analytics] = await Promise.all([
    stripeNumbers(f, resetAt),
    db ? Promise.all([A.stageCounts(f), A.breakdown(by, f), by === 'landing' ? null : A.breakdown('landing', f), A.daily(f), A.timeToPurchase(f), A.filterOptions(days)])
      .then(([sc, rows, pages, daysRows, ttp, options]) => ({ counts: sc.counts, revenue: sc.revenue, rows, pages: pages || rows, days: daysRows, ttp, options }))
      .catch((e) => ({ error: e.message })) : null
  ]);

  const qs = (patch) => {
    const p = new URLSearchParams();
    Object.entries(Object.assign({ days: String(days), campaign: f.campaign, source: f.source, landing: f.landing, device: f.device, by }, patch)).forEach(([k, v]) => v && p.set(k, v));
    return '/admin?' + p.toString();
  };

  const a = analytics && !analytics.error ? analytics : null;
  const c = (a && a.counts) || {};
  const visitors = c.landed || 0;
  const buyers = c.purchase || 0;
  const evRevenue = a ? a.revenue.purchase || 0 : 0;
  const salesV = c.sales_landed || 0;
  const quizV = c.quiz_landed || 0;

  // ---------- insights ----------
  const insights = [];
  if (a) {
    if (visitors < 100) insights.push(`<b>Early data:</b> ${visitors} visitor${visitors === 1 ? '' : 's'} so far. With under ~100 visitors (and ~20 sales), percentages swing a lot, so treat them as directional.`);
    let leak = null;
    for (let i = 1; i < FUNNEL.length; i++) {
      const prev = c[FUNNEL[i - 1].key] || 0, cur = c[FUNNEL[i].key] || 0;
      if (prev < 10) continue;
      const lost = 100 - pctNum(cur, prev);
      if (!leak || lost > leak.lost) leak = { from: FUNNEL[i - 1].label, to: FUNNEL[i].label, lost, hint: FUNNEL[i].hint };
    }
    if (leak) insights.push(`<b>Biggest leak:</b> ${Math.round(leak.lost)}% are lost between “${esc(leak.from)}” and “${esc(leak.to)}”. ${esc(leak.hint)}`);
    if (salesV >= 10) {
      let prev = salesV, prevLabel = 'the top of the page', pageLeak = null;
      for (const [key, label] of SECTIONS) {
        const n = c['sec_' + key] || 0, lost = pctNum(prev - n, salesV);
        if (!pageLeak || lost > pageLeak.lost) pageLeak = { after: prevLabel, lost };
        prev = n; prevLabel = label;
      }
      if (pageLeak && pageLeak.lost > 0) insights.push(`<b>Biggest drop on the sales pages:</b> ${Math.round(pageLeak.lost)}% of visitors leave right after ${esc(pageLeak.after)}.`);
    }
    const ranked = a.pages.filter((r) => r.landed >= 30 && r.key !== '(unknown)').sort((x, y) => y.revenue / y.landed - x.revenue / x.landed || y.buyers / y.landed - x.buyers / x.landed);
    if (ranked.length >= 2) {
      const best = ranked[0], worst = ranked[ranked.length - 1];
      insights.push(`<b>Best landing page:</b> ${esc(pageName(best.key))}, ${usd(best.revenue / best.landed)} per visitor (${pct(best.buyers, best.landed)} buy) vs ${usd(worst.revenue / worst.landed)} on ${esc(pageName(worst.key))}. Pages with under 30 visitors aren’t compared.`);
    }
  }

  // ---------- tables ----------
  const funnelRows = FUNNEL.map((s, i) => {
    const n = c[s.key] || 0, prev = i ? c[FUNNEL[i - 1].key] || 0 : n;
    return `<tr><td>${esc(s.label)}</td><td class="num">${num(n)}</td><td>${bar(pctNum(n, visitors), pct(n, visitors))}</td><td class="num">${i ? pct(n, prev) : ''}</td><td class="num lost">${i && prev ? num(prev - n) : ''}</td></tr>`;
  }).join('');

  const bestKey = a && a.pages.filter((r) => r.landed >= 30).sort((x, y) => y.revenue / y.landed - x.revenue / x.landed)[0];
  const breakdownTable = (rows, dim) => `<div class="tw"><table><thead><tr><th>${esc(A.DIMENSIONS[dim].label)}</th><th class="num">Visitors</th><th class="num">Made moons</th><th class="num">Clicked size &amp; frame</th><th class="num">Print options</th><th class="num">Review</th><th class="num">Checkout</th><th class="num">Buyers</th><th class="num">Conv.</th><th class="num">Revenue</th><th class="num">Rev / visitor</th></tr></thead><tbody>
${rows.length ? rows.map((r) => `<tr${dim === 'landing' && bestKey && bestKey.key === r.key ? ' class="best"' : ''}><td>${esc(dim === 'landing' ? pageName(r.key) : r.key)}</td><td class="num">${num(r.landed)}</td><td class="num">${pct(r.moons, r.landed)}</td><td class="num">${pct(r.cont, r.landed)}</td><td class="num">${pct(r.options, r.landed)}</td><td class="num">${pct(r.review, r.landed)}</td><td class="num">${pct(r.checkout, r.landed)}</td><td class="num">${r.buyers}</td><td class="num">${pct(r.buyers, r.landed)}</td><td class="num">${usd(r.revenue)}</td><td class="num">${r.landed ? usd(r.revenue / r.landed) : '—'}</td></tr>`).join('') : '<tr><td colspan="11">No data yet.</td></tr>'}
</tbody></table></div>`;

  const sectionRows = SECTIONS.map(([key, label], i) => {
    const n = c['sec_' + key] || 0, next = i < SECTIONS.length - 1 ? c['sec_' + SECTIONS[i + 1][0]] || 0 : null;
    return `<tr><td>${esc(label)}</td><td class="num">${num(n)}</td><td>${bar(pctNum(n, salesV), pct(n, salesV))}</td><td class="num lost">${next != null && n ? pct(n - next, salesV) : ''}</td></tr>`;
  }).join('');

  const quizShown = QUIZ.filter(([k], i) => i === 0 || k === 'result' || (c['qz_' + k] || 0) > 0);
  const quizRows = quizShown.map(([key, label], i) => {
    const n = c['qz_' + key] || 0, prev = i ? c['qz_' + quizShown[i - 1][0]] || 0 : n;
    return `<tr><td>${esc(label)}</td><td class="num">${num(n)}</td><td>${bar(pctNum(n, quizV), pct(n, quizV))}</td><td class="num">${i ? pct(n, prev) : ''}</td><td class="num lost">${i && prev > n ? num(prev - n) : ''}</td></tr>`;
  }).join('') + `<tr><td>Clicked “Choose size &amp; frame”</td><td class="num">${num(c.quiz_continue)}</td><td>${bar(pctNum(c.quiz_continue, quizV), pct(c.quiz_continue, quizV))}</td><td class="num">${pct(c.quiz_continue, c.qz_result)}</td><td class="num lost">${c.qz_result > c.quiz_continue ? num(c.qz_result - c.quiz_continue) : ''}</td></tr>`;

  const optBase = c.customize_view || 0;
  const optionRows = OPTIONS.map(([key, label]) => {
    const n = c[key] || 0;
    return `<tr><td>${esc(label)}</td><td class="num">${num(n)}</td><td>${bar(pctNum(n, optBase), pct(n, optBase))}</td></tr>`;
  }).join('');

  const dayRows = a && a.days.length ? a.days.map((d) => `<tr><td>${esc(d.day)}</td><td class="num">${d.landed}</td><td class="num">${d.moons}</td><td class="num">${d.options}</td><td class="num">${d.checkout}</td><td class="num">${d.buyers}</td><td class="num">${pct(d.buyers, d.landed)}</td><td class="num">${usd(d.revenue)}</td><td class="num">${d.landed ? usd(d.revenue / d.landed) : '—'}</td></tr>`).join('') : '<tr><td colspan="9">No visitors yet.</td></tr>';

  const opts = (list, cur) => '<option value="">All</option>' + (list || []).map((x) => `<option${x === cur ? ' selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('');
  const landingOpts = '<option value="">All</option>' + [...new Set([...Object.keys(PAGE_NAMES), ...((a && a.options.landings) || [])])].map((x) => `<option${x === f.landing ? ' selected' : ''} value="${esc(x)}">${esc(pageName(x))}</option>`).join('');

  const fmtName = (k) => (C.formats[k] && C.formats[k].name) || k;
  const recent = money.paid.slice(0, 25).map((s) => { const md = s.metadata || {}; return `<tr><td>${esc(when(s.created * 1000))}</td><td>${esc((md.name_1 || '') + ' & ' + (md.name_2 || ''))}</td><td>${esc(describe(s))}</td><td class="num">${usd((s.amount_total || 0) / 100)}</td><td>${money.isExpress(s) ? 'Express' : 'Standard'}</td><td>${esc(pageName(md.landing || ''))}</td><td>${esc(md.utm_campaign || '')}</td><td>${esc(md.device || '')}</td></tr>`; }).join('');
  const abandoned = money.abandoned.slice(0, 100).map((s) => { const md = s.metadata || {}, em = (s.customer_details && s.customer_details.email) || s.customer_email || ''; return `<tr><td>${esc(when(s.created * 1000))}</td><td>${esc(em)}</td><td>${esc((md.name_1 || '') + ' & ' + (md.name_2 || ''))}</td><td>${esc(describe(s))}</td><td class="num">${usd((s.amount_total || 0) / 100)}</td><td>${esc(pageName(md.landing || ''))}</td><td>${esc(md.utm_campaign || '')}</td></tr>`; }).join('');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Our Moons · Sales dashboard</title><style>${CSS}</style></head><body>
<header><div class="wrap"><h1>Our Moons · Sales dashboard</h1><div class="sub">Visitors, landing pages, funnel and money. Times in Montréal time. Private: don’t share this page.</div></div></header>
<main class="wrap">
${resetAt ? `<p class="fine">Counting from ${esc(when(resetAt))} (last wipe). Your own browser is excluded.</p>` : '<p class="fine">Your own browser is excluded from all numbers (it’s marked when you log in here).</p>'}

<form class="filters" method="get" action="/admin">
<label>Period<select name="days">${RANGES.map((r) => `<option value="${r}"${r === days ? ' selected' : ''}>${r === 1 ? 'Last 24 hours' : 'Last ' + r + ' days'}</option>`).join('')}</select></label>
<label>Landing page<select name="landing">${landingOpts}</select></label>
<label>Campaign<select name="campaign">${opts(a && a.options.campaigns, f.campaign)}</select></label>
<label>Source<select name="source">${opts(a && a.options.sources, f.source)}</select></label>
<label>Device<select name="device"><option value="">All</option>${['mobile', 'desktop', 'tablet'].map((d) => `<option value="${d}"${d === f.device ? ' selected' : ''}>${d[0].toUpperCase() + d.slice(1)}</option>`).join('')}</select></label>
<input type="hidden" name="by" value="${esc(by)}"><button type="submit">Apply</button>
${f.campaign || f.source || f.device || f.landing ? `<a href="${esc(qs({ campaign: '', source: '', device: '', landing: '' }))}">Clear filters</a>` : ''}
</form>

${!db ? `<div class="note"><b>Visitor tracking needs a database.</b> In Vercel, open the Our Moons project → <b>Storage</b> → <b>Create Database</b> → <b>Neon</b> (free plan) → connect it to all environments, then redeploy. Visitor numbers start counting from that moment. The money numbers below already work.</div>` : ''}
${analytics && analytics.error ? `<div class="note bad">Database error: ${esc(analytics.error)}</div>` : ''}

<div class="kpis">
${kpi('Visitors', a ? num(visitors) : '—', 'unique, all landing pages')}
${kpi('Buyers', String(a ? buyers : money.orders))}
${kpi('Visitor → buyer', a ? pct(buyers, visitors) : '—', 'conversion rate')}
${kpi('Revenue per visitor', a && visitors ? usd(evRevenue / visitors) : '—', 'incl. shipping')}
${kpi('Revenue', usd(money.revenue), 'from Stripe, incl. shipping')}
${kpi('Avg order value', money.orders ? usd(money.revenue / money.orders) : '—')}
${kpi('Refunded', usd(money.refunded), pct(money.refunded, money.revenue) + ' of revenue')}
${kpi('Time to buy (median)', a && a.ttp.medianMinutes != null ? minutes(a.ttp.medianMinutes) : '—', 'landing → payment')}
</div>

${insights.length ? `<div class="insights">${insights.map((t) => `<p>${t}</p>`).join('')}</div>` : ''}

${a ? `
<h2>Landing pages</h2>
<p class="fine">Each visitor is credited to the page they last arrived on from outside the site (an ad, a link). Percentages are of that page’s visitors. The best page by revenue per visitor (30+ visitors) is highlighted.</p>
${breakdownTable(a.pages, 'landing')}

<h2>Funnel</h2>
<div class="tw"><table><thead><tr><th>Stage</th><th class="num">People</th><th style="width:34%">% of visitors</th><th class="num">% of previous step</th><th class="num">Lost here</th></tr></thead><tbody>${funnelRows}</tbody></table></div>
<p class="fine">Also: ${num(c.save_design)} saved their design by email, and ${num(c.thankyou_view)} reached the thank-you page.</p>

<h2>Sales page drop-off map</h2>
<p class="fine">/, /for-him, /for-her and /for-us (${num(salesV)} visitors). Share who scrolled far enough to see each section, top to bottom. Filter by landing page to see one page on its own.</p>
<div class="tw"><table><thead><tr><th>Section</th><th class="num">People</th><th style="width:40%">% of sales page visitors</th><th class="num">Left before next</th></tr></thead><tbody>${sectionRows}</tbody></table></div>
<div class="kpis">
${kpi('Revealed their moons', pct(c.sales_moons, salesV), num(c.sales_moons) + ' people')}
${kpi('Saved design by email', pct(c.sales_save, salesV), num(c.sales_save) + ' people')}
${kpi('Clicked size & frame', pct(c.sales_continue, salesV), num(c.sales_continue) + ' people')}
${[25, 50, 75, 100].map((m) => kpi(`Scrolled ${m}% of page`, pct(c['scroll_' + m] || 0, salesV), num(c['scroll_' + m]) + ' people')).join('')}
</div>

<h2>Moon quiz drop-off</h2>
<p class="fine">/quiz (${num(quizV)} visitors). Screens nobody reached in this period are hidden (shorter quiz lengths and some answers skip questions). ${num(c.quiz_save)} gave their email.</p>
<div class="tw"><table><thead><tr><th>Screen</th><th class="num">People</th><th style="width:36%">% of quiz visitors</th><th class="num">% of previous</th><th class="num">Lost here</th></tr></thead><tbody>${quizRows}</tbody></table></div>

<h2>Print options</h2>
<p class="fine">Of everyone who opened /customize, the share who reached each step. Frame, paper and depth only show for the formats that have them.</p>
<div class="tw"><table><thead><tr><th>Step</th><th class="num">People</th><th style="width:45%">% of people on print options</th></tr></thead><tbody>${optionRows}</tbody></table></div>

<h2>Breakdown</h2>
<div class="ranges">${Object.keys(A.DIMENSIONS).map((d) => `<a href="${esc(qs({ by: d }))}" class="${d === by ? 'on' : ''}">${esc(A.DIMENSIONS[d].label.split(' (')[0])}</a>`).join('')}</div>
${breakdownTable(a.rows, by)}

<h2>By day</h2>
<div class="tw"><table><thead><tr><th>Day</th><th class="num">Visitors</th><th class="num">Made moons</th><th class="num">Print options</th><th class="num">Checkout</th><th class="num">Buyers</th><th class="num">Conv.</th><th class="num">Revenue</th><th class="num">Rev / visitor</th></tr></thead><tbody>${dayRows}</tbody></table></div>
` : ''}

<h2>Money (from Stripe)</h2>
${money.error ? `<div class="note bad">Stripe error: ${esc(money.error)}</div>` : ''}
<div class="kpis">
${kpi('Orders', String(money.orders))}
${kpi('Revenue', usd(money.revenue))}
${kpi('Express shipping', pct(money.express, money.orders), money.express + ' orders')}
${kpi('Checkout → paid', pct(money.orders, money.opened), money.opened + ' Stripe checkouts opened')}
${Object.keys(C.formats).map((k) => kpi(fmtName(k), String((money.byFormat[k] || {}).orders || 0) + ' orders', usd((money.byFormat[k] || {}).revenue || 0))).join('')}
</div>

<h2>Recent orders</h2>
<div class="tw"><table><thead><tr><th>When</th><th>Couple</th><th>Print</th><th class="num">Paid</th><th>Shipping</th><th>Landing page</th><th>Campaign</th><th>Device</th></tr></thead><tbody>${recent || '<tr><td colspan="8">No orders in this period.</td></tr>'}</tbody></table></div>

<h2>Abandoned checkouts (${money.abandoned.length})</h2>
<p class="fine">Opened Stripe checkout but didn’t pay. Shows up about 24 hours after they leave, when Stripe expires the checkout (or after an hour if it’s still open). Stripe only keeps an email if they typed one in.</p>
<div class="tw"><table><thead><tr><th>When</th><th>Email</th><th>Couple</th><th>Print</th><th class="num">Total</th><th>Landing page</th><th>Campaign</th></tr></thead><tbody>${abandoned || '<tr><td colspan="7">None.</td></tr>'}</tbody></table></div>

<h2 id="reset">Start fresh</h2>
<p class="fine">Deletes all visitor and funnel data and starts the stats from now (for example before launching new ads). Stripe orders aren’t touched; the dashboard just stops counting anything from before the wipe.</p>
${sp.reset ? `<div class="note ${sp.reset === 'ok' ? 'ok' : 'bad'}">${sp.reset === 'ok' ? '✓ ' : 'Couldn’t wipe: '}${esc(sp.msg || '')}</div>` : ''}
<form class="filters" method="post" action="/admin"><label>Type WIPE to confirm<input name="confirm" autocomplete="off" required style="width:9rem"></label><button type="submit" class="danger">Wipe visitor data</button></form>

<p class="fine">Visitor numbers are unique people (one anonymous ID per browser), counted by the site itself, so ad blockers don’t affect them. Revenue in the landing page, breakdown and daily tables counts purchases tracked since the database was connected; the Stripe section is the full record. Gelato costs and margins are on the other admin page (/api/admin with your token).</p>
</main></body></html>`;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(html);
};
