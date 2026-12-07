// Runs a .sql file statement by statement (no psql needed) and prints how long each took.
// Usage (from server/):  node scripts/run-sql.js ../optimization/indexes.sql
// Statements are split on ";" at line ends, so keep one statement per ";".
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const { Client } = require('pg');

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/run-sql.js <file.sql>');
  process.exit(1);
}
const statements = fs.readFileSync(file, 'utf8')
  .split(/;\s*$/m)
  .map(s => s.split('\n').filter(line => !line.trim().startsWith('--')).join('\n').trim())
  .filter(Boolean);

(async () => {
  const client = new Client({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'postgres',
    ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  await client.query("SET statement_timeout = '30min'");
  for (const sql of statements) {
    const start = Date.now();
    await client.query(sql);
    console.log(`${((Date.now() - start) / 1000).toFixed(1).padStart(7)} s  ${sql.split('\n')[0]}`);
  }
  await client.end();
})().catch(err => { console.error(err.message); process.exit(1); });
