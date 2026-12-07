import React, { useState } from "react";
import { useData, number, pct } from "../api";
import { Status, Card, Title, Metric, Routes } from "../components";
import AirportInput from "../AirportInput";
import AirportWeather from "../AirportWeather";
const AirportRouteMap = React.lazy(() => import("./AirportRouteMap"));
// Q8 returns one row per destination. This includes every possible three-letter code.
const allDestinationLimit = 26 ** 3;

function Airports({ airports }) {
  const [code, setCode] = useState("PHL");
  const year = "2025";
  const [selected, setSelected] = useState(null);
  const base = selected ? `/airports/${selected.code}` : null;
  const summary = useData(base ? `${base}/overview?year=${selected.year}` : null);
  const routes = useData(base ? `${base}/top-routes?limit=${allDestinationLimit}&year=${selected.year}` : null);
  const efficiency = useData(base ? `${base}/efficiency?year=${selected.year}` : null);
  const weather = useData(base ? `${base}/weather-reliability?year=${selected.year}` : null);
  const outboundRoutes = routes.data?.filter((row) => row.origin_code === selected?.code) ?? [];
  const s = summary.data, e = efficiency.data;
   return (
    <><Title title="Explore airports" description="Get to know airport traffic, connectivity, and seasonal weather."/>
    <Card className="selector">
      <form className="selector-row" onSubmit={(event) => {event.preventDefault(); if (code) setSelected({ code, year });}}>
          <AirportInput
            label="Browse airports or search by city or code"
            airports={airports.data ?? []}
            value={code}
            onChange={setCode}
            browseAll/>
          <button type="submit" className="primary" disabled={!code}>
            Search
          </button>
        </form>
      </Card>

      {selected && (
        <>
          <Card className="profile airport-profile">
            <Status state={summary}>
              <div className="airport-art">
                <span>✈</span>
                <small>AIRPORT PROFILE</small>
                <strong>{selected.code}</strong>
              </div>

              <div className="airport-info">
                <span className="eyebrow">
                  AIRPORT OVERVIEW · {selected.year}
                </span>

                <h2>
                  {s?.city || "Airport"}{" "}
                  <span className="muted">({selected.code})</span>
                </h2>

                <div className="metrics">
                  <Metric
                    icon="⌁"
                    value={number(s?.total_scheduled_operations)}
                    label="Scheduled operations"
                    note="Departures + arrivals, incl. cancellations."
                  />
                  <Metric
                    icon="✈"
                    value={number(s?.airlines_served)}
                    label="Airlines in dataset"
                  />
                  <Metric
                    icon="◎"
                    value={number(s?.destinations)}
                    label="Nonstop destinations"
                  />
                </div>
                <p className="caption airport-data-note">
                  Based on {selected.year} BTS reporting-carrier data for U.S. domestic flights.
                </p>
              </div>
            </Status>
          </Card>

          <div className="two-col">
            <Card>
              <div className="section-heading">
                <div>
                  <h2>Busiest routes from {selected.code}</h2>
                </div>
                <span className="pill">TOP 5</span>
              </div>
              <Routes state={{ ...routes, data: outboundRoutes.slice(0, 5) }} airports={airports.data ?? []} destinationOnly />
            </Card>

            <Card>
              <div className="section-heading">
                <div>
                  <h2>Airport efficiency</h2>
                </div>
              </div>

              <Status state={efficiency}>
                <div className="efficiency">
                  <div>
                    <span>◷</span>
                    <p>
                      Departure delay rate
                      <strong>{pct(e?.out_delay_rate)}</strong>
                    </p>
                  </div>

                  <div>
                    <span>⊗</span>
                    <p>
                      Departure cancellation rate
                      <strong>{pct(e?.cancellation_rate)}</strong>
                    </p>
                  </div>

                  <div>
                    <span>◷</span>
                    <p>
                      Delayed departures · 15+ min
                      <strong>{number(e?.delayed_departures)}</strong>
                    </p>
                  </div>

                  <div>
                    <span>⊗</span>
                    <p>
                      Cancelled departures
                      <strong>{number(e?.cancelled_departures)}</strong>
                    </p>
                  </div>

                  <div>
                    <span>↗</span>
                    <p>
                      Average taxi-out time
                      <strong>
                        {e?.avg_taxi_out_min == null
                          ? "—"
                          : `${number(e.avg_taxi_out_min)} min`}
                      </strong>
                    </p>
                  </div>

                  <div>
                    <span>↘</span>
                    <p>
                      Average taxi-in time
                      <strong>
                        {e?.avg_taxi_in_min == null
                          ? "—"
                          : `${number(e.avg_taxi_in_min)} min`}
                      </strong>
                    </p>
                  </div>
                </div>
              </Status>
            </Card>
          </div>

          {outboundRoutes.length > 0 && (
            <Card>
              <div className="section-heading">
                <div>
                  <h2>Nonstop destinations from {selected.code}</h2>
                  <p>Select a destination to see its scheduled departures in {selected.year}.</p>
                </div>
                <span className="pill">{outboundRoutes.length} {outboundRoutes.length === 1 ? "destination" : "destinations"}</span>
              </div>
              <React.Suspense fallback={<p className="caption">Loading map…</p>}>
                <AirportRouteMap key={selected.code} origin={selected.code} routes={outboundRoutes} airports={airports.data ?? []} />
              </React.Suspense>
            </Card>
          )}

          <Card>
            <div className="section-heading">
              <div>
                <h2>Seasonal weather &amp; flight reliability</h2>
              </div>
            </div>

            <Status state={weather}>
              <AirportWeather key={`${selected.code}-${selected.year}`} data={weather.data} airportCode={selected.code} year={selected.year} />
            </Status>
          </Card>
        </>
      )}
    </>
  );
} 

var Airports_default = Airports;
export {
  Airports_default as default
};
