import React from "react";
import { number } from "./api";
function Status({ state, children }) {
  if (state.loading) return <p className="status">Loading data…</p>;
  if (state.error) return <p className="status error" role="alert">{state.error}</p>;
  return children;
}
function Card({ children, className = "" }) {
  return <section className={`card ${className}`}>{children}</section>;
}
function Title({ eyebrow, title, description }) {
  return <div className="page-title"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>;
}
function Select({ label, value, onChange, children }) {
  return <label><span>{label}</span><select value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></label>;
}
function Metric({ label, value, icon, note }) {
  return <div className="metric"><span className="metric-icon">{icon}</span><strong>{value}</strong><span className="metric-label">{label}</span>{note && <small className="metric-note">{note}</small>}</div>;
}
function Routes({ state, airports = [], destinationOnly = false }) {
  const cities = new Map(airports.map((a) => [a.airport_code, a.city]));

  return (
    <Status state={state}>
      {state.data?.length ? (
        <table>
          <thead>
            <tr>
              <th>Route</th>
              <th className="right">Flights</th>
            </tr>
          </thead>
          <tbody>
            {state.data.map((r) => {
              const origin = cities.get(r.origin_code);
              const destination = cities.get(r.destination_code);

              return (
                <tr key={`${r.origin_code}-${r.destination_code}`}>
                  <td className={destinationOnly && destination ? "route-with-city" : undefined}>
                    <b>{r.origin_code}</b>
                    <span className="route-dash"> → </span>
                    <b>{r.destination_code}</b>

                    {destinationOnly && destination && <span className="route-city"> ({destination})</span>}
                    {!destinationOnly && (origin || destination) && (
                      <small className="route-cities">
                        {origin || r.origin_code} → {destination || r.destination_code}
                      </small>
                    )}
                  </td>
                  <td className="right">{number(r.number_of_flights)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="status">No routes found.</p>
      )}
    </Status>
  );
}
export {
  Card,
  Metric,
  Routes,
  Select,
  Status,
  Title
};
