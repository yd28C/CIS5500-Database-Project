const express = require('express');
const airportTimeZones = require('./airport-time-zones.json');
const { loadSql, query } = require('./db');
const { OPERATIONS_YEAR, hasOnlyParams } = require('./request-params');

const router = express.Router();
const searchSql = loadSql('q1-search-flights.sql');
const routeReliabilitySql = loadSql('q2-route-reliability.sql');
const trendsSql = loadSql('q3-booking-trends.sql');
const routeTrendsSql = loadSql('q3-route-booking-trends.sql');

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

router.get('/flights/airports', async (req, res, next) => {
  try {
    res.json(await query(`
      WITH airport_service AS (
        SELECT a.airport_code, a.city, a.state,
          EXISTS (
            SELECT 1 FROM flight_operation fo
            WHERE fo.origin_code = a.airport_code
              AND fo.flight_date >= $1::date AND fo.flight_date < $2::date
          ) AS has_departures,
          EXISTS (
            SELECT 1 FROM flight_operation fo
            WHERE fo.destination_code = a.airport_code
              AND fo.flight_date >= $1::date AND fo.flight_date < $2::date
          ) AS has_arrivals
        FROM airport a
      )
      SELECT airport_code, city, state, has_departures, has_arrivals
      FROM airport_service
      WHERE has_departures OR has_arrivals
      ORDER BY airport_code
    `, [`${OPERATIONS_YEAR}-01-01`, `${OPERATIONS_YEAR + 1}-01-01`]));
  } catch (err) {
    next(err);
  }
});

// 2025 flight operations with matched 2022 fare references.
router.get('/flights/search', async (req, res, next) => {
  const allowed = ['origin', 'destination', 'date', 'departureStart', 'departureEnd', 'ticketType'];
  if (!hasOnlyParams(req.query, allowed) ||
      Object.values(req.query).some(value => typeof value !== 'string' || value.trim() === '')) {
    return res.status(400).json({ error: 'Invalid or repeated query parameter' });
  }
  const { origin, destination, date } = req.query;
  if (!origin || !destination || !/^[a-z]{3}$/i.test(origin) || !/^[a-z]{3}$/i.test(destination)) {
    return res.status(400).json({ error: 'origin and destination must be three-letter airport codes' });
  }
  const parsedDate = parseDate(date);
  if (!parsedDate) {
    return res.status(400).json({ error: 'date must be a valid date in YYYY-MM-DD format' });
  }
  if (parsedDate.getUTCFullYear() !== OPERATIONS_YEAR) {
    return res.status(400).json({ error: 'Flight operations are available for 2025' });
  }
  const { departureStart, departureEnd, ticketType = 'any' } = req.query;
  const validTime = value => value === undefined || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(departureStart) || !validTime(departureEnd) ||
      (departureStart && departureEnd && departureStart >= departureEnd)) {
    return res.status(400).json({ error: 'Departure times must use local HH:MM, with start before end' });
  }
  if (!['any', 'basic', 'refundable'].includes(ticketType)) {
    return res.status(400).json({ error: 'ticketType must be any, basic, or refundable' });
  }
  try {
    const rows = await query(searchSql, [origin.toUpperCase(), destination.toUpperCase(), date,
      departureStart ? Number(departureStart.replace(':', '')) : null,
      departureEnd ? Number(departureEnd.replace(':', '')) : null, ticketType,
      airportTimeZones[origin.toUpperCase()] ?? null]);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/routes/reliability', async (req, res, next) => {
  const { origin, destination } = req.query;
  const validAirport = code => typeof code === 'string' && /^[a-z]{3}$/i.test(code);
  if (!hasOnlyParams(req.query, ['origin', 'destination']) || !validAirport(origin) || !validAirport(destination)) {
    return res.status(400).json({ error: 'Provide origin and destination as three-letter airport codes' });
  }
  try {
    res.json(await query(routeReliabilitySql, [origin.toUpperCase(), destination.toUpperCase()]));
  } catch (err) {
    next(err);
  }
});

// Average fares by days between the search date and departure.
router.get('/flights/booking-trends', async (req, res, next) => {
  try {
    if (Object.keys(req.query).length === 0) return res.json(await query(trendsSql));
    const { origin, destination, date } = req.query;
    const validAirport = code => typeof code === 'string' && /^[a-z]{3}$/i.test(code);
    if (!hasOnlyParams(req.query, ['origin', 'destination', 'date'])
        || !validAirport(origin) || !validAirport(destination)
        || parseDate(date)?.getUTCFullYear() !== OPERATIONS_YEAR) {
      return res.status(400).json({ error: 'Provide origin, destination, and a valid 2025 date' });
    }
    res.json(await query(routeTrendsSql, [origin.toUpperCase(), destination.toUpperCase(), date]));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
