# Query Optimization

This folder holds the scripts, measurements and explanations for the performance
section of the final report.

| File | Purpose |
|---|---|
| `indexes.sql` | Secondary indexes + `VACUUM ANALYZE` |
| `materialized-views.sql` | Precomputed results for Q3 and Q4 |
| `drop-indexes.sql` | Removes everything above (to reproduce "before" timings) |
| `original-sql/` | Q3, Q4, Q6 as they were before being rewritten |
| `results/*.json` | Raw timings per stage (`before`, `indexed`, `after`) |
| `results/*-plan.txt` | `EXPLAIN (ANALYZE, BUFFERS)` output for every query at every stage |

Scripts (run from `server/`):

```
node scripts/benchmark.js <label> --runs 5 --explain   # time all 10 queries
node scripts/run-sql.js ../optimization/indexes.sql      # apply a .sql file
node scripts/verify-optimized.js                        # optimized == original results
```

## Setup

- Database: PostgreSQL 18.3 on AWS RDS (AWS Academy, small instance, `shared_buffers` ≈ 180 MB, `work_mem` = 4 MB).
- Largest tables: `fare_quote` 21.1M rows (2.6 GB), `flight_operation` 6.7M rows (1.1 GB), `delayed_flight` 1.5M, `segment` / `itinerary` 0.65M each.
- **Starting point:** the database had only primary-key / unique indexes. The only `flight_operation` index besides the primary key starts with `flight_date`, so every filter on airport, route, airline or `leg_id` read the whole table.
- Timing method: `scripts/benchmark.js` runs each query from Node with `pg`, using the inputs below. It reports the **median of 3 runs (before / indexed) and 5 runs (after)**, measured client-side, so each time includes the network round trip to RDS. The server-side query cache was **not** involved; it is measured separately below.

## Timings

Complex queries are in **bold**.

| Query | Input | Before | Indexes only | Final | Speed-up |
|---|---|---:|---:|---:|---:|
| **Q1** flight search (flights + fares + reliability) | PHL→LAX, 2025-05-15 | 14.61 s | 0.45 s | **0.40 s** | 36× |
| Q2 route reliability by airline | PHL→LAX | 4.48 s | 0.012 s | **0.015 s** | 299× |
| **Q3** fares by booking window | all 2022 nonstop quotes | 35.97 s | 36.04 s | **0.011 s** | 3270× |
| **Q4** airline network + avg fare | AA | 15.21 s | 14.43 s | **1.21 s** | 13× |
| Q5 airline busiest routes | AA, limit 5 | 4.81 s | 0.30 s | **0.33 s** | 15× |
| **Q6** airline reliability + delay causes + weather | AA | 3.22 s | 2.93 s | **≈2.5–3.0 s** | ~1.1–1.3× |
| Q7 airport overview | PHL, 2025 | 4.38 s | 0.83 s | **0.66 s** | 7× |
| Q8 airport busiest routes | PHL, limit 5 | 4.24 s | 0.026 s | **0.030 s** | 141× |
| Q9 airport efficiency | PHL, 2025 | 8.20 s | 0.093 s | **0.15 s** | 54× |
| **Q10** monthly weather vs reliability | PHL, 2025 | 4.01 s | 0.18 s | **0.21 s** | 19× |
| *any query, repeated request* | *same inputs again* | — | — | **< 0.002 s** | (server cache) |

Q1, Q3 and Q4 take ~15 s or more before optimization. After it, Q1 and Q3 run in under 0.5 s and Q4 in about 1.2 s.
Small differences between the "Indexes only" and "Final" columns for unchanged queries (Q2, Q5, Q8–Q10) are run-to-run noise on the shared RDS instance.

## How each query was optimized

What made each query slow before, and what we changed. Index names refer to `indexes.sql`. Every query also benefits from the server-side result cache when the same request is repeated.

