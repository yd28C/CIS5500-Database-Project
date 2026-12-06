import React, { useState } from "react";
import { useData, number, money, pct } from "../api";
import { Status, Card, Title, Select, Metric, Routes } from "../components";

function DepartureWeather({ performance }) {
  if (!performance) return null;

  const groups = [
    ["Measurable precipitation", performance.wet_departure_delay_rate, performance.wet_measured_departures],
    ["No measurable precipitation", performance.dry_departure_delay_rate, performance.dry_measured_departures],
  ];

  return (
    <Card>
      <h2>Departure delays by precipitation · 2025</h2>
      {performance.wet_flights + performance.dry_flights > 0 ? (
        <>
          <p>
            Share of flights departing at least 15 minutes late, grouped by
            precipitation at the departure airport that day.
          </p>
          <div className="two-col">
            {groups.map(([label, rate, count]) => (
              <div key={label}>
                <h3>{label}</h3>
                <strong>{pct(rate)}</strong>
                <p className="caption">
                  {number(count)} departures with recorded delay data
                </p>
              </div>
            ))}
          </div>
          <p className="caption">
            {number(performance.unknown_weather_flights)} scheduled flights
            had no matching precipitation observation.
          </p>
        </>
      ) : (
        <p className="status">
          No precipitation observations matched this airline’s departures.
        </p>
      )}
    </Card>
  );
}

function Airlines({ airlines }) {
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
  const summary = useData(selected ? `/airlines/${selected}/summary` : null), routes = useData(selected ? `/airlines/${selected}/top-routes?limit=5` : null);
  const reliability = useData(selected ? `/airlines/${selected}/reliability` : null);
  const s = summary.data;
  const performance = reliability.data?.total_flights > 0 ? reliability.data : null;
  const causes = performance ? [
    ['Carrier', performance.carrier_delay],
    ['Late aircraft', performance.late_aircraft_delay],
    ['Weather', performance.weather_delay],
    ['Air traffic system', performance.nas_delay],
    ['Security', performance.security_delay],
  ] : [];
  const totalMinutes = causes.reduce((sum, [, value]) => sum + (Number(value) || 0), 0);
  return <><Title title="Explore airlines" description="Discover airline networks, pricing, and performance." /><Card className="selector selector-row"><label><span>Select an airline</span><select value={dropdownMessage ? "" : selectedCode} onChange={(event) => setCode(event.target.value)} disabled={Boolean(dropdownMessage)}>{dropdownMessage ? <option value="">{dropdownMessage}</option> : options.map((a) => <option key={a.airline_code} value={a.airline_code}>{a.airline_name || a.airline_code} ({a.airline_code})</option>)}</select></label><button className="primary" disabled={Boolean(dropdownMessage)} onClick={() => setSelected(selectedCode)}>Search</button></Card>{selected ? <><Card className="profile"><Status state={summary}><div className="profile-top"><div className="profile-icon">✈</div><div><span className="eyebrow">AIRLINE PROFILE</span><h2>{s?.airline_name || selected} <span className="muted">({selected})</span></h2></div></div>{s && [s.cities_served, s.airports_served, s.total_routes, s.avg_ticket_price].every(value => value == null) ? (
  <p className="caption">
    The 2022 dataset has no network or fare data for this airline.
    See its 2025 top routes and reliability statistics below.
  </p>
) : (
  <div className="metrics">
    <Metric icon="◎" value={number(s?.cities_served)} label="Cities served" />
    <Metric icon="⌁" value={number(s?.airports_served)} label="Airports served" />
    <Metric icon="✈" value={number(s?.total_routes)} label="Routes" />
    <Metric icon="$" value={money(s?.avg_ticket_price)} label="Average ticket price (2022)" />
  </div>
)}</Status></Card><div className="two-col"><Card><div className="section-heading"><div><h2>Top routes</h2></div><span className="pill">TOP 5</span></div><Routes state={routes} /></Card><Card><div className="section-heading"><div><h2>Reliability performance · 2025</h2></div></div><Status state={reliability}>{performance ? <><div className="efficiency"><div><p>On-time arrival rate<strong>{pct(performance.on_time_rate)}</strong></p></div><div><p>Arrival delay rate<strong>{pct(performance.scheduled_in_delay_rate)}</strong></p></div><div><p>Cancellation rate<strong>{pct(performance.cancellation_rate)}</strong></p></div><div><p>Average positive arrival delay<strong>{performance.avg_delay_duration == null ? '—' : `${number(performance.avg_delay_duration)} min`}</strong></p></div></div><p className="caption">{number(performance.total_flights)} scheduled flights. Rates use all scheduled flights; on-time excludes cancelled and diverted flights.</p></> : <p className="status">No reliability data available for this airline.</p>}</Status><DepartureWeather performance={performance} /></Card></div><Card><h2>Common causes of delays</h2><Status state={reliability}>{!performance ? <p className="status">No delay data available for this airline.</p> : totalMinutes === 0 ? <p className="status">No delay-cause minutes available.</p> : <div className="delay-causes">{causes.map(([label, value]) => { const share = (Number(value) || 0) / totalMinutes * 100; return <div className="delay-row" key={label}><span>{label}</span><div className="delay-track"><div className="delay-bar" style={{ width: `${share}%` }} /></div><strong>{share.toFixed(1)}%</strong><small>{number(value)} min</small></div>; })}</div>}</Status></Card></> : null}</>;
}
var Airlines_default = Airlines;
export {
  Airlines_default as default
};
