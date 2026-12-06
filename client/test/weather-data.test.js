import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareMonths, observationComplete, flightValue, yearlyInsights,
  annualRate, chartScale, lineSegments,
} from '../src/weather-data.js';

test('absent months remain unknown while reported zero snowfall is preserved', () => {
  const rows = prepareMonths([{ month: 3, snowfall_inches: 0, snowfall_days: 31 }], 2025);
  assert.equal(rows.length, 12);
  assert.equal(rows[0].snowfall_inches, null);
  assert.equal(rows[0].total_departures, null);
  assert.equal(rows[2].snowfall_inches, 0);
  assert.equal(observationComplete(rows[2], 'snowfall_days'), true);
  assert.equal(rows[1].days_in_month, 28);
});

test('wettest-month rankings exclude partial weather totals and preserve ties', () => {
  const rows = prepareMonths([
    { month: 1, days_in_month: 31, precipitation_days: 31, precipitation_inches: 3 },
    { month: 2, days_in_month: 28, precipitation_days: 20, precipitation_inches: 10 },
    { month: 3, days_in_month: 31, precipitation_days: 31, precipitation_inches: 3 },
  ], 2025);
  const result = yearlyInsights(rows).precipitation;
  assert.equal(result.value, 3);
  assert.deepEqual(result.months.map(row => row.month), [1, 3]);
  assert.equal(result.eligibleCount, 2);
});

test('an airport without weather retains its flight statistics and has no wettest month', () => {
  const rows = prepareMonths([{ month: 1, total_departures: 100, departures_with_delay_data: 95,
    delayed_departures: 19, cancelled_departures: 5, out_delay_rate: 20, cancellation_rate: 5,
    precipitation_inches: null, precipitation_days: 0 }], 2025);
  const result = yearlyInsights(rows);
  assert.equal(result.precipitation, null);
  assert.equal(result.delay.value, 20);
  assert.equal(result.cancellation.value, 5);
});

test('rates with no denominator are unavailable rather than zero-percent findings', () => {
  const rows = prepareMonths([{ month: 1, total_departures: 0, departures_with_delay_data: 0,
    out_delay_rate: 0, cancellation_rate: 0 }], 2025);
  assert.equal(flightValue(rows[0], 'delay'), null);
  assert.equal(flightValue(rows[0], 'cancellation'), null);
  assert.equal(yearlyInsights(rows).delay, null);
  assert.equal(yearlyInsights(rows).cancellation, null);
  assert.equal(annualRate(rows, 'delay'), null);
});

test('annual rates weight raw counts and retain distinct delay/cancellation denominators', () => {
  const rows = prepareMonths([
    { month: 1, total_departures: 120, departures_with_delay_data: 100,
      delayed_departures: 10, cancelled_departures: 12, out_delay_rate: 10, cancellation_rate: 10 },
    { month: 2, total_departures: 1000, departures_with_delay_data: 900,
      delayed_departures: 270, cancelled_departures: 20, out_delay_rate: 30, cancellation_rate: 2 },
  ], 2025);
  assert.equal(annualRate(rows, 'delay'), 28);
  assert.equal(annualRate(rows, 'cancellation'), 100 * 32 / 1120);
});

test('missing months break temperature lines instead of connecting across gaps', () => {
  const rows = prepareMonths([
    { month: 1, monthly_min_temp_f: -5 },
    { month: 3, monthly_min_temp_f: 0 },
    { month: 4, monthly_min_temp_f: 10 },
  ], 2025);
  const segments = lineSegments(rows, row => row.monthly_min_temp_f, month => month, value => value);
  assert.deepEqual(segments, [[[1, -5]], [[3, 0], [4, 10]]]);
});

test('chart domains include negative temperatures and remain finite for empty or zero series', () => {
  for (const values of [[-20, 115], [0, 0], [null, null], [0.15, 0.7]]) {
    const scale = chartScale(values, { zero: false });
    assert.ok(Number.isFinite(scale.min) && Number.isFinite(scale.max));
    assert.ok(scale.max > scale.min);
    for (const value of values.filter(value => value !== null)) {
      assert.ok(value >= scale.min && value <= scale.max);
    }
    assert.ok(scale.ticks.every(Number.isFinite));
  }
});
