// Where the map comes from. Browsers fetch it straight from the people who publish it, so it costs our server no bandwidth.
// The server can fetch the same things, and does when a publisher cannot be reached. On localhost it always does, from its cache.
const DIRECT = {
  height: (z, x, y) => `https://${(x + y) % 2 ? 's3.amazonaws.com/elevation-tiles-prod' : 'elevation-tiles-prod.s3.amazonaws.com'}/terrarium/${z}/${x}/${y}.png`, // two names for one place, as browsers only make six connections to each
  photo: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
};
export const LOCAL = location.hostname === 'localhost'; const misses = {};
/** Run `direct`, or `backup` if that fails. After a few failures in a row, go straight to the backup for a while. */
export async function either(kind, direct, backup) {
  const m = misses[kind] ||= { n: 0, until: 0 }; if (LOCAL || performance.now() < m.until) return backup();
  try { const r = await direct(AbortSignal.timeout?.(9000)); m.n = 0; return r; } catch (e) { if (++m.n >= 4) { m.n = 0; m.until = performance.now() + 60000; console.warn('map source', kind, e.message); } return backup(); }
}
const blob = async (url, signal) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); };
export const tile = (kind, z, x, y) => either(kind, s => blob(DIRECT[kind](z, x, y), s), () => blob(`/tiles/${kind}/${z}/${x}/${y}`));
