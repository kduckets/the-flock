import { buildMap, sharpPhoto, widePhoto, globePhoto } from './mapdata.js';
onmessage = async ({ data: { id, job, args } }) => {
  try {
    const r = job === 'map' ? await buildMap(args, () => postMessage({ id, tick: 1 })) : job === 'wide' ? await widePhoto(args) : job === 'globe' ? await globePhoto(args) : await sharpPhoto(args);
    postMessage({ id, r }, job === 'map' ? [r.a.out.buffer, r.a.surf.buffer, r.a.snow.buffer, r.b.out.buffer, r.b.surf.buffer, ...[r.p0, r.p1].flat(), r.m0, r.m1] : [r].flat());
  } catch (e) { postMessage({ id, err: e.message }); }
};
