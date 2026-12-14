// Queries behind the /admin dashboard (visitor funnel from the events table).
const { query } = require('./db.js');

const DIMENSIONS = {
  landing: { col: 'landing', label: 'Landing page', none: '(unknown)' },
  campaign: { col: 'utm_campaign', label: 'Campaign (utm_campaign)', none: '(none)' },
  ad: { col: 'utm_content', label: 'Ad (utm_content)', none: '(none)' },
  source: { col: 'utm_source', label: 'Traffic source (utm_source)', none: '(direct)' },
  device: { col: 'device', label: 'Device', none: '(unknown)' },
  country: { col: 'country', label: 'Country', none: '(unknown)' }
};

// A visitor counts as "visited" if they landed OR did anything on a landing page
// (their landing may fall just before a wipe or the start of the date range).
const VISITED = `(name = 'landed' or name = 'moons' or name like 'sec\\_%' or name like 'scroll\\_%' or name like 'qz\\_%')`;
const SALES = `((name = 'landed' and coalesce(path, '') <> '/quiz') or name like 'sec\\_%' or name like 'scroll\\_%')`;
const QUIZ = `((name = 'landed' and path = '/quiz') or name like 'qz\\_%')`;
const REVENUE = `coalesce(sum(value) filter (where name = 'purchase'), 0)::text`;

function where(f) {
  const params = [f.days];
  const parts = ['ts >= now() - make_interval(days => $1::int)'];
  const add = (sql, v) => { params.push(v); parts.push(sql.replace('?', '$' + params.length)); };
  if (f.campaign) add(`coalesce(utm_campaign, '(none)') = ?`, f.campaign);
  if (f.source) add(`coalesce(utm_source, '(direct)') = ?`, f.source);
  if (f.landing) add(`coalesce(landing, '(unknown)') = ?`, f.landing);
  if (f.device) add('device = ?', f.device);
  return { sql: parts.join(' and '), params };
}

/** When the stats were last wiped (from the admin reset button), or null. */
async function lastReset() {
  const rows = await query(`select max(ts) as t from events where name = 'admin_reset'`);
  return rows[0] && rows[0].t ? new Date(rows[0].t) : null;
}

/** Unique visitors (and revenue) per event name, plus sales-page and quiz totals. */
async function stageCounts(f) {
  const w = where(f);
  const [rows, extra] = await Promise.all([
    query(`select name, count(distinct vid)::int as n, coalesce(sum(value), 0)::text as v from events where ${w.sql} group by name`, w.params),
    query(`select count(distinct vid) filter (where ${VISITED})::int as landed,
       count(distinct vid) filter (where ${SALES})::int as sales_landed,
       count(distinct vid) filter (where ${QUIZ})::int as quiz_landed,
       count(distinct vid) filter (where name = 'moons' and coalesce(path, '') <> '/quiz')::int as sales_moons,
       count(distinct vid) filter (where name = 'continue' and coalesce(path, '') <> '/quiz')::int as sales_continue,
       count(distinct vid) filter (where name = 'save_design' and coalesce(path, '') <> '/quiz')::int as sales_save,
       count(distinct vid) filter (where name = 'continue' and path = '/quiz')::int as quiz_continue,
       count(distinct vid) filter (where name = 'save_design' and path = '/quiz')::int as quiz_save
     from events where ${w.sql}`, w.params)
  ]);
  const counts = {}, revenue = {};
  rows.forEach((r) => { counts[r.name] = r.n; revenue[r.name] = Number(r.v); });
  const e = extra[0] || {};
  Object.keys(e).forEach((k) => { if (k !== 'landed') counts[k] = e[k]; });
  counts.landed = Math.max(counts.landed || 0, e.landed || 0);
  return { counts, revenue };
}

async function breakdown(dim, f) {
  const d = DIMENSIONS[dim];
  const w = where(f);
  const rows = await query(
    `select coalesce(${d.col}, '${d.none}') as key,
       count(distinct vid) filter (where ${VISITED})::int as landed,
       count(distinct vid) filter (where name = 'moons')::int as moons,
       count(distinct vid) filter (where name = 'continue')::int as cont,
       count(distinct vid) filter (where name = 'customize_view')::int as options,
       count(distinct vid) filter (where name = 'cz_review')::int as review,
       count(distinct vid) filter (where name = 'checkout_click')::int as checkout,
       count(distinct vid) filter (where name = 'purchase')::int as buyers,
       ${REVENUE} as revenue
     from events where ${w.sql}
     group by 1 order by landed desc, buyers desc limit 25`,
    w.params
  );
  return rows.map((r) => Object.assign(r, { revenue: Number(r.revenue) }));
}

async function daily(f) {
  const w = where(f);
  const rows = await query(
    `select to_char(ts at time zone 'America/Toronto', 'YYYY-MM-DD') as day,
       count(distinct vid) filter (where ${VISITED})::int as landed,
       count(distinct vid) filter (where name = 'moons')::int as moons,
       count(distinct vid) filter (where name = 'customize_view')::int as options,
       count(distinct vid) filter (where name = 'checkout_click')::int as checkout,
       count(distinct vid) filter (where name = 'purchase')::int as buyers,
       ${REVENUE} as revenue
     from events where ${w.sql}
     group by 1 order by 1 desc limit 90`,
    w.params
  );
  return rows.map((r) => Object.assign(r, { revenue: Number(r.revenue) }));
}

/** Median minutes from first landing to purchase, for buyers who landed in the window. */
async function timeToPurchase(f) {
  const w = where(f);
  const rows = await query(
    `with v as (
       select vid, min(ts) filter (where name = 'landed') as l, min(ts) filter (where name = 'purchase') as p
       from events where ${w.sql} group by vid
     )
     select percentile_cont(0.5) within group (order by extract(epoch from (p - l)) / 60)::text as median, count(*)::int as buyers
     from v where l is not null and p is not null and p >= l`,
    w.params
  );
  const r = rows[0];
  return { medianMinutes: !r || r.median == null ? null : Number(r.median), buyers: (r && r.buyers) || 0 };
}

/** Values for the filter dropdowns. */
async function filterOptions(days) {
  const rows = await query(
    `select coalesce(utm_campaign, '(none)') as campaign, coalesce(utm_source, '(direct)') as source, coalesce(landing, '(unknown)') as landing, count(distinct vid)::int as n
     from events where ts >= now() - make_interval(days => $1::int) group by 1, 2, 3 order by n desc limit 300`,
    [days]
  );
  const uniq = (xs) => [...new Set(xs)].slice(0, 40);
  return { campaigns: uniq(rows.map((r) => r.campaign)), sources: uniq(rows.map((r) => r.source)), landings: uniq(rows.map((r) => r.landing)) };
}

module.exports = { DIMENSIONS, lastReset, stageCounts, breakdown, daily, timeToPurchase, filterOptions };
