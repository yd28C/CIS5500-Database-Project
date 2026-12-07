// Shared PostgreSQL connection. Credentials come from server/.env (not committed).
require('dotenv').config({ quiet: true });
const { Pool, types } = require('pg');
const { readFileSync } = require('node:fs');
const path = require('node:path');

function loadSql(filename) {
  return readFileSync(path.join(__dirname, '../sql', filename), 'utf8');
}

// Postgres sends COUNT(*) and NUMERIC as strings; convert them to JS numbers.
types.setTypeParser(20, Number);   // bigint (COUNT)
types.setTypeParser(1700, Number); // numeric (ROUND, AVG)

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'postgres',
  ssl: process.env.DB_SSL === 'false' ? false : {
    rejectUnauthorized: Boolean(process.env.DB_SSL_CA_FILE),
    ...(process.env.DB_SSL_CA_FILE && { ca: readFileSync(process.env.DB_SSL_CA_FILE, 'utf8') }),
  },
});

// Query result cache. The data is loaded once and never changes while the app runs,
// so results for the same SQL + parameters can be reused without invalidation.
// The Map keeps insertion order, so deleting the oldest key gives a simple LRU.
const CACHE_LIMIT = Number(process.env.QUERY_CACHE_SIZE ?? 500);
const cache = new Map();

// Run a query with $1, $2, ... placeholders and return the rows.
async function query(text, params = []) {
  const key = `${text}\u0000${JSON.stringify(params)}`;
  if (CACHE_LIMIT > 0 && cache.has(key)) {
    const rows = cache.get(key);
    cache.delete(key); // move to most-recently-used position
    cache.set(key, rows);
    return rows;
  }
  const result = await pool.query(text, params);
  if (CACHE_LIMIT > 0) {
    cache.set(key, result.rows);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  }
  return result.rows;
}

module.exports = { loadSql, query };
