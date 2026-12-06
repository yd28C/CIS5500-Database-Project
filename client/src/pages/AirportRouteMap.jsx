import React from "react";
import { divIcon, latLngBounds } from "leaflet";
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
  const rows = (routes || []).filter((row) => row.origin_code === origin);
  if (!rows.length) return null;
  const mapped = rows.filter((row) => coordinates[row.destination_code]);
  if (!start || !mapped.length) {
    return <p className="caption">Map coordinates are unavailable for these routes.</p>;
  }

  const names = new Map(airports.map((airport) => [airport.airport_code, airport.city]));
  const bounds = latLngBounds([start, ...mapped.map((row) => coordinates[row.destination_code])]);
  return (
    <div className="airport-route-map">
      <MapContainer bounds={bounds} boundsOptions={{ padding: [35, 35], maxZoom: 7 }}
        minZoom={1} maxZoom={9} scrollWheelZoom={false}
        aria-label={`Busiest routes from ${origin}`}>
        <GeoJSON data={land} interactive={false}
          style={{ color: "#aec0c7", weight: 1, fillColor: "#faf9f3", fillOpacity: 1 }} />
        <GeoJSON data={states} interactive={false}
          style={{ color: "#c7cecc", weight: 1, fill: false }} />
        {mapped.map((row) => {
          const code = row.destination_code;
          const end = coordinates[code];
          return (
            <React.Fragment key={code}>
              <Polyline positions={[start, end]} interactive={false}
                pathOptions={{ color: "#3974c4", weight: 2, opacity: 0.8 }} />
              <Marker position={end} icon={destinationPin} title={`View route to ${code}`}>
                <Tooltip direction="top" offset={[0, -6]}>{code}</Tooltip>
                <Popup>
                  <strong>{origin} → {code}</strong><br />
                  {names.get(code) && <>{names.get(code)}<br /></>}
                  {number(row.number_of_flights)} flights
                </Popup>
              </Marker>
            </React.Fragment>
          );
        })}
        <Marker position={start} icon={originPin} title={`Origin ${origin}`}>
          <Tooltip permanent direction="right" offset={[8, 0]}>{origin}</Tooltip>
        </Marker>
      </MapContainer>
      <small className="route-map-source">
        Airport coordinates: OurAirports · Boundaries: Natural Earth
        {mapped.length < rows.length && ` · Coordinates available for ${mapped.length} of ${rows.length} routes`}
      </small>
    </div>
  );
}
