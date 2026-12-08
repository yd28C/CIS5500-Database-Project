// Times every API query against the database with fixed sample inputs.
// Usage (from server/):  node scripts/benchmark.js <label> [--runs 3] [--only q4,q6] [--explain]
// Writes results to optimization/results/<label>.json (and EXPLAIN plans with --explain).
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const args = process.argv.slice(2);
const label = args.find(a => !a.startsWith('--')) || 'run';
const flag = name => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const runs = Number(option('runs', 3));
const only = option('only', null)?.split(',');

// Sample inputs match the examples in the API spec.
const CASES = [
  { id: 'q1', file: 'q1-search-flights.sql', input: 'PHL→LAX, 2025-05-15, any ticket', params: ['PHL', 'LAX', '2025-05-15', null, null, 'any', 'America/New_York'] },
  { id: 'q2', file: 'q2-route-reliability.sql', input: 'PHL→LAX', params: ['PHL', 'LAX'] },
  { id: 'q3', file: 'q3-booking-trends.sql', input: '(no input; all 2022 nonstop quotes)', params: [] },
  { id: 'q4', file: 'q4-airline-summary.sql', input: 'airline AA', params: ['AA'] },
  { id: 'q5', file: 'q5-airline-top-routes.sql', input: 'airline AA, limit 5', params: ['AA', 5] },
  { id: 'q6', file: 'q6-airline-reliability.sql', input: 'airline AA', params: ['AA'] },
  { id: 'q7', file: 'q7-airport-overview.sql', input: 'airport PHL, 2025', params: ['PHL', 2025] },
  { id: 'q8', file: 'q8-airport-top-routes.sql', input: 'airport PHL, limit 5, 2025', params: ['PHL', 5, 2025] },
  { id: 'q9', file: 'q9-airport-efficiency.sql', input: 'airport PHL, 2025', params: ['PHL', 2025] },
  { id: 'q10', file: 'q10-airport-weather.sql', input: 'airport PHL, 2025', params: ['PHL', 2025] },
];

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'postgres',
  ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
  max: 1,
  // Optional experiment: --work-mem 64MB (the app itself uses the RDS default, 4MB).
  ...(option('work-mem') && { options: `-c work_mem=${option('work-mem')}` }),
});

const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

(async () => {
  const outDir = path.join(__dirname, '../../optimization/results');
  fs.mkdirSync(outDir, { recursive: true });
  const client = await pool.connect();
  await client.query("SET statement_timeout = '10min'");
  const results = [];
  for (const c of CASES.filter(c => !only || only.includes(c.id))) {
    const sql = fs.readFileSync(path.join(__dirname, '../sql', c.file), 'utf8');
    if (flag('explain')) {
      const plan = await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, c.params);
      fs.writeFileSync(path.join(outDir, `${label}-${c.id}-plan.txt`),
        plan.rows.map(r => r['QUERY PLAN']).join('\n'));
    }
    const times = [];
    let rowCount = 0;
    for (let i = 0; i < runs; i++) {
      const start = process.hrtime.bigint();
      const res = await client.query(sql, c.params);
      times.push(Number(process.hrtime.bigint() - start) / 1e6);
      rowCount = res.rowCount;
    }
    const r = { id: c.id, input: c.input, rows: rowCount, first_ms: Math.round(times[0]),
      median_ms: Math.round(median(times)), all_ms: times.map(Math.round) };
    results.push(r);
    console.log(`${c.id.padEnd(4)} first ${String(r.first_ms).padStart(7)} ms  median ${String(r.median_ms).padStart(7)} ms  rows ${rowCount}`);
  }
  fs.writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(results, null, 2));
  client.release();
  await pool.end();
})().catch(err => { console.error(err.message); process.exit(1); });
