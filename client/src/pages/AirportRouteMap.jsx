import React from "react";
import { divIcon, latLng, latLngBounds } from "leaflet";
import { GeoJSON, MapContainer, Marker, Polyline, Popup, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import coordinates from "../data/airport-coordinates.json";
import land from "../data/route-map-world.json";
import states from "../data/route-map-states.json";
import { number } from "../api";
import "./airport-route-map.css";

function pin(kind) {
  return divIcon({
    className: `route-map-pin route-map-pin-${kind}`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -8],
  });
}
const originPin = pin("origin");
const destinationPin = pin("destination");

export default function AirportRouteMap({ origin, routes, airports = [] }) {
  const start = coordinates[origin];
  const mapped = routes.filter((row) => coordinates[row.destination_code]);
  if (!start || !mapped.length) {
    return <p className="caption">Map coordinates are unavailable for these routes.</p>;
  }

  const names = new Map(airports.map((airport) => [airport.airport_code, airport.city]));
  // Keep Pacific routes such as HNL–GUM together across the date line.
  const destinations = mapped.map((row) => {
    const [lat, lon] = coordinates[row.destination_code];
    const offset = 360 * Math.round((start[1] - lon) / 360);
    return { row, position: [lat, lon + offset], offset };
  });
  const worldOffsets = new Set([0, ...destinations.map(({ offset }) => offset)]);
  const bounds = latLngBounds([start, ...destinations.map(({ position }) => position)]);
  return (
    <div className="airport-route-map">
      <MapContainer bounds={bounds} boundsOptions={{ padding: [35, 35], maxZoom: 7 }}
        minZoom={1} maxZoom={9} scrollWheelZoom={false}
        aria-label={`Nonstop destinations from ${origin}`}>
        {Array.from(worldOffsets, (offset) => {
          const toLatLng = ([lon, lat]) => latLng(lat, lon + offset);
          return (
            <React.Fragment key={offset}>
              <GeoJSON data={land} interactive={false} coordsToLatLng={toLatLng}
                style={{ color: "#aec0c7", weight: 1, fillColor: "#faf9f3", fillOpacity: 1 }} />
              <GeoJSON data={states} interactive={false} coordsToLatLng={toLatLng}
                style={{ color: "#c7cecc", weight: 1, fill: false }} />
            </React.Fragment>
          );
        })}
        {destinations.map(({ row, position }) => {
          const code = row.destination_code;
          return (
            <React.Fragment key={code}>
              <Polyline positions={[start, position]} interactive={false}
                pathOptions={{ color: "#3974c4", weight: 1.5, opacity: 0.5 }} />
              <Marker position={position} icon={destinationPin} title={`View route to ${code}`}>
                <Tooltip direction="top" offset={[0, -6]}>{code}</Tooltip>
                <Popup>
                  <strong>{origin} → {code}</strong><br />
                  {names.get(code) && <>{names.get(code)}<br /></>}
                  {number(row.number_of_flights)} scheduled departures
                </Popup>
              </Marker>
            </React.Fragment>
          );
        })}
        <Marker position={start} icon={originPin} zIndexOffset={1000} title={`Origin ${origin}`}>
          <Tooltip permanent direction="right" offset={[8, 0]}>{origin}</Tooltip>
        </Marker>
      </MapContainer>
      <small className="route-map-source">
        Airport coordinates: OurAirports · Boundaries: Natural Earth
        {mapped.length < routes.length && ` · Coordinates available for ${mapped.length} of ${routes.length} routes`}
      </small>
    </div>
  );
}
