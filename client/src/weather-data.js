export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const WEATHER_METRICS = {
  precipitation: { label: 'Precipitation', field: 'precipitation_inches', coverage: 'precipitation_days', unit: 'in', type: 'bar' },
  snowfall: { label: 'Snowfall', field: 'snowfall_inches', coverage: 'snowfall_days', unit: 'in', type: 'bar' },
  temperature: { label: 'Temperature extremes', field: 'monthly_max_temp_f', coverage: 'tmax_days', unit: '°F', type: 'line' },
};
export const FLIGHT_METRICS = {
  delay: { label: 'Departure delay rate', field: 'out_delay_rate', denominator: 'departures_with_delay_data', numerator: 'delayed_departures', unit: '%', type: 'line' },
  cancellation: { label: 'Departure cancellation rate', field: 'cancellation_rate', denominator: 'total_departures', numerator: 'cancelled_departures', unit: '%', type: 'line' },
};

const numericFields = [
  'monthly_max_temp_f', 'monthly_min_temp_f', 'precipitation_inches', 'snowfall_inches',
  'tmax_days', 'tmin_days', 'precipitation_days', 'snowfall_days', 'total_departures',
  'departures_with_delay_data', 'delayed_departures', 'cancelled_departures',
  'out_delay_rate', 'cancellation_rate',
];

export function numeric(value) {
  if (value == null || value === '' || typeof value === 'boolean') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

// Keep calendar positions even when an API month is absent. Missing records are
// unknown, not zero; Q10 itself supplies explicit zeros for observed empty groups.
export function prepareMonths(data, year) {
  const rows = Array.isArray(data) ? data : [];
  return MONTHS.map((label, index) => {
    const source = rows.find(row => Number(row.month) === index + 1);
    const result = {
      ...source,
      month: index + 1,
      label,
      name: MONTH_NAMES[index],
      present: Boolean(source),
      days_in_month: numeric(source?.days_in_month) ?? new Date(Date.UTC(Number(year), index + 1, 0)).getUTCDate(),
    };
    numericFields.forEach(field => { result[field] = numeric(source?.[field]); });
    return result;
  });
}

export function observationComplete(row, coverageField) {
  return row?.days_in_month > 0 && row[coverageField] === row.days_in_month;
}

export function observationLabel(row, coverageField) {
  const days = row?.[coverageField];
  return days == null ? 'Observation coverage unavailable' : `${days}/${row.days_in_month} observation days`;
}

export function flightValue(row, metric) {
  const definition = FLIGHT_METRICS[metric];
  if (!row || !definition) return null;
  if (definition.denominator && !(row[definition.denominator] > 0)) return null;
  return numeric(row[definition.field]);
}

export function extremeMonths(rows, field, direction, eligible = () => true) {
  const candidates = rows.filter(row => numeric(row[field]) != null && eligible(row));
  if (!candidates.length) return null;
  const value = Math[direction === 'min' ? 'min' : 'max'](...candidates.map(row => Number(row[field])));
  return { value, months: candidates.filter(row => Number(row[field]) === value), eligibleCount: candidates.length };
}

export function yearlyInsights(rows) {
  return {
    delay: extremeMonths(rows, 'out_delay_rate', 'min', row => row.departures_with_delay_data > 0),
    cancellation: extremeMonths(rows, 'cancellation_rate', 'max', row => row.total_departures > 0),
    precipitation: extremeMonths(rows, 'precipitation_inches', 'max', row => observationComplete(row, 'precipitation_days')),
  };
}

// The annual rate is calculated from counts, not an average of rounded monthly rates.
export function annualRate(rows, metric) {
  const definition = FLIGHT_METRICS[metric];
  if (!definition?.denominator) return null;
  let numerator = 0;
  let denominator = 0;
  rows.forEach(row => {
    if (numeric(row[definition.numerator]) != null && row[definition.denominator] > 0) {
      numerator += Number(row[definition.numerator]);
      denominator += Number(row[definition.denominator]);
    }
  });
  return denominator > 0 ? 100 * numerator / denominator : null;
}

export function weatherSeries(metric) {
  if (metric === 'temperature') return [
    { field: 'monthly_max_temp_f', label: 'Monthly high', coverage: 'tmax_days', className: 'wx-high' },
    { field: 'monthly_min_temp_f', label: 'Monthly low', coverage: 'tmin_days', className: 'wx-low' },
  ];
  return [{ ...WEATHER_METRICS[metric], className: 'wx-water' }];
}

export function chartScale(values, { zero = true, integer = false } = {}) {
  const available = values.map(numeric).filter(value => value != null);
  let low = available.length ? Math.min(...available) : 0;
  let high = available.length ? Math.max(...available) : 1;
  if (zero) { low = Math.min(0, low); high = Math.max(0, high); }
  if (low === high) {
    if (zero && low === 0) high = 1;
    else { low -= 5; high += 5; }
  }
  const roughStep = (high - low) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const factor = [1, 2, 2.5, 5, 10].find(value => value * magnitude >= roughStep) ?? 10;
  const step = Math.max(integer ? 1 : 0, factor * magnitude);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => Number((min + index * step).toPrecision(12)));
  return { min, max, ticks };
}

// A null month ends a segment; the next valid month must not bridge the gap.
export function lineSegments(rows, getValue, x, y) {
  const segments = [];
  let current = [];
  rows.forEach(row => {
    const value = numeric(getValue(row));
    if (value == null) {
      if (current.length) segments.push(current);
      current = [];
    } else current.push([x(row.month), y(value)]);
  });
  if (current.length) segments.push(current);
  return segments;
}
