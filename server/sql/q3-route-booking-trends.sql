-- Historical booking windows for one directional route and travel month/day.
WITH booking_prices AS (
  SELECT i.flight_date - f.search_date AS days_before, f.total_fare
  FROM itinerary i
  JOIN segment s ON s.leg_id = i.leg_id
  JOIN fare_quote f ON f.leg_id = i.leg_id
  WHERE i.is_nonstop
    AND s.origin_code = $1 AND s.destination_code = $2
    AND i.flight_date = make_date(2022, EXTRACT(MONTH FROM $3::date)::integer,
      EXTRACT(DAY FROM $3::date)::integer)
    AND f.search_date >= DATE '2022-01-01'
    AND f.search_date BETWEEN i.flight_date - 60 AND i.flight_date - 1
)
SELECT CASE
         WHEN days_before <= 3 THEN '1-3 days'
         WHEN days_before <= 7 THEN '4-7 days'
         WHEN days_before <= 14 THEN '8-14 days'
         WHEN days_before <= 29 THEN '15-29 days'
         ELSE '30-60 days'
       END AS booking_window,
       ROUND(AVG(total_fare), 2) AS avg_price,
       COUNT(*) AS total_quotes
FROM booking_prices
GROUP BY booking_window
ORDER BY MIN(days_before);
