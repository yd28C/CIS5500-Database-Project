WITH network_stats AS (
    SELECT
        s.airline_code,
        COUNT(DISTINCT (ap.city, ap.state))
            FILTER (WHERE ap.city IS NOT NULL AND ap.state IS NOT NULL)
            AS cities_served,
        COUNT(DISTINCT s.destination_code) AS airports_served,
        COUNT(DISTINCT (s.origin_code, s.destination_code)) AS total_routes
    FROM segment AS s
    JOIN airport AS ap ON ap.airport_code = s.destination_code
    WHERE s.airline_code = $1
    GROUP BY s.airline_code
)
SELECT
    a.airline_code,
    a.airline_name,
    n.cities_served,
    n.airports_served,
    n.total_routes,
    p.avg_ticket_price
FROM airline AS a
LEFT JOIN network_stats AS n ON n.airline_code = a.airline_code
LEFT JOIN public.q4_airline_summary AS p ON p.airline_code = a.airline_code
WHERE a.airline_code = $1;
