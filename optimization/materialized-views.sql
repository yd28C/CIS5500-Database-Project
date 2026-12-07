-- Q3 (booking trends) has no user input: every request aggregates the same
-- ~2M nonstop fare quotes into five rows. We precompute those five rows once.
-- This is caching inside the database. The fare data is static, so the view
-- never goes stale. After reloading data, run:
--   REFRESH MATERIALIZED VIEW mv_booking_trends;
--   REFRESH MATERIALIZED VIEW q4_airline_summary;
DROP MATERIALIZED VIEW IF EXISTS mv_booking_trends;
CREATE MATERIALIZED VIEW mv_booking_trends AS
WITH booking_prices AS (
    SELECT i.flight_date - f.search_date AS days_before,
           f.total_fare
    FROM fare_quote f
    JOIN itinerary i ON f.leg_id = i.leg_id
    WHERE f.search_date >= DATE '2022-01-01'
      AND f.search_date < DATE '2023-01-01'
      AND i.is_nonstop = TRUE
      AND i.flight_date >= f.search_date
)
SELECT CASE
           WHEN days_before BETWEEN 1 AND 3 THEN '1-3 days'
           WHEN days_before BETWEEN 4 AND 7 THEN '4-7 days'
           WHEN days_before BETWEEN 8 AND 14 THEN '8-14 days'
           WHEN days_before BETWEEN 15 AND 30 THEN '15-30 days'
           ELSE '30+ days'
       END AS booking_window,
       ROUND(AVG(total_fare), 2) AS avg_price,
       COUNT(*) AS total_quotes,
       MIN(days_before) AS min_days_before
FROM booking_prices
WHERE days_before >= 1
GROUP BY booking_window;

-- Q4 (airline summary): the average nonstop fare for one airline averages
-- millions of fare quotes (about 6.5M for AA, roughly a third of fare_quote),
-- so even an index-only scan reads millions of index entries. There are only
-- 21 airlines, so we precompute one summary row per airline (21 rows).
-- Q4 (server/sql/q4-airline-summary.sql) reads avg_ticket_price from this view
-- and still computes the network counts from segment for the requested airline.
-- Airlines with no segments keep a row here with 0 counts and a NULL price.
DROP MATERIALIZED VIEW IF EXISTS q4_airline_summary;
CREATE MATERIALIZED VIEW q4_airline_summary AS
WITH network_stats AS (
    SELECT s.airline_code,
           COUNT(DISTINCT (ap.city, ap.state))
               FILTER (WHERE ap.city IS NOT NULL AND ap.state IS NOT NULL) AS cities_served,
           COUNT(DISTINCT s.destination_code) AS airports_served,
           COUNT(DISTINCT (s.origin_code, s.destination_code)) AS total_routes
    FROM segment s
    JOIN airport ap ON ap.airport_code = s.destination_code
    GROUP BY s.airline_code
), price_stats AS (
    SELECT s.airline_code,
           ROUND(AVG(f.total_fare), 2) AS avg_ticket_price
    FROM segment s
    JOIN itinerary i ON i.leg_id = s.leg_id
    JOIN fare_quote f ON f.leg_id = i.leg_id
    WHERE i.is_nonstop
      AND f.search_date >= DATE '2022-01-01' AND f.search_date < DATE '2023-01-01'
    GROUP BY s.airline_code
)
SELECT a.airline_code,
       a.airline_name,
       COALESCE(n.cities_served, 0) AS cities_served,
       COALESCE(n.airports_served, 0) AS airports_served,
       COALESCE(n.total_routes, 0) AS total_routes,
       p.avg_ticket_price
FROM airline a
LEFT JOIN network_stats n ON n.airline_code = a.airline_code
LEFT JOIN price_stats p ON p.airline_code = a.airline_code;
