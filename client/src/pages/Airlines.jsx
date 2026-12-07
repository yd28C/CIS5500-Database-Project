import React, { useState } from "react";
import { useData, number, money, pct } from "../api";
import { Status, Card, Title, Metric, Routes } from "../components";
import AirlineComparison from "./AirlineComparison";

function AirlineProfile({ summary, selected }) {
  const s = summary.data;
  const airlineName = s?.airline_name || selected;
  const profileMissing = s && [
    s.cities_served,
    s.airports_served,
    s.total_routes,
    s.avg_ticket_price,
  ].every((value) => value == null);

  return (
    <Card className="profile">
      <Status state={summary}>
        <div className="profile-top">
          <div className="profile-icon">✈</div>
          <div>
            <span className="eyebrow">AIRLINE PROFILE</span>
            <h2>
              {airlineName}{" "}
              <span className="muted">({selected})</span>
            </h2>
            <p className="caption">
              {profileMissing
                ? `The 2022 Expedia dataset has no network or fare records for ${airlineName}.`
                : "Network and fare figures come from the 2022 Expedia dataset."}
            </p>
          </div>
        </div>

        {s && !profileMissing && (
          <div className="metrics">
            <Metric icon="◎" value={number(s.cities_served)} label="Cities served" />
            <Metric icon="⌁" value={number(s.airports_served)} label="Airports served" />
            <Metric icon="✈" value={number(s.total_routes)} label="Routes" />
            <Metric icon="$" value={money(s.avg_ticket_price)} label="Average ticket price (2022)" />
          </div>
        )}
      </Status>
    </Card>
  );
}

function ReliabilityPerformance({ performance }) {
  if (!performance) {
    return <p className="status">No reliability data available for this airline.</p>;
  }

  const averageDelay = performance.avg_delay_duration;

  return (
    <>
      <div className="arrival-headline">
        <span>On-time arrival rate</span>
        <strong>{pct(performance.on_time_rate)}</strong>
        <small>{number(performance.total_flights)} scheduled flights</small>
      </div>

      <dl className="arrival-details">
        <div>
          <dt>Arrival delay rate</dt>
          <dd>{pct(performance.scheduled_in_delay_rate)}</dd>
        </div>
        <div>
          <dt>Cancellation rate</dt>
          <dd>{pct(performance.cancellation_rate)}</dd>
        </div>
        <div>
          <dt>Average positive arrival delay</dt>
          <dd>{averageDelay == null ? "—" : `${number(averageDelay)} min`}</dd>
        </div>
      </dl>

      <p className="caption">
        Rates use all scheduled flights. Cancelled and diverted flights do
        not count as on-time arrivals.
      </p>
    </>
  );
}

function DepartureWeather({ performance }) {
  if (!performance || Number(performance.wet_flights) + Number(performance.dry_flights) === 0) {
    return <p className="status">No matching precipitation observations are available.</p>;
  }

  const wetRate = performance.wet_departure_delay_rate;
  const dryRate = performance.dry_departure_delay_rate;
  const groups = [
    ["Wet days (>0 mm)", wetRate],
    ["Dry days (0 mm)", dryRate],
  ];

  const gap = wetRate == null || dryRate == null
    ? null
    : Number((wetRate - dryRate).toFixed(2));

  return (
    <>
      <p className="chart-description">
        Share of departures at least 15 minutes late, grouped by daily
        precipitation at the departure airport.
      </p>

      {groups.map(([label, rate]) => (
        <div className="weather-group" key={label}>
          <div className="chart-label">
            <span>{label}</span>
            <strong>{pct(rate)}</strong>
          </div>
          {rate != null && (
            <div className="delay-track" aria-hidden="true">
              <div className="delay-bar" style={{ width: `${rate}%` }} />
            </div>
          )}
        </div>
      ))}

      {gap != null && (
        <p className="weather-comparison">
          {gap === 0
            ? "Wet and dry days had the same reported delay rate."
            : `The delay rate was ${number(Math.abs(gap))} percentage ${Math.abs(gap) === 1 ? "point" : "points"} ${gap > 0 ? "higher" : "lower"} on wet days.`}
        </p>
      )}

      <details className="caption">
        <summary>Data details</summary>
        <ul>
          <li>Wet days included {number(performance.wet_measured_departures)} departures with delay records.</li>
          <li>Dry days included {number(performance.dry_measured_departures)} departures with delay records.</li>
          <li>{number(performance.unknown_weather_flights)} scheduled flights had no matching precipitation record.</li>
        </ul>
      </details>
    </>
  );
}

