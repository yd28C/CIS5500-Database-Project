import React, { useEffect, useId, useRef, useState } from 'react';
import './airport-input.css';

export function location(airport) {
  const city = airport.city || '';
  if (!airport.state || city.endsWith(`, ${airport.state}`)) return city;
  return [city, airport.state].filter(Boolean).join(', ');
}

function airportLabel(airport) {
  return [airport.airport_code, location(airport)].filter(Boolean).join(' · ');
}

function normalize(text) {
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function matchRank(airport, term) {
  const code = normalize(airport.airport_code);
  if (code === term) return 0;
  if (code.startsWith(term)) return 1;
  const city = normalize(location(airport));
  if (city.startsWith(term)) return 2;
  if (city.includes(term) || code.includes(term)) return 3;
  return 4;
}

export default function AirportInput({ label, airports, value, onChange, browseAll = false }) {
  const id = useId();
  const input = useRef(null);
  const [draft, setDraft] = useState(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = airports.find(a => a.airport_code === value);
  const text = draft ?? (selected ? airportLabel(selected) : value);
  const term = normalize(draft ?? '');
  const matches = open ? airports
    .map(airport => ({ airport, rank: matchRank(airport, term) }))
    .filter(item => item.rank < 4)
    .sort((a, b) => a.rank - b.rank || a.airport.airport_code.localeCompare(b.airport.airport_code))
    .slice(0, browseAll ? airports.length : 10)
    .map(item => item.airport) : [];

  useEffect(() => {
    input.current.setCustomValidity(text && !value ? 'Choose an airport from the suggestions.' : '');
  }, [text, value]);

  function edit(next) {
    setDraft(next);
    setOpen(true);
    setActive(-1);
    const typed = normalize(next);
    const exactCode = airports.find(a => normalize(a.airport_code) === typed);
    const cities = typed ? airports.filter(a => {
      const city = normalize(a.city || '').replace(/, [a-z]{2}$/, '');
      return city === typed || normalize(location(a)) === typed;
    }) : [];
    onChange(exactCode?.airport_code || (cities.length === 1 ? cities[0].airport_code : ''));
  }
  function choose(airport) {
    onChange(airport.airport_code);
    setDraft(null);
    setOpen(false);
    setActive(-1);
  }

  function keyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
      setActive(event.key === 'ArrowDown' ? (open ? Math.min(active + 1, matches.length - 1) : 0) : Math.max(0, active - 1));
    } else if (event.key === 'Enter' && open) {
      const match = matches[active] || (matches.length === 1 ? matches[0] : null);
      if (match) {
        event.preventDefault();
        choose(match);
      }
    }
  }
 useEffect(() => {
    if (open && active >= 0) document.getElementById(id + '-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [id, open, active]);

  return <div className="airport-input">
    <label htmlFor={id}><span>{label}</span></label>
    <input id={id} ref={input} role="combobox" required autoComplete="off"
      aria-autocomplete="list" aria-expanded={open} aria-controls={id + '-list'}
      aria-activedescendant={open && matches[active] ? id + '-' + active : undefined}
      placeholder="City or airport code" value={text}
      onFocus={e => { e.target.select(); setOpen(true); }}
      onClick={() => setOpen(true)}
      onBlur={() => { setOpen(false); setActive(-1); if (value) setDraft(null); }}
      onChange={e => edit(e.target.value)} onKeyDown={keyDown} />
    <div className="airport-popup" hidden={!open}>
      <ul id={id + '-list'} role="listbox" aria-label={label + ' airport suggestions'}>
        {matches.map((a, i) => <li key={a.airport_code} id={id + '-' + i} role="option"
          aria-selected={active === i} onMouseDown={e => e.preventDefault()}
          onClick={() => choose(a)}>{airportLabel(a)}</li>)}
      </ul>
      {!matches.length && <p role="status">No matching airports</p>}
    </div>
  </div>;
}
