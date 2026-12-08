const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { after, beforeEach, mock, test } = require('node:test');
const express = require('express');
const { createMocks } = require('node-mocks-http');

// Use the real route registrations and SQL files, with an in-memory query stub.
process.env.DB_SSL = 'false';
mock.method(require('dotenv'), 'config', () => ({}));
const db = require('../../src/db');
const query = mock.method(db, 'query', async () => []);
const router = require('../../src/routes');
after(() => mock.restoreAll());
beforeEach(() => {
  query.mock.resetCalls();
  query.mock.mockImplementation(async () => []);
});

function get(url, handler = router) {
  const { req, res } = createMocks({ method: 'GET', url }, { eventEmitter: EventEmitter });
  return new Promise((resolve, reject) => {
    res.once('end', () => resolve({ status: res.statusCode, body: res._getJSONData() }));
    handler(req, res, error => reject(error || new Error('Unhandled route: ' + url)));
  });
}

const search = '/flights/search?origin=phl&destination=lax&date=2025-05-15';
const defaults = ['PHL', 'LAX', '2025-05-15', null, null, 'any', 'America/New_York'];
const flights = [{ flight_number: 824, median_fare: 443.6 }];
const routes = [{ origin_code: 'PHL', destination_code: 'ATL', number_of_flights: 5640 }];
const months = [{ month: 1, precipitation_inches: null }, { month: 2, precipitation_inches: 0 }];

// Confirm the query selected, the positional bindings, and the public JSON shape.
const endpoints = [
  { url: search, file: 'q1-search-flights.sql', params: defaults, rows: flights },
  { url: search + '&departureStart=00:00&departureEnd=09:30&ticketType=basic',
    file: 'q1-search-flights.sql', params: ['PHL', 'LAX', '2025-05-15', 0, 930, 'basic', 'America/New_York'], rows: [] },
  { url: '/routes/reliability?origin=phl&destination=lax', file: 'q2-route-reliability.sql',
    params: ['PHL', 'LAX'], rows: [{ airline_name: 'American Airlines', in_delay_rate: 16 }] },
  { url: '/flights/booking-trends', file: 'q3-booking-trends.sql', rows: [{ booking_window: '1-3 days' }] },
  { url: '/flights/booking-trends?origin=phl&destination=lax&date=2025-05-22',
    file: 'q3-route-booking-trends.sql', params: ['PHL', 'LAX', '2025-05-22'],
    rows: [{ booking_window: '30-60 days' }] },
  { url: '/airlines/3m/summary', file: 'q4-airline-summary.sql', params: ['3M'],
    rows: [{ airline_code: '3M', avg_ticket_price: null }], single: true },
  { url: '/airlines/aa/top-routes', file: 'q5-airline-top-routes.sql', params: ['AA', 5], rows: routes },
  { url: '/airlines/aa/top-routes?limit=1', file: 'q5-airline-top-routes.sql', params: ['AA', 1], rows: routes },
  { url: '/airlines/b6/reliability', file: 'q6-airline-reliability.sql', params: ['B6'],
    rows: [{ airline_code: 'B6', on_time_rate: 75.2 }], single: true },
  { url: '/airports/phl/overview', file: 'q7-airport-overview.sql', params: ['PHL', 2025],
    rows: [{ airport_code: 'PHL', destinations: 88 }], single: true },
  { url: '/airports/phl/top-routes?limit=17576&year=2025', file: 'q8-airport-top-routes.sql',
    params: ['PHL', 17576, 2025], rows: routes },
  { url: '/airports/phl/efficiency?year=2025', file: 'q9-airport-efficiency.sql', params: ['PHL', 2025],
    rows: [{ airport_code: 'PHL', cancellation_rate: 2.09 }], single: true },
  { url: '/airports/phl/weather-reliability', file: 'q10-airport-weather.sql', params: ['PHL', 2025], rows: months },
];
for (const { url, file, params, rows, single } of endpoints) {
  test('GET ' + url, async () => {
    query.mock.mockImplementation(async () => rows);
    assert.deepEqual(await get(url), { status: 200, body: single ? rows[0] : rows });
    assert.equal(query.mock.callCount(), 1);
    const args = query.mock.calls[0].arguments;
    assert.deepEqual(args, params ? [db.loadSql(file), params] : [db.loadSql(file)]);
  });
}

