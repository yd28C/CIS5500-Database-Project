# Query Optimization

Flight Insights uses PostgreSQL indexes, materialized views, and an Express result cache to speed up searches and comparisons. For a Philadelphia-to-Los Angeles search on May 15, 2025, indexing reduced flight search time from about 24 seconds to 49 milliseconds and booking-window query time from 14.45 seconds to 94 milliseconds.

## Query timings

All times are in seconds. Bold rows are the five complex queries discussed in the final report.

| Query | Input | Before | Indexes only | Final | Approx. speedup |
|---|---|---:|---:|---:|---:|
| **Q1 · Flight search and historical fares** | PHL → LAX, May 15, 2025, any ticket type | 24.0 | 0.049 | 0.049 | 490× |
| Q2 · Route reliability by airline | PHL → LAX | 4.48 | 0.012 | 0.015 | 299× |
| **Q3 · Booking-window fares for a selected route** | PHL → LAX, May 15, 2025 | 14.45 | 0.094 | 0.094 | 150× |
| **Q4 · Airline network and average fare** | American Airlines (AA) | 15.21 | 14.43 | 1.21 | 13× |
| Q5 · Airline’s busiest routes | AA, top 5 | 4.81 | 0.30 | 0.33 | 15× |
| **Q6 · Airline reliability, delay causes, and precipitation** | AA, about 973,000 scheduled flights | 3.22 | 2.93 | 2.5–3.0 | 1.1–1.3× |
| Q7 · Airport overview | PHL, 2025 | 4.38 | 0.83 | 0.66 | 7× |
| Q8 · Airport’s busiest routes | PHL, top 5, 2025 | 4.24 | 0.026 | 0.030 | 141× |
| Q9 · Airport efficiency | PHL, 2025 | 8.20 | 0.093 | 0.15 | 54× |
| **Q10 · Monthly airport weather and departure reliability** | PHL, 2025 | 4.01 | 0.18 | 0.21 | 19× |

## How we measured performance

We ran the benchmarks on PostgreSQL 18.3 on Amazon RDS with `work_mem` set to 4 MB. The original benchmark measured elapsed time from when Node.js sent a query until it received the results. This includes the network round trip to RDS. The benchmark bypassed the Express result cache and reported the median of three runs for the baseline and indexes-only stages and five runs for the final stage.

We revised Q1 and Q3 after the original benchmark. For these two rows, we measured the baseline by disabling index scans for the benchmark session because the indexes were already in place. The table uses the revised measurements from the final report. The [archived plans and timing files](results/) contain the earlier benchmark series.

## What improved performance

### Q1 and Q3 · Indexing historical fare searches

Q1 finds scheduled flights for the selected route and date. It matches each flight to historical nonstop fares using the route, airline, calendar month and day, and a departure time within one hour. Q3 finds quotes for the selected route and calendar month and day, then groups them by how many days before departure the quote was observed.

Both queries need fares for a small set of itineraries. The index on `segment(origin_code, destination_code)` helps PostgreSQL find the relevant flight legs. The index on `fare_quote(leg_id)` then retrieves quotes for those legs, avoiding a scan of the full fare table. [Q1 flight search SQL](../server/sql/q1-search-flights.sql) · [Q3 booking-window SQL](../server/sql/q3-route-booking-trends.sql)

### Q4 · Precomputing each airline’s average fare

Calculating American Airlines’ average fare required reading millions of quotes. Indexing alone reduced runtime only slightly, from 15.21 to 14.43 seconds. Because the 2022 fare data is static, we stored each airline’s average fare in the `q4_airline_summary` materialized view. Q4 looks up that value and joins it to the airline’s network counts, bringing runtime down to 1.21 seconds. [Q4 SQL](../server/sql/q4-airline-summary.sql) · [Materialized view definitions](materialized-views.sql)

### Q6 · Reading the airline’s flights once

The original query scanned the selected airline’s flights three times to calculate reliability, delay causes, and weather statistics. The rewrite reads those flights once and joins each flight to its reported delay causes and the precipitation recorded at its departure airport that day. A covering index on airline and flight date supplies the flight columns used by the query.

The final database request took about 2.5–3.0 seconds for AA. Increasing `work_mem` from 4 MB to 64 MB made the hash join fit in memory, but the query ran more slowly on our RDS instance, so we kept the original setting. [Q6 SQL](../server/sql/q6-airline-reliability.sql)

### Q10 · Summarizing flights and weather by month

An index on departure airport and flight date helps PostgreSQL locate the selected airport’s flights. The query aggregates flights and weather separately before joining their monthly totals. This keeps a day’s precipitation from being counted once for every departing flight. Runtime fell from 4.01 to 0.21 seconds. [Q10 SQL](../server/sql/q10-airport-weather.sql)

### Server-side caching

Express keeps an in-memory cache keyed by SQL text and parameter values. The default capacity is 500 entries. When the cache fills, it removes the least recently used entry.

For example, the first API request for American Airlines’ reliability took 3.7 seconds. Repeating the same request took **1.6 milliseconds** because Express reused the cached result. This measures a full API request and is separate from the Q6 database timing in the table. [Cache implementation](../server/src/db.js)

## Running the benchmarks

With the populated database configured as described in the [project README](../README.md), run the following from the repository root:

```bash
cd server
node scripts/benchmark.js review --runs 5 --explain
node scripts/verify-optimized.js
```

The first command saves fresh timings and execution plans under `optimization/results/`. The second compares original and optimized results for the earlier all-routes booking summary, Q4 for AA and B6, and Q6 for AA.

**Which Q3 does the script run?** The benchmark script still runs the earlier [all-routes booking summary](../server/sql/q3-booking-trends.sql) with no inputs. Its archived timing of **35.97 s → 0.011 s** measures a query that reads five precomputed rows from `mv_booking_trends`. The Flights page uses [the route-specific Q3](../server/sql/q3-route-booking-trends.sql). The **14.45 s → 0.094 s** row in the table is for that query with `PHL`, `LAX`, and `2025-05-15`.

## Supporting files

- [Index definitions](indexes.sql)
- [Materialized view definitions](materialized-views.sql)
- [Original SQL used for rewrite comparisons](original-sql/)
- [Archived benchmark results and execution plans](results/)
- [Earlier optimization report](Query_Optimization.pdf)
