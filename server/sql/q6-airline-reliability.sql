-- $1 = airline code. The denominator of all three rates is scheduled flights.
-- Optimized (original in optimization/original-sql/q6-airline-reliability.sql):
-- the original read the airline's ~1M flights into a CTE and scanned it three
-- times (reliability, delay causes, weather), so Postgres wrote it to a temp
-- file on disk. Here a single pass reads the flights once from the covering
-- index idx_fo_airline_date and LEFT JOINs the delay causes and same-day
-- precipitation. Both joins match at most one row per flight (delayed_flight
-- is keyed by operation_id; one station per airport, one PRCP value per day),
-- so every count and sum is the same as before.
WITH precipitation AS (
    SELECT s.airport_code, w.observation_date, w.raw_value
    FROM weather_station s
    JOIN weather_observation w ON w.station_id = s.station_id
    WHERE w.element_code = 'PRCP'
      AND w.raw_value >= 0
      AND w.observation_date >= DATE '2025-01-01'
      AND w.observation_date < DATE '2026-01-01'
), stats AS (
    SELECT
        -- reliability
        COUNT(*) AS total_flights,
        ROUND(100.0 * COUNT(*) FILTER (
                  WHERE o.arr_delay_min < 15
                    AND o.cancellation_code IS NULL
                    AND o.diverted = FALSE
              ) / NULLIF(COUNT(*), 0), 2) AS on_time_rate,
        ROUND(100.0 * COUNT(*) FILTER (WHERE o.arr_delay_min >= 15)
              / NULLIF(COUNT(*), 0), 2) AS scheduled_in_delay_rate,
        ROUND(100.0 * COUNT(*) FILTER (WHERE o.cancellation_code IS NOT NULL)
              / NULLIF(COUNT(*), 0), 2) AS cancellation_rate,
        ROUND(AVG(o.arr_delay_min) FILTER (WHERE o.arr_delay_min > 0), 2) AS avg_delay_duration,
        -- delay causes (NULL columns from the LEFT JOIN are ignored by SUM)
        SUM(df.carrier_delay_min) AS carrier_delay,
        SUM(df.weather_delay_min) AS weather_delay,
        SUM(df.nas_delay_min) AS nas_delay,
        SUM(df.security_delay_min) AS security_delay,
        SUM(df.late_aircraft_delay_min) AS late_aircraft_delay,
        -- departure delays on wet vs dry days at the origin airport
        COUNT(*) FILTER (WHERE p.raw_value > 0) AS wet_flights,
        COUNT(*) FILTER (WHERE p.raw_value = 0) AS dry_flights,
        COUNT(*) FILTER (WHERE p.raw_value IS NULL) AS unknown_weather_flights,
        COUNT(o.dep_delay_min) FILTER (WHERE p.raw_value > 0) AS wet_measured_departures,
        COUNT(o.dep_delay_min) FILTER (WHERE p.raw_value = 0) AS dry_measured_departures,
        ROUND(100.0 * COUNT(*) FILTER (WHERE p.raw_value > 0 AND o.dep_delay_min >= 15)
              / NULLIF(COUNT(o.dep_delay_min) FILTER (WHERE p.raw_value > 0), 0), 2)
            AS wet_departure_delay_rate,
        ROUND(100.0 * COUNT(*) FILTER (WHERE p.raw_value = 0 AND o.dep_delay_min >= 15)
              / NULLIF(COUNT(o.dep_delay_min) FILTER (WHERE p.raw_value = 0), 0), 2)
            AS dry_departure_delay_rate
    FROM flight_operation o
    LEFT JOIN delayed_flight df ON df.operation_id = o.operation_id
    LEFT JOIN precipitation p
        ON p.airport_code = o.origin_code
       AND p.observation_date = o.flight_date
    WHERE o.airline_code = $1
      AND o.flight_date >= DATE '2025-01-01'
      AND o.flight_date < DATE '2026-01-01'
)
SELECT a.airline_name, s.*
FROM airline a
CROSS JOIN stats s
WHERE a.airline_code = $1;
