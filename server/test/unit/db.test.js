const assert = require('node:assert/strict');
const { after, mock, test } = require('node:test');
const { Pool, types } = require('pg');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

mock.method(require('dotenv'), 'config', () => ({}));
after(() => mock.restoreAll());

// Each test starts with its own module-scoped cache. The only PostgreSQL
// operation (Pool.query) is replaced before the adapter is loaded.
function setup(t, cacheLimit = 2) {
  process.env.DB_SSL = 'false';
  process.env.QUERY_CACHE_SIZE = String(cacheLimit);
  const poolQuery = t.mock.method(Pool.prototype, 'query', async (sql, params) => ({
    rows: [{ sql, params }],
  }));
  delete require.cache[require.resolve('../../src/db')];
  const { query } = require('../../src/db');
  return { query, poolQuery };
}

test('query binds parameters, unwraps rows and distinguishes different SQL or parameters', async (t) => {
  const { query, poolQuery } = setup(t, 5);
  const sql = 'SELECT $1 AS code';
  assert.deepEqual(await query(sql, ['PHL']), [{ sql, params: ['PHL'] }]);
  await query(sql, ['PHL']);
  await query(sql, ['LAX']);
  await query('SELECT $1 AS origin', ['PHL']);
  assert.deepEqual(poolQuery.mock.calls.map(call => call.arguments), [
    [sql, ['PHL']], [sql, ['LAX']], ['SELECT $1 AS origin', ['PHL']],
  ]);
});

test('a cache hit refreshes recency and the least recently used entry is evicted', async (t) => {
  const { query, poolQuery } = setup(t, 2);
  for (const code of ['PHL', 'LAX', 'PHL', 'ATL', 'PHL', 'LAX']) {
    await query('SELECT $1', [code]);
  }
  assert.deepEqual(poolQuery.mock.calls.map(call => call.arguments[1][0]), ['PHL', 'LAX', 'ATL', 'LAX']);
});

test('a zero cache size runs every query and omitted parameters default to an empty array', async (t) => {
  const { query, poolQuery } = setup(t, 0);
  await query('SELECT 1');
  await query('SELECT 1');
  assert.deepEqual(poolQuery.mock.calls.map(call => call.arguments), [['SELECT 1', []], ['SELECT 1', []]]);
});

test('a failed query can be retried and an empty result is cached', async (t) => {
  const { query, poolQuery } = setup(t);
  const failure = new Error('database unavailable');
  poolQuery.mock.mockImplementationOnce(async () => { throw failure; });
  await assert.rejects(query('SELECT 1'), failure);
  poolQuery.mock.mockImplementation(async () => ({ rows: [] }));
  assert.deepEqual(await query('SELECT 1'), []);
  assert.deepEqual(await query('SELECT 1'), []);
  assert.equal(poolQuery.mock.callCount(), 2);
});

test('the adapter decodes PostgreSQL counts and numeric percentages as numbers', (t) => {
  setup(t);
  assert.equal(types.getTypeParser(20)('22066801'), 22066801);
  assert.equal(types.getTypeParser(1700)('23.85'), 23.85);
});

test('pool configuration reads a supplied CA and uses the configured database port', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'flight-api-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const caFile = path.join(dir, 'test-ca.pem');
  writeFileSync(caFile, 'test CA contents');
  process.env.DB_SSL = 'true';
  process.env.DB_SSL_CA_FILE = caFile;
  process.env.DB_PORT = '6543';
  const fakePool = t.mock.method(require('pg'), 'Pool', function FakePool() {});
  delete require.cache[require.resolve('../../src/db')];
  require('../../src/db');
  const [config] = fakePool.mock.calls[0].arguments;
  assert.equal(config.port, '6543');
  assert.deepEqual(config.ssl, { rejectUnauthorized: true, ca: 'test CA contents' });
});
