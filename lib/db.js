// Postgres for the visitor events log (the /admin dashboard). Works with Vercel's Neon
// integration (DATABASE_URL / POSTGRES_URL, or a prefixed *_DATABASE_URL) or any Postgres URL.
// If no database is connected, logging quietly does nothing and /admin shows Stripe numbers only.
let pool = null;
let ready = null;

function dbUrl() {
  const env = process.env;
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.POSTGRES_URL) return env.POSTGRES_URL;
  const keys = Object.keys(env);
  const pick = keys.find((k) => /_DATABASE_URL$/.test(k)) || keys.find((k) => /_POSTGRES_URL$/.test(k));
  return (pick && env[pick]) || '';
}
const hasDb = () => Boolean(dbUrl());

function getPool() {
  if (!pool) {
    const { Pool } = require('pg');
    const url = dbUrl();
    const local = /localhost|127\.0\.0\.1|\/tmp|host=\//.test(url);
    // Neon's URL already says sslmode=require; otherwise turn SSL on for any remote database.
    const ssl = local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: true };
    pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000, ssl });
  }
  return pool;
}

const SCHEMA = `
create table if not exists events (
  id bigserial primary key,
  ts timestamptz not null default now(),
  vid text not null,
  name text not null,
  ref text,
  value numeric,
  path text,
  landing text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  device text,
  country text
);
create unique index if not exists events_name_ref_uniq on events (name, ref) where ref is not null;
create index if not exists events_ts_idx on events (ts);
create index if not exists events_name_ts_idx on events (name, ts);
`;

function ensureSchema() {
  if (!ready) {
    ready = getPool().query(SCHEMA).then(() => undefined).catch((e) => { ready = null; throw e; });
  }
  return ready;
}

async function query(text, params) {
  await ensureSchema();
  const res = await getPool().query(text, params || []);
  return res.rows;
}

module.exports = { dbUrl, hasDb, query };
