-- Removes the optimization objects so "before" timings can be reproduced.
DROP INDEX IF EXISTS idx_fare_quote_leg;
DROP INDEX IF EXISTS idx_segment_airline;
DROP INDEX IF EXISTS idx_segment_route;
DROP INDEX IF EXISTS idx_fo_route_date;
DROP INDEX IF EXISTS idx_fo_dest_date;
DROP INDEX IF EXISTS idx_fo_airline_date;
DROP MATERIALIZED VIEW IF EXISTS mv_booking_trends;
DROP MATERIALIZED VIEW IF EXISTS q4_airline_summary;
-- Earlier Q4 view, no longer used by any query.
DROP MATERIALIZED VIEW IF EXISTS mv_airline_fare_stats;
