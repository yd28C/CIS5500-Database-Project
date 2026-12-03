const express = require('express');
const { query } = require('./db');

const router = express.Router();

// ---------- Dropdown options ----------

// GET /airlines: all airlines (for dropdowns)
router.get('/airlines', async (req, res, next) => {
  try {
    const rows = await query(
    ` SELECT a.airline_code, a.airline_name
      FROM airline AS a
      WHERE EXISTS (
        SELECT 1
        FROM segment AS s
        WHERE s.airline_code = a.airline_code)
      OR EXISTS (
        SELECT 1
        FROM flight_operation AS fo
        WHERE fo.airline_code = a.airline_code
          AND fo.flight_date >= DATE '2025-01-01'
          AND fo.flight_date < DATE '2026-01-01')
      ORDER BY a.airline_name`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /airports: all airports (for dropdowns)
router.get('/airports', async (req, res, next) => {
  try {
    const rows = await query(
      'SELECT airport_code, city, state FROM airport ORDER BY airport_code'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.use(require('./flight-routes'));
router.use(require('./airline-routes'));
router.use(require('./airport-routes'));

router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('API query failed', err.code ?? err.name);
  res.status(500).json({ error: 'Database error' });
});

module.exports = router;