function DelayCauses({ performance }) {
  if (!performance) {
    return <p className="status">No delay data available for this airline.</p>;
  }

  const causes = [
    ["Carrier", performance.carrier_delay],
    ["Late aircraft", performance.late_aircraft_delay],
    ["Weather", performance.weather_delay],
    ["Air traffic system", performance.nas_delay],
    ["Security", performance.security_delay],
  ].sort((a, b) => Number(b[1]) - Number(a[1]));

  const totalMinutes = causes.reduce((sum, [, minutes]) => sum + Number(minutes || 0), 0);

  if (totalMinutes === 0) {
    return <p className="status">No delay-cause minutes available.</p>;
  }

  return (
    <div className="delay-causes">
      {causes.map(([label, minutes]) => {
        const share = Number(minutes) / totalMinutes * 100;

        return (
          <div className="cause-group" key={label}>
            <div className="chart-label">
              <span>{label}</span>
              <strong>{share.toFixed(1)}%</strong>
            </div>
            <div className="delay-track" aria-hidden="true">
              <div className="delay-bar" style={{ width: `${share}%` }} />
            </div>
            <small>{number(minutes)} min</small>
          </div>
        );
      })}
    </div>
  );
}

export default function Airlines({ airlines, airports }) {
  const [code, setCode] = useState("AA");
  const [selected, setSelected] = useState(null);
  const options = airlines.data || [];

  let dropdownMessage = "";
  if (airlines.loading) {
    dropdownMessage = "Loading airlines…";
  } else if (airlines.error) {
    dropdownMessage = "Couldn’t load airlines. Please refresh to try again.";
  } else if (options.length === 0) {
    dropdownMessage = "No airlines available.";
  }

  const selectedCode = options.some((a) => a.airline_code === code)
    ? code
    : options[0]?.airline_code || "";

  const summary = useData(selected ? `/airlines/${selected}/summary` : null);
  const routes = useData(selected ? `/airlines/${selected}/top-routes?limit=5` : null);
  const reliability = useData(selected ? `/airlines/${selected}/reliability` : null);
  const performance = reliability.data?.total_flights > 0 ? reliability.data : null;

  return (
    <>
      <Title
        title="Explore airlines"
        description="Discover airline networks, pricing, and performance."
      />

      <Card className="selector selector-row">
        <label>
          <span>Select an airline</span>
          <select
            value={dropdownMessage ? "" : selectedCode}
            onChange={(event) => setCode(event.target.value)}
            disabled={Boolean(dropdownMessage)}
          >
            {dropdownMessage ? (
              <option value="">{dropdownMessage}</option>
            ) : (
              options.map((a) => (
                <option key={a.airline_code} value={a.airline_code}>
                  {a.airline_name || a.airline_code} ({a.airline_code})
                </option>
              ))
            )}
          </select>
        </label>
        <button
          className="primary"
          disabled={Boolean(dropdownMessage)}
          onClick={() => setSelected(selectedCode)}
        >
          Search
        </button>
      </Card>

      {selected && (
        <>
          <AirlineProfile summary={summary} selected={selected} />

          <p className="caption">
            Route rankings, reliability metrics, and airline comparisons use 2025 flight records.
          </p>

          <div className="two-col airline-dashboard">
            <Card>
              <h2>Top 5 routes</h2>
              <Routes state={routes} airports={airports} />
            </Card>

            <Card>
              <h2>Reliability performance</h2>
              <Status state={reliability}>
                <ReliabilityPerformance performance={performance} />
              </Status>
            </Card>
            
            <Card>
              <h2>Departure delays by precipitation</h2>
              <Status state={reliability}>
                <p className="caption">All departure airports · Full year 2025</p>
                <DepartureWeather performance={performance} />
              </Status>
            </Card>

            <Card>
              <h2>Delay minutes by cause</h2>
              <p className="caption">
                Share of total reported delay minutes attributed to each cause.
              </p>
              <Status state={reliability}>
                <DelayCauses performance={performance} />
              </Status>
            </Card>
          </div>

          <AirlineComparison
            key={selected}
            primary={selected}
            options={options}
            reliability={reliability}
          />
        </>
      )}
    </>
  );
}