| Query | Why it was slow | What we did | Before → Final |
|---|---|---|---|
| **Q1** flight search | Read all 21M `fare_quote` rows (13 s of 14.6 s), plus full scans of `segment`. | `idx_fare_quote_leg` (covering) and `idx_segment_route` turn both into index-only scans; `idx_fo_route_date` finds the route's flights. | 14.61 → 0.40 s |
| Q2 route reliability | Full scan of 6.7M `flight_operation` rows. | `idx_fo_route_date` reads only the flights on that route and date range. | 4.48 → 0.015 s |
| **Q3** booking-window fares | Averaged all ~21M fare quotes on every request, with no user input. | Materialized view `mv_booking_trends` stores the 5 result rows; the query now reads the view. | 35.97 → 0.011 s |
| **Q4** airline summary | Averaged ~6.5M fare quotes for the airline, with full scans of `fare_quote`, `itinerary` and `segment`. | Average fare looked up in `q4_airline_summary`; network counts from an index-only scan on `idx_segment_airline`; CTEs `LEFT JOIN`ed by `airline_code`. | 15.21 → 1.21 s |
| Q5 airline top routes | Full scan of `flight_operation`. | Covering index `idx_fo_airline_date`: index-only scan of the airline's flights. | 4.81 → 0.33 s |
| **Q6** airline reliability | Flights loaded into a CTE that was written to disk and scanned three times; heap reads of ~1M flights. | Covering index `idx_fo_airline_date` (parallel index-only scan); rewritten as one pass with `LEFT JOIN`s; repeat requests served by the server cache. | 3.21 → ≈2.5–3.0 s (repeat: < 2 ms) |
| Q7 airport overview | Full scan of `flight_operation`. | `idx_fo_route_date` (departures) and `idx_fo_dest_date` (arrivals), combined in one bitmap scan. | 4.38 → 0.66 s |
| Q8 airport top routes | Full scan of `flight_operation`. | `idx_fo_route_date`: index-only scan of the airport's departures. | 4.24 → 0.030 s |
| Q9 airport efficiency | Two full scans of `flight_operation` (departures and arrivals). | `idx_fo_route_date` for departures and `idx_fo_dest_date` for arrivals. | 8.20 → 0.15 s |
| **Q10** weather vs reliability | Full scan of `flight_operation` (the weather tables already used their keys). | `idx_fo_route_date` reads only the airport's 2025 departures. | 4.01 → 0.21 s |

## What we did and why it worked

### 1. Indexing (`indexes.sql`)

| Index | Used by | Why |
|---|---|---|
| `fare_quote (leg_id) INCLUDE (search_date, total_fare)` | Q1 | Q1 needs fares for only ~200 legs on one route. Without the index it read all 21M quotes (13 s of its 14.6 s). Now it does an index lookup per leg. `INCLUDE` makes it a covering index, so the table is not read. |
| `segment (origin_code, destination_code) INCLUDE (leg_id, airline_code)` | Q1 | Finds the itineraries on the searched route. |
| `segment (airline_code) INCLUDE (leg_id, origin_code, destination_code)` | Q4 | Index-only scan of one airline's segments. |
| `flight_operation (origin_code, destination_code, flight_date)` | Q1, Q2, Q8, Q9, Q10 | Route + date range lookup. Because `origin_code` is the leading column, it also serves "all departures from airport X". |
| `flight_operation (destination_code, flight_date)` | Q7, Q9 | Arrivals at an airport. |
| `flight_operation (airline_code, flight_date) INCLUDE (origin_code, destination_code, operation_id, dep_delay_min, arr_delay_min, cancellation_code, diverted)` | Q5, Q6 | Covering index: every column Q5 and Q6 read is in the index, so both run as **index-only scans**. In Q6 this cut the scan of AA's 973K flights from 2.2 s (bitmap heap scan) to 0.22 s. |

After creating the indexes we ran `VACUUM (ANALYZE)`. This refreshes the planner's statistics and sets the visibility map. Without the visibility map, Postgres would still read the table to check each row and could not use index-only scans.

**Why indexing did not help Q3 and Q4:** both queries average a large fraction of `fare_quote`. Q3 averages all ~21M quotes, and Q4 averages about 6.5M for AA. Reading that many rows through an index is slower than one sequential scan, so the planner correctly kept the full scan. Their timings did not change, as shown in the "Indexes only" column.

