// Shared by browser and server: how world units map onto the real Earth.
export const INNER = 12288; // world units across the detailed area
export const mercX = lon => (lon + 180) / 360;
export const mercY = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const mapZoom = lat => Math.cos(lat * Math.PI / 180) < 0.5 ? 11 : 12;
/** Metres per world unit. */
export const metres = (lat, z = mapZoom(lat)) => 40075016.7 * Math.cos(lat * Math.PI / 180) / 2 ** z * 8 / INNER;
export const TILE = INNER / 8;     // world units across one map tile; the map only ever moves by whole tiles
export const latOf = my => Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI;
const span = p => 8 / 2 ** (p.z ?? mapZoom(p.lat)) / INNER; // fraction of the world map per unit
export const toWorld = (place, lat, lon) => { const k = span(place); return { x: (mercX(lon) - mercX(place.lon)) / k, z: (mercY(lat) - mercY(place.lat)) / k }; };
export const toMerc = (place, x, z) => { const k = span(place); return { mx: mercX(place.lon) + x * k, my: mercY(place.lat) + z * k, k }; };
/** Latitude and longitude of a point in a flock's coordinates. */
export const toEarth = (place, x, z) => { const { mx, my } = toMerc(place, x, z); return { lat: latOf(my), lon: (((mx % 1) + 1) % 1) * 360 - 180 }; };
