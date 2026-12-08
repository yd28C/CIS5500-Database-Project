-- Compare individual 2025 operations with separately aggregated historical data.
WITH selected AS (
  SELECT fo.*, a.airline_name
  FROM flight_operation fo
  LEFT JOIN airline a ON a.airline_code = fo.airline_code
  WHERE fo.origin_code = $1 AND fo.destination_code = $2 AND fo.flight_date = $3::date
    AND ($4::integer IS NULL OR fo.scheduled_dep_hhmm >= $4)
    AND ($5::integer IS NULL OR fo.scheduled_dep_hhmm < $5)
), flight_keys AS (
  SELECT DISTINCT airline_code, flight_number FROM selected
), reliability AS (
  SELECT fo.airline_code, fo.flight_number, COUNT(*) AS monthly_flights,
    COUNT(fo.dep_delay_min) AS measured_departures,
    ROUND(100.0 * COUNT(*) FILTER (WHERE fo.dep_delay_min >= 15) / NULLIF(COUNT(fo.dep_delay_min), 0), 2) AS out_delay_rate,
    ROUND(100.0 * COUNT(*) FILTER (WHERE fo.cancellation_code IS NOT NULL) / NULLIF(COUNT(*), 0), 2) AS cancellation_rate
  FROM flight_operation fo JOIN flight_keys k USING (airline_code, flight_number)
  WHERE fo.origin_code = $1 AND fo.destination_code = $2
    AND fo.flight_date >= date_trunc('month', $3::date)::date
    AND fo.flight_date < (date_trunc('month', $3::date) + interval '1 month')::date
  GROUP BY fo.airline_code, fo.flight_number
), historical_segments AS (
  -- The quote dataset has no flight number. Match by local date and time.
  SELECT s.leg_id, s.airline_code,
    EXTRACT(EPOCH FROM (s.departure_at AT TIME ZONE $7::text)::time) / 60 AS departure_minute
  FROM segment s
  JOIN itinerary i ON i.leg_id = s.leg_id
  WHERE i.is_nonstop AND s.origin_code = $1 AND s.destination_code = $2
    AND i.flight_date = make_date(2022, EXTRACT(MONTH FROM $3::date)::integer,
      EXTRACT(DAY FROM $3::date)::integer)
    AND (s.departure_at AT TIME ZONE $7::text)::date = i.flight_date
), fares AS (
  SELECT selected.operation_id,
    ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY f.total_fare)::numeric, 2) AS median_fare,
    MIN(f.total_fare) AS min_fare, MAX(f.total_fare) AS max_fare, COUNT(*) AS quote_count,
    BOOL_OR(f.is_basic_economy) AS has_basic_economy,
    BOOL_OR(f.is_refundable) AS has_refundable
  FROM selected
  JOIN historical_segments s ON s.airline_code = selected.airline_code
    AND ABS(s.departure_minute - (selected.scheduled_dep_hhmm / 100 * 60
      + selected.scheduled_dep_hhmm % 100)) <= 60
  JOIN fare_quote f ON f.leg_id = s.leg_id
  WHERE f.search_date >= DATE '2022-01-01' AND f.search_date < DATE '2023-01-01'
    AND ($6 = 'any' OR ($6 = 'basic' AND f.is_basic_economy) OR ($6 = 'refundable' AND f.is_refundable))
  GROUP BY selected.operation_id
)
SELECT selected.operation_id, selected.flight_number, selected.airline_code, selected.airline_name,
  selected.scheduled_dep_hhmm, selected.scheduled_arr_hhmm, selected.scheduled_elapsed_min,
  selected.cancellation_code, selected.dep_delay_min, selected.arr_delay_min,
  r.monthly_flights, r.measured_departures, r.out_delay_rate, r.cancellation_rate,
  f.median_fare, f.min_fare, f.max_fare, COALESCE(f.quote_count, 0) AS quote_count,
  COALESCE(f.has_basic_economy, false) AS has_basic_economy,
  COALESCE(f.has_refundable, false) AS has_refundable
FROM selected
LEFT JOIN reliability r USING (airline_code, flight_number)
LEFT JOIN fares f USING (operation_id)
ORDER BY selected.scheduled_dep_hhmm NULLS LAST, selected.flight_number;