### 2. Caching

- **Materialized views (caching inside the database):** see `materialized-views.sql`.
  - `mv_booking_trends`: Q3 has no user input, and every request computed the same 5 rows from 21M quotes. The view stores those 5 rows, so Q3 now reads 5 rows instead of 21M (36 s → 11 ms).
  - `q4_airline_summary`: Q4's slow part was the average fare. The view stores one summary row per airline (21 rows, with the network counts and the average fare), and Q4 looks up that airline's `avg_ticket_price`.
  - The fare data is static (loaded once from the 2022 Expedia dataset), so the views never go stale. If the data is reloaded, run `REFRESH MATERIALIZED VIEW` on each view.
- **Server-side result cache (`server/src/db.js`):** an in-memory LRU cache (500 entries, configurable with `QUERY_CACHE_SIZE`; 0 disables it), keyed by SQL text and parameters. The data never changes while the app runs, so cached results never need to be invalidated. A repeated request is served from memory: in `verify-optimized.js`, Q6 for DL took 4.6 s the first time and **0.03 ms** the second time. Through the API, the second `GET /airlines/AA/reliability` took **1.6 ms** instead of 3.7 s. This mostly helps users who switch between pages and go back to an airline or airport they already looked at.

### 3. Restructuring queries

The original versions are in `original-sql/`. `scripts/verify-optimized.js` checks that each rewritten query returns exactly the same rows as the original (Q3; Q4 for AA and B6; Q6 for AA), and all checks pass.

- **Q4:** the original computed the network counts and the average fare in two CTEs and `CROSS JOIN`ed them to `airline`. The rewrite groups the network counts by `airline_code` and `LEFT JOIN`s them to `airline`, and it reads the price from `q4_airline_summary` instead of averaging ~6.5M fare quotes. The network counts are still computed on every request from an index-only scan of the airline's segments. Because of the `LEFT JOIN`s, an airline with no segments still returns its row, with `NULL` network counts (the original returned 0); the Airlines page uses this to explain that the profile data is missing. For airlines with data (checked for AA and B6) the rows are identical.
- **Q6:** the original loaded the airline's flights into a CTE that was referenced three times (reliability, delay causes, weather). Postgres therefore materialized ~1M rows to a temporary file on disk and scanned it three times. The rewrite makes one pass over the covering index and `LEFT JOIN`s `delayed_flight` and the same-day precipitation. Both joins match at most one row per flight, so every count and sum is unchanged. Postgres can now run the query with parallel workers. The plan's execution time dropped from 3.56 s to 1.84 s, but client-side timings vary between 2.4 s and 3.0 s on the shared instance.
- **Q3:** rewritten to read the materialized view (`SELECT … FROM mv_booking_trends ORDER BY min_days_before`).

### What did not help (and why)

- **Indexes for Q3 and Q4:** explained above. Using an index is only worth it when a query reads a small part of a table.
- **Raising `work_mem` for Q6 (4 MB → 64 MB):** the `delayed_flight` hash join in Q6 spills to disk in 16 batches. With 64 MB it fits in one batch, but Q6 actually got slower (~2.4 s → ~3.8 s). On this small instance, allocating and filling a 69 MB hash table costs more than the disk batches it avoids, so we kept the default.
- **Q4 is still ~1.2 s:** almost all of the remaining time is the network counts. Postgres reads AA's 202K segments through the index, then sorts them on disk (an 8 MB external sort, since `work_mem` is 4 MB) for the `COUNT(DISTINCT …)` aggregates. Two ways to remove this: read the network counts from `q4_airline_summary` too (the view already stores them), or first reduce the segments to the airline's distinct routes (158 for AA) before joining `airport`. We measured the second option at 0.055 s.
- **Q6 is still ~2.5 s:** most of the remaining time is the hash join with all 1.5M `delayed_flight` rows. That table has no `airline_code` column, so an index cannot narrow it down to AA's ~245K delayed flights without changing the normalized schema. Possible next steps would be a per-airline materialized view (as for Q4's fares) or adding `airline_code` to `delayed_flight`. In practice, the server cache makes any repeat request instant.