const badRequests = [
  [search + '&sort=price', 'Invalid or repeated'],
  [search + '&origin=PHL', 'Invalid or repeated'],
  [search + '&ticketType=', 'Invalid or repeated'],
  ['/flights/search?origin=PHL&date=2025-05-15', 'three-letter'],
  [search.replace('phl', 'PH'), 'three-letter'],
  [search.replace('lax', 'LAX1'), 'three-letter'],
  [search.replace('2025-05-15', 'May15'), 'valid date'],
  [search.replace('2025-05-15', '2025-02-30'), 'valid date'],
  [search.replace('2025-05-15', '2025-13-15'), 'valid date'],
  [search.replace('2025-05-15', '0000-01-01'), 'valid date'],
  [search.replace('2025', '2024'), 'available for 2025'],
  [search + '&departureStart=24:00', 'HH:MM'],
  [search + '&departureEnd=10:60', 'HH:MM'],
  [search + '&departureStart=10:00&departureEnd=09:00', 'HH:MM'],
  [search + '&ticketType=business', 'ticketType'],
  ['/routes/reliability?origin=PHL&destination=12', 'three-letter'],
  ['/routes/reliability?origin=PHL&destination=LAX&year=2025', 'three-letter'],
  ['/flights/booking-trends?origin=PHL', 'Provide origin, destination'],
  ['/airlines/A!/summary', 'airlineCode'],
  ['/airlines/A!/reliability', 'airlineCode'],
  ['/airlines/A!/top-routes', 'airlineCode'],
  ['/airlines/AA/summary?year=2025', 'No query parameters'],
  ['/airlines/AA/top-routes?year=2025', 'Only limit'],
  ['/airlines/AA/top-routes?limit=0', 'positive integer'],
  ['/airports/P1L/overview', 'airportCode'],
  ['/airports/PHL/efficiency?year=2024', '2025'],
  ['/airports/PHL/weather-reliability?month=1', 'Only the year'],
  ['/airports/PHL/top-routes?month=1', 'Only year and limit'],
  ['/airports/PHL/top-routes?limit=1&limit=2', 'positive integer'],
];
for (const [url, expectedMessage] of badRequests) {
  test('rejects ' + url + ' before querying the database', async () => {
    const { status, body } = await get(url);
    assert.equal(status, 400);
    assert.match(body.error, new RegExp(expectedMessage));
    assert.equal(query.mock.callCount(), 0);
  });
}

for (const url of ['/airlines/ZZ/summary', '/airlines/ZZ/reliability',
  '/airports/ZZZ/overview', '/airports/ZZZ/efficiency', '/airports/ZZZ/weather-reliability']) {
  test('missing detail at ' + url + ' returns 404', async () => {
    const response = await get(url);
    assert.equal(response.status, 404);
    assert.match(response.body.error, /not found/);
  });
}
for (const url of ['/airlines/ZZ/top-routes', '/airports/ZZZ/top-routes']) {
  test('empty ranking at ' + url + ' returns an empty list', async () => {
    assert.deepEqual(await get(url), { status: 200, body: [] });
  });
}

for (const url of ['/airports', '/airlines', search, '/routes/reliability?origin=PHL&destination=LAX',
  '/flights/booking-trends', '/airlines/AA/summary', '/airlines/AA/top-routes',
  '/airports/PHL/overview', '/airports/PHL/top-routes']) {
  test('database failure at ' + url + ' returns a generic 500', async (t) => {
    const error = new Error('internal query details');
    error.code = 'ETIMEDOUT';
    query.mock.mockImplementation(async () => { throw error; });
    const log = t.mock.method(console, 'error', () => {});
    assert.deepEqual(await get(url), { status: 500, body: { error: 'Database error' } });
    assert.deepEqual(log.mock.calls[0].arguments, ['API query failed', 'ETIMEDOUT']);
  });
}

test('server mounts the dropdown routes at both the public and development URLs', async (t) => {
  let app;
  const listen = t.mock.method(express.application, 'listen', function (port, ready) {
    app = this;
    ready();
  });
  t.mock.method(console, 'log', () => {});
  // Exercise the local default and the port supplied by a deployment platform.
  delete process.env.PORT;
  require('../../src/server');
  assert.equal(listen.mock.calls[0].arguments[0], 8080);
  process.env.PORT = '4321';
  delete require.cache[require.resolve('../../src/server')];
  require('../../src/server');
  assert.equal(listen.mock.calls[1].arguments[0], '4321');
  for (const prefix of ['', '/api']) {
    for (const [endpoint, row] of [['airports', { airport_code: 'PHL' }], ['airlines', { airline_code: 'B6' }]]) {
      query.mock.mockImplementation(async () => [row]);
      assert.deepEqual(await get(prefix + '/' + endpoint, app), { status: 200, body: [row] });
      assert.match(query.mock.calls.at(-1).arguments[0], endpoint === 'airports' ? /FROM airport\b/ : /FROM airline\b/);
    }
  }
});

test('errors without a database code are logged by name', async (t) => {
  query.mock.mockImplementation(async () => { throw new TypeError('internal detail'); });
  const log = t.mock.method(console, 'error', () => {});
  assert.deepEqual(await get('/airports'), { status: 500, body: { error: 'Database error' } });
  assert.deepEqual(log.mock.calls[0].arguments, ['API query failed', 'TypeError']);
});

test('an error after headers were sent is forwarded without sending a second response', async () => {
  const error = new Error('response already started');
  query.mock.mockImplementation(async () => { throw error; });
  const { req, res } = createMocks({ method: 'GET', url: '/airports' });
  res.write('partial response');
  assert.equal(res.headersSent, true);
  const forwarded = await new Promise(resolve => router(req, res, resolve));
  assert.equal(forwarded, error);
  assert.equal(res.statusCode, 200);
  assert.equal(res._getData(), 'partial response');
});
