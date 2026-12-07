-- Average 2022 nonstop fares by days between search and departure.
-- Optimized: the aggregation over all ~21M fare quotes is precomputed in the
-- materialized view mv_booking_trends (optimization/materialized-views.sql).
-- The original query is kept in optimization/original-sql/q3-booking-trends.sql.
SELECT booking_window, avg_price, total_quotes
FROM mv_booking_trends
ORDER BY min_days_before;
