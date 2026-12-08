const assert = require('node:assert/strict');
const { test } = require('node:test');
const { hasOnlyParams, parseLimit } = require('../../src/request-params');

test('only supported query keys are accepted, including when optional keys are omitted', () => {
  assert.equal(hasOnlyParams({}, ['year', 'limit']), true);
  assert.equal(hasOnlyParams({ year: '2025' }, ['year', 'limit']), true);
  assert.equal(hasOnlyParams({ year: '2025', month: '1' }, ['year', 'limit']), false);
});

test('an omitted limit defaults to five; a supplied positive safe integer is preserved', () => {
  assert.equal(parseLimit(undefined), 5);
  for (const value of ['1', '015', '17576', String(Number.MAX_SAFE_INTEGER)]) {
    assert.equal(parseLimit(value), Number(value));
  }
});

test('invalid, repeated and out-of-range limits are rejected', () => {
  for (const value of ['', '0', '-1', '0.5', '1e5', 'abc', ['1', '2'], null, '9007199254740992']) {
    assert.equal(parseLimit(value), null, JSON.stringify(value));
  }
});
