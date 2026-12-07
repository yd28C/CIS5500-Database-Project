-- Secondary indexes for the Flight Insights API queries (Q1-Q10).
-- Before this script the database had only primary-key / unique indexes, so every
-- filter on origin, destination, airline or leg_id read the whole table.
-- Safe to re-run (IF NOT EXISTS). Undo with optimization/drop-indexes.sql.

-- fare_quote (21M rows): Q1, Q3 and Q4 join fares to itineraries on leg_id.
-- INCLUDE lets Q3/Q4 read search_date and total_fare from the index alone
-- (index-only scan) instead of visiting the 2.5 GB table.
CREATE INDEX IF NOT EXISTS idx_fare_quote_leg
    ON fare_quote (leg_id) INCLUDE (search_date, total_fare);

-- segment (650K rows): Q4 filters by airline; Q1 filters by route.
CREATE INDEX IF NOT EXISTS idx_segment_airline
    ON segment (airline_code) INCLUDE (leg_id, origin_code, destination_code);
CREATE INDEX IF NOT EXISTS idx_segment_route
    ON segment (origin_code, destination_code) INCLUDE (leg_id, airline_code);

-- flight_operation (6.7M rows).
-- Route + date: Q1 (selected flights, monthly reliability), Q2, and also any
-- "origin_code = $1" filter (Q8, Q9 departures, Q10, Q7) via the leading column.
CREATE INDEX IF NOT EXISTS idx_fo_route_date
    ON flight_operation (origin_code, destination_code, flight_date);
-- Arrivals at an airport: Q7, Q9 arrivals.
CREATE INDEX IF NOT EXISTS idx_fo_dest_date
    ON flight_operation (destination_code, flight_date);
-- Airline + date: Q5 and Q6. A big airline has ~1M flights (15% of the table),
-- so fetching those rows from the table is still slow. This is a covering index:
-- INCLUDE holds every column Q5 and Q6 read, so both run as index-only scans.
CREATE INDEX IF NOT EXISTS idx_fo_airline_date
    ON flight_operation (airline_code, flight_date)
    INCLUDE (origin_code, destination_code, operation_id,
             dep_delay_min, arr_delay_min, cancellation_code, diverted);

-- Refresh planner statistics and the visibility map (needed for index-only scans).
VACUUM (ANALYZE) fare_quote;
VACUUM (ANALYZE) segment;
VACUUM (ANALYZE) itinerary;
VACUUM (ANALYZE) flight_operation;
