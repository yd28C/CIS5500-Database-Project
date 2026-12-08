import React, { useState } from 'react';
import { useData, money, number, pct } from '../api';
import { Status, Card, Title, Select } from '../components';
import AirportInput from '../AirportInput';

const bookingWindows = ['1-3 days', '4-7 days', '8-14 days', '15-29 days', '30-60 days'];

function Bars({ data }) {
  if (!data?.length) return <p className="status">No fare trends available.</p>;
  const max = Math.max(...data.map(d => Number(d.avg_price)), 1);
  const prices = new Map(data.map(row => [row.booking_window, row.avg_price]));
  return <div className="bars">{bookingWindows.map(window => {
    const price = prices.get(window);
    return <div className="bar-column" key={window}>
      <b>{price == null ? 'No data' : money(price)}</b>
      <div className="bar-track">
        {price != null && <div className="bar" style={{ height: `${Number(price) / max * 100}%` }} />}
      </div>
      <span>{window}</span>
    </div>;
  })}</div>;
}

function RoutePerformance({ origin, destination }) {
  const params = new URLSearchParams({ origin, destination });
  const state = useData(`/routes/reliability?${params}`);

  return (
    <Card className="route-performance">
      <div className="section-heading">
        <div>
          <h2>Airline performance</h2>
          <p>{origin} → {destination} · All 2025 flights</p>
        </div>
      </div>

      <Status state={state}>
        {state.data?.length ? (
            <div className="table-scroll">
              <table aria-label="Airline performance on this route">
                <thead>
                  <tr>
                    <th>Airline</th>
                    <th>Scheduled flights</th>
                    <th>Departure delay rate</th>
                    <th>Arrival delay rate</th>
                    <th>Cancellation rate</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.map(row => (
                    <tr key={row.airline_code}>
                      <td>{row.airline_name}</td>
                      <td>{number(row.total_flights)}</td>
                      <td>{pct(row.out_delay_rate)}</td>
                      <td>{pct(row.in_delay_rate)}</td>
                      <td>{pct(row.cancellation_rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        ) : (
          <p className="status">No 2025 flights recorded for this route.</p>
        )}
      </Status>
    </Card>
  );
}

function flightTime(value) {
  if (value == null) return '—';
  const hhmm = String(value).padStart(4, '0');
  return `${hhmm.slice(0, 2)}:${hhmm.slice(2)}`;
}

const ticketTypes = {
  any: 'Any ticket',
  basic: 'Basic economy',
  refundable: 'Refundable',
};

function FareReference({ flight }) {
  if (!flight.quote_count) return 'No matching fares';
  const fareTypes = [
    flight.has_basic_economy && ticketTypes.basic,
    flight.has_refundable && ticketTypes.refundable,
  ].filter(Boolean);

  return <>
    {fareTypes.length > 0 && <><small>{fareTypes.join(' · ')}</small><br /></>}
    <b className="price">{money(flight.median_fare)} median</b><br />
    <small>{money(flight.min_fare)}–{money(flight.max_fare)}</small>
  </>;
}

function TimeFilter({ label, value, onChange }) {
  return (
    <div className="flight-time-filter">
      <label><span>{label}</span><input type="time" lang="en-US" value={value} onChange={event => onChange(event.target.value)} /></label>
      {value && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange('')}>Clear</button>}
    </div>
  );
}

export default function Flights() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const localTomorrow = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');
  const years = ['2026', '2027'];
  const defaultDate = years.includes(localTomorrow.slice(0, 4)) ? localTomorrow : '2027-12-31';
  const [origin, setOrigin] = useState('PHL');
  const [destination, setDestination] = useState('LAX');
  const [date, setDate] = useState(defaultDate);
  const [departureStart, setDepartureStart] = useState('');
  const [departureEnd, setDepartureEnd] = useState('');
  const [ticketType, setTicketType] = useState('any');
  const [sort, setSort] = useState('departure');
  const [submittedRoute, setSubmittedRoute] = useState(null);
  const invalidTimeRange = departureStart && departureEnd && departureStart >= departureEnd;
  let search = null;
  if (submittedRoute && !invalidTimeRange) {
    const params = new URLSearchParams({
      origin: submittedRoute.origin,
      destination: submittedRoute.destination,
      date: submittedRoute.referenceDate,
      ticketType,
    });
    if (departureStart) params.set('departureStart', departureStart);
    if (departureEnd) params.set('departureEnd', departureEnd);
    search = `/flights/search?${params}`;
  }
  const airports = useData('/flights/airports');
  const results = useData(search);
  const trendsParams = submittedRoute && new URLSearchParams({
    origin: submittedRoute.origin,
    destination: submittedRoute.destination,
    date: submittedRoute.referenceDate,
  });
  const trends = useData(trendsParams ? `/flights/booking-trends?${trendsParams}` : null);
  const departures = (airports.data || []).filter(airport => airport.has_departures);
  const arrivals = (airports.data || []).filter(airport => airport.has_arrivals);
  const canSwap = departures.some(airport => airport.airport_code === destination)
    && arrivals.some(airport => airport.airport_code === origin);
  const [year, month, day] = date.split('-');
  const twoDigits = value => String(value).padStart(2, '0');
  const daysInMonth = nextMonth => new Date(2025, Number(nextMonth), 0).getDate();
  function changeDate(nextYear, nextMonth, nextDay) {
    setDate(`${nextYear}-${nextMonth}-${twoDigits(Math.min(Number(nextDay), daysInMonth(nextMonth)))}`);
  }
  const rows = [...(results.data || [])].sort((a, b) => {
    if (sort === 'price') return (a.median_fare ?? Infinity) - (b.median_fare ?? Infinity);
    if (sort === 'duration') return (a.scheduled_elapsed_min ?? Infinity) - (b.scheduled_elapsed_min ?? Infinity);
    return (a.scheduled_dep_hhmm ?? Infinity) - (b.scheduled_dep_hhmm ?? Infinity);
  });
  function submit(e) {
    e.preventDefault();
    if (invalidTimeRange || origin === destination
        || !departures.some(airport => airport.airport_code === origin)
        || !arrivals.some(airport => airport.airport_code === destination)) return;
    const referenceDate = `2025${date.slice(4)}`;
    setSubmittedRoute({ origin, destination, date, referenceDate });
  }
  return <>
    <Title title="Find flights" description="Compare flight times, reliability and price history." />
    <Card className="search-card">
      <div className="section-heading"><div><h2>Where are you headed?</h2></div></div>
      <form id="flight-search" className="search-grid" onSubmit={submit}>
        <AirportInput label="From" airports={departures} value={origin} onChange={setOrigin} browseAll />
        <button type="button" className="swap" aria-label="Swap airports"
          disabled={!canSwap} onClick={() => {setOrigin(destination); setDestination(origin);}}> ⇄
        </button>
        <AirportInput label="To" airports={arrivals} value={destination} onChange={setDestination} browseAll />
        <fieldset className="travel-date">
          <legend>Travel date</legend>
          <div>
            <select aria-label="Travel year" value={year} onChange={e => changeDate(e.target.value, month, day)}>
              {years.map(value => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Travel month" value={month} onChange={e => changeDate(year, e.target.value, day)}>
              {Array.from({ length: 12 }, (_, index) => twoDigits(index + 1)).map(value => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Travel day" value={day} onChange={e => changeDate(year, month, e.target.value)}>
              {Array.from({ length: daysInMonth(month) }, (_, index) => twoDigits(index + 1)).map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
        </fieldset>
        <button className="primary" disabled={!airports.data?.length || origin === destination || invalidTimeRange}>Search flights</button>
      </form>
      {origin && origin === destination && <p role="alert" className="caption error">Choose different departure and arrival airports.</p>}
      <Status state={airports} />
    </Card>
    <div className="flight-layout">
      <Card>
        <div className="section-heading"><div><h2>Flight results</h2>
          {!submittedRoute && <p>Choose your route and travel date to begin.</p>}
          {search && results.data && <p aria-live="polite">{rows.length} flights found.</p>}
          <p>{submittedRoute
            ? `Travel date ${submittedRoute.date}. Historical date ${submittedRoute.referenceDate}.`
            : 'Based on 2025 data.'}</p>
        </div><span className="section-icon">✈</span></div>
        <div className="filters">
          <TimeFilter label="Departure from" value={departureStart} onChange={setDepartureStart} />
          <TimeFilter label="Departure before" value={departureEnd} onChange={setDepartureEnd} />
          <Select label="Ticket type" value={ticketType} onChange={setTicketType}>
            {Object.entries(ticketTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Select label="Sort by" value={sort} onChange={setSort}><option value="departure">Departure time</option><option value="duration">Shortest duration</option><option value="price">2022 median fare</option></Select>
          <span className="filter-note">Departure times use the origin’s local time.</span>
          {invalidTimeRange && <span role="alert" className="filter-note error">Departure from must be earlier than Departure before.</span>}
        </div>
        {search && <Status state={results}>{rows.length ? <><div className="table-scroll"><table><thead><tr><th>2025 flight</th><th>Departure</th><th>Arrival</th><th>Duration</th><th>Departure delay / cancel</th><th>2022 fare reference</th></tr></thead><tbody>{rows.map(r => <tr key={r.operation_id}><td><b>{r.airline_name || r.airline_code}</b><br />{r.airline_code} {r.flight_number}</td><td>{flightTime(r.scheduled_dep_hhmm)}</td><td>{flightTime(r.scheduled_arr_hhmm)}</td><td>{r.scheduled_elapsed_min == null ? '—' : `${r.scheduled_elapsed_min} min`}</td><td>{pct(r.out_delay_rate)} / {pct(r.cancellation_rate)}<br /><small>{number(r.monthly_flights)} flights</small></td><td><FareReference flight={r} /></td></tr>)}</tbody></table></div><p className="caption">Delay (15+ minutes) and cancellation rates cover the same route, airline and flight number in the historical month. Fare references use 2022 quotes for the same route, airline code and month/day, within 60 minutes of scheduled departure.</p></> : <p className="status">No flights found for this search.</p>}</Status>}
      </Card>
      <div className="flight-sidebar">
      <Card><div className="section-heading"><div><h2>Ticket price trends</h2><p>Average fare by days before departure.</p>
        <p>{submittedRoute
          ? `Travel date ${submittedRoute.date}. Historical date 2022${submittedRoute.referenceDate.slice(4)}.`
          : 'Based on 2022 data.'}</p>
      </div><span className="section-icon">↗</span></div>{submittedRoute && <Status state={trends}><Bars data={trends.data} /></Status>}</Card>
        {submittedRoute && (
          <RoutePerformance
            key={`${submittedRoute.origin}-${submittedRoute.destination}`}
            origin={submittedRoute.origin}
            destination={submittedRoute.destination}
          />
        )}
      </div>
    </div>
  </>;
}
