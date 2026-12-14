// First-party funnel events: which stage each (anonymous) visitor reached. Feeds /admin.
// Browser stages come in through /api/e; purchases are written by the Stripe webhook.
const { hasDb, query } = require('./db.js');

// Every stage the browser may report (see assets/js/analytics.js).
const CLIENT_EVENTS = /^(landed|sec_[a-z0-9_]{1,30}|scroll_(25|50|75|100)|moons|continue|save_design|customize_view|cz_(format|size|frame|paper|depth|review)|checkout_click|thankyou_view|qz_[a-z0-9_]{1,12})$/;

// The ad landing pages. Anything else is recorded as "(other)".
const LANDINGS = ['/', '/for-him', '/for-her', '/for-us', '/quiz'];
const landingOf = (p) => (LANDINGS.includes(p) ? p : p ? '(other)' : null);

const COLS = ['vid', 'name', 'ref', 'value', 'path', 'landing', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'device', 'country'];

async function logEvents(rows) {
  if (!hasDb() || !rows.length) return;
  const params = [];
  const values = rows.map((r) => '(' + COLS.map((c) => {
    const v = r[c];
    params.push(v === undefined || v === '' ? null : typeof v === 'string' ? v.slice(0, 300) : v);
    return '$' + params.length;
  }).join(',') + ')');
  try {
    await query(`insert into events (${COLS.join(',')}) values ${values.join(',')} on conflict do nothing`, params);
  } catch (e) {
    console.error('event log failed', e.message);
  }
}

function deviceFromUA(ua) {
  ua = String(ua || '');
  if (/ipad|tablet|kindle|playbook|silk|(android(?!.*mobile))/i.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}
const isBot = (ua) => !ua || /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|axios|node-fetch/i.test(ua);

function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(/;\s*/).forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) { try { out[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); } catch (e) { out[p.slice(0, i)] = p.slice(i + 1); } }
  });
  return out;
}
// Your own browser (marked when you log into /admin) is left out of stats and ad tracking.
const isInternal = (req) => cookies(req).om_internal === '1';

const validVid = (v) => /^[a-z0-9]{8,40}$/i.test(String(v || ''));
const str = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : null);

// Attribution the browser kept from the ad click (UTMs, click ids, landing page), cleaned.
function attribution(a) {
  a = a && typeof a === 'object' ? a : {};
  return {
    utm_source: str(a.utm_source, 100) || (a.fb ? 'facebook' : a.tt ? 'tiktok' : null),
    utm_medium: str(a.utm_medium, 100),
    utm_campaign: str(a.utm_campaign, 200),
    utm_content: str(a.utm_content, 200),
    landing: landingOf(str(a.landing, 60))
  };
}

/** Record a paid order as a funnel event. Safe to call repeatedly (one per Stripe session). */
async function recordOrder(session) {
  if (!hasDb()) return;
  const m = session.metadata || {};
  if (m.internal === '1') return; // your own test orders
  await logEvents([{
    vid: validVid(m.vid) ? m.vid : 'cus:' + (session.customer || session.id),
    name: 'purchase', ref: session.id, value: (session.amount_total || 0) / 100, path: '/checkout',
    landing: m.landing, utm_source: m.utm_source, utm_medium: m.utm_medium, utm_campaign: m.utm_campaign, utm_content: m.utm_content,
    device: m.device, country: (session.customer_details && session.customer_details.address && session.customer_details.address.country) || m.country
  }]);
}

module.exports = { CLIENT_EVENTS, LANDINGS, logEvents, deviceFromUA, isBot, cookies, isInternal, validVid, attribution, recordOrder };
