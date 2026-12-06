import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  WEATHER_METRICS, FLIGHT_METRICS, numeric, prepareMonths,
  observationComplete, observationLabel, flightValue, yearlyInsights, annualRate,
  weatherSeries, chartScale, lineSegments,
} from './weather-data';
import './airport-weather.css';

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const count = value => numeric(value) == null ? '—' : formatter.format(Number(value));
const valueWithUnit = (value, unit) => numeric(value) == null ? '—' : `${count(value)}${unit === '%' ? '%' : ` ${unit}`}`;

function usePlotWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const element = ref.current;
    const measure = () => setWidth(Math.max(240, element.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function ObservationValue({ row, field, coverage, unit }) {
  const partial = numeric(row?.[field]) != null && !observationComplete(row, coverage);
  return <span title={observationLabel(row, coverage)}>{valueWithUnit(row?.[field], unit)}{partial ? ' *' : ''}</span>;
}

function Insight({ label, result, unit, empty, onSelect }) {
  const names = result?.months.map(row => row.label) ?? [];
  const monthLabel = names.length <= 3 ? names.join(', ') : `${names.length} months tied`;
  return (
    <button type="button" className="wx-insight" disabled={!result} onClick={() => onSelect(result.months[0].month)}>
      <span className="wx-insight-label">{label}</span>
      <strong>{result ? valueWithUnit(result.value, unit) : '—'}</strong>
      <span className="wx-insight-month" title={names.join(', ')}>{result ? monthLabel : empty}</span>
      {result && <small>Across {result.eligibleCount} eligible months{names.length > 1 ? ' · tied result' : ''} <span aria-hidden="true">↗</span></small>}
    </button>
  );
}

function MonthlyPlot({ rows, kind, metric, focusMonth, onHover, onSelect }) {
  const [ref, width] = usePlotWidth();
  const titleId = useId();
  const weather = kind === 'weather';
  const definition = weather ? WEATHER_METRICS[metric] : FLIGHT_METRICS[metric];
  const series = weather ? weatherSeries(metric) : [{ field: definition.field, label: definition.label, className: 'wx-flight' }];
  const getValue = (row, item) => weather ? row[item.field] : flightValue(row, metric);
  const baseline = weather ? null : annualRate(rows, metric);
  const values = rows.flatMap(row => series.map(item => getValue(row, item)));
  if (baseline != null) values.push(baseline);
  const scale = chartScale(values, { zero: !(weather && metric === 'temperature') });
  const height = 225, left = width < 400 ? 51 : 62, right = 20, top = 26, bottom = 34;
  const innerWidth = width - left - right, innerHeight = height - top - bottom;
  const step = innerWidth / 12;
  const x = month => left + (month - 0.5) * step;
  const y = value => top + innerHeight * (1 - (value - scale.min) / (scale.max - scale.min));
  const tickEvery = width < 380 ? 3 : width < 620 ? 2 : 1;
  const hasValues = values.some(value => numeric(value) != null);
  return (
    <section className="wx-chart" aria-label={definition.label}>
      <div className="wx-chart-heading">
        <h3>{definition.label}</h3>
        {weather && metric === 'temperature' ? <div className="wx-legend"><span><i className="wx-high" /> Monthly high</span><span><i className="wx-low" /> Monthly low</span></div>
          : baseline != null ? <span className="wx-baseline-label">Year's recorded baseline: {valueWithUnit(baseline, '%')}</span> : null}
      </div>
      <div ref={ref} className="wx-plot" onMouseLeave={() => onHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-labelledby={titleId}>
          <title id={titleId}>{definition.label} by month. Use the month buttons to select a month and read its exact values.</title>
          <text className="wx-axis-unit" x={left} y="14">{definition.unit === '%' ? '%' : definition.unit === 'in' ? 'inches' : definition.unit}</text>
          {scale.ticks.map(tick => <g key={tick}><line className="wx-gridline" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} /><text className="wx-axis-label" x={left - 10} y={y(tick) + 4} textAnchor="end">{count(tick)}</text></g>)}
          {focusMonth != null && <rect className="wx-month-highlight" x={x(focusMonth) - step / 2} y={top} width={step} height={innerHeight} />}
          {baseline != null && <line className="wx-baseline" x1={left} x2={width - right} y1={y(baseline)} y2={y(baseline)} />}
          {series.map(item => <g key={item.field} className={item.className}>
            {definition.type === 'line' && lineSegments(rows, row => getValue(row, item), x, y).map((segment, index) => <polyline key={index} className="wx-series-line" points={segment.map(point => point.join(',')).join(' ')} fill="none" />)}
            {rows.map(row => {
              const value = getValue(row, item);
              if (numeric(value) == null) return null;
              const partial = weather && !observationComplete(row, item.coverage);
              const common = { className: partial ? 'wx-mark wx-partial' : 'wx-mark' };
              return definition.type === 'bar'
                ? <rect key={row.month} {...common} x={x(row.month) - step * 0.28} width={step * 0.56} y={value === 0 ? y(0) - 1 : y(value)} height={value === 0 ? 2 : Math.max(0, y(0) - y(value))} rx="3" />
                : <circle key={row.month} {...common} cx={x(row.month)} cy={y(value)} r={row.month === focusMonth ? 5 : 3.5} />;
            })}
          </g>)}
          {rows.map(row => <g key={row.month}>
            {(row.month - 1) % tickEvery === 0 && <text className={`wx-axis-label ${row.month === focusMonth ? 'wx-axis-active' : ''}`} x={x(row.month)} y={height - 10} textAnchor="middle">{row.label}</text>}
            <rect className="wx-hit-area" x={x(row.month) - step / 2} y={top} width={step} height={innerHeight} onMouseEnter={() => onHover(row.month)} onClick={() => onSelect(row.month)} aria-hidden="true">
              <title>{row.name}: {series.map(item => `${item.label}: ${valueWithUnit(getValue(row, item), definition.unit)}${weather ? `; ${observationLabel(row, item.coverage)}` : ''}`).join(' · ')}</title>
            </rect>
          </g>)}
          {!hasValues && <text className="wx-no-data" x={left + innerWidth / 2} y={top + innerHeight / 2} textAnchor="middle">{weather ? 'No weather observations' : 'No flight measurements'}</text>}
        </svg>
      </div>
      {weather && <p className="wx-chart-note">{metric === 'temperature' ? 'Monthly temperature extremes, not monthly averages.' : 'Totals cover observed days.'} Faded markers indicate incomplete observations; missing values leave gaps.</p>}
    </section>
  );
}

function MonthPicker({ rows, selected, onSelect }) {
  return <div className="wx-month-picker" role="group" aria-label="Select a month">{rows.map(row => <button type="button" key={row.month} aria-pressed={selected === row.month} onClick={() => onSelect(row.month)}>{row.label}</button>)}</div>;
}

function MonthWeather({ row, year }) {
  return <section className="wx-month-weather" aria-label={`${row.name} ${year} weather`}>
    <h3>{row.name} {year}</h3>
    <dl className="wx-weather-stats">
      <div><dt>Highest temperature</dt><dd><ObservationValue row={row} field="monthly_max_temp_f" coverage="tmax_days" unit="°F" /></dd></div>
      <div><dt>Lowest temperature</dt><dd><ObservationValue row={row} field="monthly_min_temp_f" coverage="tmin_days" unit="°F" /></dd></div>
      <div><dt>Total snowfall</dt><dd><ObservationValue row={row} field="snowfall_inches" coverage="snowfall_days" unit="in" /></dd></div>
      <div><dt>Total precipitation</dt><dd><ObservationValue row={row} field="precipitation_inches" coverage="precipitation_days" unit="in" /></dd></div>
    </dl>
  </section>;
}

function MonthlyData({ rows }) {
  return <section className="wx-data-table" aria-label="All twelve months">
    <div className="wx-table-scroll">
      <table className="wx-table">
        <caption className="wx-sr-only">Monthly weather and departure rates for all twelve months</caption>
        <thead><tr><th>Month</th><th>Monthly high</th><th>Monthly low</th><th>Precipitation</th><th>Snowfall</th><th>Departure delay rate</th><th>Departure cancellation rate</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.month}>
          <th scope="row">{row.label}</th>
          <td><ObservationValue row={row} field="monthly_max_temp_f" coverage="tmax_days" unit="°F" /></td>
          <td><ObservationValue row={row} field="monthly_min_temp_f" coverage="tmin_days" unit="°F" /></td>
          <td><ObservationValue row={row} field="precipitation_inches" coverage="precipitation_days" unit="in" /></td>
          <td><ObservationValue row={row} field="snowfall_inches" coverage="snowfall_days" unit="in" /></td>
          <td>{valueWithUnit(flightValue(row, 'delay'), '%')}</td>
          <td>{valueWithUnit(flightValue(row, 'cancellation'), '%')}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="wx-chart-note">— = unavailable; 0 = a reported zero. * = incomplete weather observations.</p>
  </section>;
}

export default function AirportWeather({ data, airportCode, year }) {
  const rows = useMemo(() => prepareMonths(data, year), [data, year]);
  const insights = useMemo(() => yearlyInsights(rows), [rows]);
  const [view, setView] = useState('trends');
  const [weatherMetric, setWeatherMetric] = useState('precipitation');
  const [flightMetric, setFlightMetric] = useState('delay');
  const [selectedMonth, setSelectedMonth] = useState(1);
  const [hoverMonth, setHoverMonth] = useState(null);
  const focusMonth = hoverMonth ?? selectedMonth;
  const selectMonth = month => {
    setSelectedMonth(month);
    setHoverMonth(null);
  };
  const selectInsight = (month, type) => {
    selectMonth(month);
    setView('trends');
    if (type === 'precipitation') setWeatherMetric('precipitation');
    else setFlightMetric(type);
  };
  if (!data?.length) return <p className="status">No monthly data available for this airport.</p>;
  return <div className="weather-explorer">
    <p className="wx-intro">Explore {airportCode}'s monthly weather and departure performance in {year}.</p>
    <div className="wx-insights">
      <Insight label="Lowest departure delay rate" result={insights.delay} unit="%" empty="No measured departures" onSelect={month => selectInsight(month, 'delay')} />
      <Insight label="Highest cancellation rate" result={insights.cancellation} unit="%" empty="No scheduled departures" onSelect={month => selectInsight(month, 'cancellation')} />
      <Insight label="Wettest month" result={insights.precipitation} unit="in" empty="No complete precipitation months" onSelect={month => selectInsight(month, 'precipitation')} />
    </div>
    <div className="wx-view-switch" role="group" aria-label="Weather explorer view">
      {[['trends', 'Monthly trends'], ['data', 'Monthly data']].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setHoverMonth(null); }}>{label}</button>)}
    </div>
    {view === 'data' ? <MonthlyData rows={rows} /> : <>
      <div className="wx-controls">
        <label><span>Weather measure</span><select value={weatherMetric} onChange={event => { setWeatherMetric(event.target.value); setHoverMonth(null); }}>{Object.entries(WEATHER_METRICS).map(([key, definition]) => <option key={key} value={key}>{definition.label}</option>)}</select></label>
        <label><span>Flight measure</span><select value={flightMetric} onChange={event => { setFlightMetric(event.target.value); setHoverMonth(null); }}>{Object.entries(FLIGHT_METRICS).map(([key, definition]) => <option key={key} value={key}>{definition.label}</option>)}</select></label>
      </div>
      <div className="wx-trend-charts">
        <MonthlyPlot rows={rows} kind="weather" metric={weatherMetric} focusMonth={focusMonth} onHover={setHoverMonth} onSelect={selectMonth} />
        <MonthlyPlot rows={rows} kind="flight" metric={flightMetric} focusMonth={focusMonth} onHover={setHoverMonth} onSelect={selectMonth} />
      </div>
      <p className="wx-chart-note">Hover to preview. Select a month to keep it selected.</p>
      <MonthPicker rows={rows} selected={selectedMonth} onSelect={selectMonth} />
      <MonthWeather row={rows[focusMonth - 1]} year={year} />
    </>}
  </div>;
}
