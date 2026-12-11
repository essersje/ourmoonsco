// TikTok Events API (server-side events), used for purchases from the Stripe webhook.
//
// Vercel environment variables:
//   TIKTOK_ACCESS_TOKEN      Events API access token from TikTok Events Manager (required to send)
//   TIKTOK_PIXEL_ID          optional, defaults to the pixel ID in assets/js/config.js
//   TIKTOK_TEST_EVENT_CODE   optional, e.g. TEST12345, to see events in Events Manager's "Test events" tab
//
// Events are only sent for visitors who accepted marketing cookies (recorded at checkout).
const crypto = require('crypto');

const ENDPOINT = 'https://business-api.tiktok.com/open_api/v1.3/event/track/';
const DEFAULT_PIXEL = 'DCDTBT3C77UAC0I9E41G';

const clean = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
const token = () => clean(process.env.TIKTOK_ACCESS_TOKEN);
const pixel = () => clean(process.env.TIKTOK_PIXEL_ID) || DEFAULT_PIXEL;
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');

function hashEmail(e) { e = String(e || '').trim().toLowerCase(); return e ? sha(e) : undefined; }
// TikTok wants E.164 (+15551234567) before hashing. US numbers without a country code get +1.
function hashPhone(p) {
  let d = String(p || '').replace(/[^\d+]/g, '');
  if (!d) return undefined;
  if (d[0] !== '+') d = (d.length === 10 ? '+1' : '+') + d;
  return sha(d);
}

const enabled = () => !!token();

// event: TikTok event name. Returns TikTok's reply, or { skipped } when not set up.
async function send({ event, eventId, time, user = {}, properties = {}, url, live }) {
  if (!enabled()) return { skipped: 'TIKTOK_ACCESS_TOKEN not set' };
  const u = {
    email: hashEmail(user.email),
    phone: hashPhone(user.phone),
    external_id: user.externalId ? sha(String(user.externalId).trim().toLowerCase()) : undefined,
    ttp: user.ttp || undefined,
    ttclid: user.ttclid || undefined,
    ip: user.ip || undefined,
    user_agent: user.ua || undefined
  };
  Object.keys(u).forEach((k) => u[k] === undefined && delete u[k]);
  const body = {
    event_source: 'web',
    event_source_id: pixel(),
    data: [{
      event,
      event_time: time || Math.floor(Date.now() / 1000),
      event_id: eventId,
      user: u,
      properties,
      page: url ? { url } : undefined
    }]
  };
  const test = clean(process.env.TIKTOK_TEST_EVENT_CODE);
  if (test && !live) body.test_event_code = test;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Access-Token': token(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (j.code && j.code !== 0)) throw new Error('TikTok Events API: ' + (j.message || r.status));
    return j;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { send, enabled };
