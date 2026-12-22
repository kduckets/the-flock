// Shared by browser and server: how world units map onto the real Earth.
export const INNER = 12288; // world units across the detailed area
export const mercX = lon => (lon + 180) / 360;
export const mercY = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const mapZoom = lat => Math.cos(lat * Math.PI / 180) < 0.5 ? 11 : 12;
/** Metres per world unit. */
export const metres = lat => 40075016.7 * Math.cos(lat * Math.PI / 180) / 2 ** mapZoom(lat) * 8 / INNER;
const span = lat => 8 / 2 ** mapZoom(lat) / INNER; // fraction of the world map per unit
export const toWorld = (place, lat, lon) => { const k = span(place.lat); return { x: (mercX(lon) - mercX(place.lon)) / k, z: (mercY(lat) - mercY(place.lat)) / k }; };
export const toMerc = (place, x, z) => { const k = span(place.lat); return { mx: mercX(place.lon) + x * k, my: mercY(place.lat) + z * k, k }; };
