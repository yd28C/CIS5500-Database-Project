// Checks that the optimized Q3/Q4/Q6 SQL returns exactly the same rows as the
// original SQL (kept in optimization/original-sql/), and times the server's
// query cache (a repeated request served from memory).
// Usage (from server/):  node scripts/verify-optimized.js
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { query } = require('../src/db');

const read = (dir, file) => fs.readFileSync(path.join(__dirname, dir, file), 'utf8');
const checks = [
  ['q3-booking-trends.sql', []],
  ['q4-airline-summary.sql', ['AA']],
  ['q4-airline-summary.sql', ['B6']],
  ['q6-airline-reliability.sql', ['AA']],
];

(async () => {
  for (const [file, params] of checks) {
    // Fresh copies of the text so the in-memory cache never serves these.
    const original = await query(`${read('../../optimization/original-sql', file)}\n-- original`, params);
    const optimized = await query(`${read('../sql', file)}\n-- optimized`, params);
    assert.deepStrictEqual(optimized, original, `${file} ${params} differs`);
    console.log(`same result: ${file} ${JSON.stringify(params)} (${optimized.length} rows)`);
  }

  const sql = read('../sql', 'q6-airline-reliability.sql');
  for (const label of ['first request (database)', 'repeat request (cache)']) {
    const start = process.hrtime.bigint();
    await query(sql, ['DL']);
    console.log(`${label}: ${(Number(process.hrtime.bigint() - start) / 1e6).toFixed(2)} ms`);
  }
  process.exit(0);
})().catch(err => { console.error(err.message); process.exit(1); });
