import React, { useState } from "react";
import { number, pct, useData } from "../api";
import { Card, Status } from "../components";

function ComparisonTable({ primary, secondary, reliability }) {
  const other = useData(`/airlines/${secondary}/reliability`);

  const rows = [
    ["On-time arrival rate", "on_time_rate", pct],
    ["Arrival delay rate (15+ min)", "scheduled_in_delay_rate", pct],
    ["Cancellation rate", "cancellation_rate", pct],
    [
      "Average positive arrival delay",
      "avg_delay_duration",
      (value) => value == null ? "—" : `${number(value)} min`,
    ],
  ];

  return (
    <Status state={reliability}>
      <Status state={other}>
        {reliability.data?.total_flights > 0 && other.data?.total_flights > 0 ? (
          <table aria-label={`2025 reliability for ${primary} and ${secondary}`}>
            <caption className="comparison-caption">
              Bold values indicate better performance.
            </caption>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col" className="right">
                    {reliability.data.airline_name
                    ? `${reliability.data.airline_name} (${primary})`
                    : primary}
                </th>
                <th scope="col" className="right">
                    {other.data.airline_name
                    ? `${other.data.airline_name} (${secondary})`
                    : secondary}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, field, format]) => {
                const first = reliability.data[field];
                const second = other.data[field];
                const firstText = format(first);
                const secondText = format(second);

                let better = null;
                if (first != null && second != null && firstText !== secondText) {
                  const higherIsBetter = field === "on_time_rate";
                  const firstIsBetter = higherIsBetter
                  ? Number(first) > Number(second)
                  : Number(first) < Number(second);
                  
                  better = firstIsBetter ? "first" : "second";
                }
                  
                return (
                  <tr key={field}>
                    <th scope="row">{label}</th>
                    <td className="right">
                      {better === "first" ? <strong>{firstText}</strong> : firstText}
                      </td>
                      <td className="right">
                        {better === "second" ? <strong>{secondText}</strong> : secondText}
                        </td>
                  </tr>);
                })}
            </tbody>
          </table>
        ) : (
          <p className="status">
            Both airlines need 2025 flight records for this comparison.
          </p>
        )}
      </Status>
    </Status>
  );
}

export default function AirlineComparison({ primary, options, reliability }) {
  const [secondary, setSecondary] = useState("");
  const primaryAirline = options.find((airline) => airline.airline_code === primary);
  const primaryName = primaryAirline?.airline_name || primary;

  return (
    <Card className="airline-comparison">
      <h2>Compare airline reliability</h2>

      <label>
        <span>Compare {primaryName} with</span>
        <select
          value={secondary}
          onChange={(event) => setSecondary(event.target.value)}
        >
          <option value="">Select a second airline</option>
          {options
            .filter((airline) => airline.airline_code !== primary)
            .map((airline) => (
              <option key={airline.airline_code} value={airline.airline_code}>
                {airline.airline_name || airline.airline_code} ({airline.airline_code})
              </option>
            ))}
        </select>
      </label>

      {secondary && (
        <ComparisonTable
          key={secondary}
          primary={primary}
          secondary={secondary}
          reliability={reliability}
        />
      )}
    </Card>
  );
}