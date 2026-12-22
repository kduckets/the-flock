// Every bird is a set of proportions plus paint. Colours: back, belly, head, neck, wing (flight feathers), covert, tip, tail.
// paint(zone, p, c) may override body colour: p = { b: 0 tail→1 shoulder, n: 0→1 up the neck, up: -1..1, hx,hy,hz: head-local }.
export const SPECIES = [
  { id: 'goose', name: 'Canada goose', latin: 'Branta canadensis', size: 1.0, body: [1.0, 0.25], neck: [0.52, 0.085, 0.10], head: 0.125,
    beak: { type: 'bill', len: 0.17, w: 0.06, h: 0.055, c: ['#23211f'] }, wing: { span: 1.45, chord: 0.36, point: 0.8, slot: 0.25 }, tail: { n: 7, len: 0.28, spread: 0.7 },
    c: { back: '#7d6750', belly: '#d8c9b2', head: '#1d1b1a', neck: '#1d1b1a', wing: '#5a4a3b', covert: '#8b745b', tip: '#33291f', tail: '#1f1b18' }, legs: '#2a2622', flap: 1.0, voice: [330, 0.28, 'honk'],
    paint: (z, p) => z === 'head' && Math.abs(p.hx) > 0.35 && p.hy < 0.15 && p.hz > -0.35 && p.hz < 0.62 ? '#f4efe6' : z === 'body' && p.b < 0.16 ? '#f1ebdf' : null },
  { id: 'eagle', name: 'Bald eagle', latin: 'Haliaeetus leucocephalus', size: 1.18, body: [0.95, 0.24], neck: [0.13, 0.14, 0.03], head: 0.15,
    beak: { type: 'hook', len: 0.19, w: 0.06, h: 0.095, c: ['#f2b32c', '#e79a16'] }, wing: { span: 1.6, chord: 0.52, point: 0.35, slot: 0.75 }, tail: { n: 9, len: 0.42, spread: 0.95 },
    c: { back: '#4a3322', belly: '#3c2a1c', head: '#f7f4ec', neck: '#efe9dc', wing: '#3b2a1e', covert: '#5b4029', tip: '#21170f', tail: '#f5f1e8' }, legs: '#eeb02f', eye: '#f5d34a', flap: 0.72, voice: [1900, 0.5, 'screech'] },
  { id: 'macaw', name: 'Scarlet macaw', latin: 'Ara macao', size: 0.95, body: [0.86, 0.2], neck: [0.1, 0.15, 0.04], head: 0.165,
    beak: { type: 'hook', len: 0.2, w: 0.085, h: 0.15, c: ['#f3e7cf', '#cdb98f', '#2a2522'] }, wing: { span: 1.18, chord: 0.42, point: 0.6, slot: 0.35 }, tail: { n: 7, len: 1.05, spread: 0.24, taper: 0.62 },
    c: { back: '#d9241c', belly: '#e23020', head: '#e02a1e', neck: '#e02a1e', wing: '#1f56b8', covert: '#f6c21d', tip: '#123a86', tail: '#d3271c', arm: '#dc2a1f' }, legs: '#56504a', eye: '#f3e26a', flap: 1.15, voice: [820, 0.4, 'squawk'],
    paint: (z, p) => z === 'head' && Math.abs(p.hx) > 0.42 && p.hz > -0.15 && p.hy < 0.42 ? '#f8ede0' : z === 'body' && p.b < 0.14 ? '#4aa3dc' : null },
  { id: 'flamingo', name: 'Flamingo', latin: 'Phoenicopterus roseus', size: 1.1, body: [0.82, 0.2], neck: [0.95, 0.052, 0.02], head: 0.1,
    beak: { type: 'bent', len: 0.2, w: 0.045, h: 0.08, c: ['#f7c3c4', '#f39aa0', '#1f1a1c'] }, wing: { span: 1.35, chord: 0.38, point: 0.62, slot: 0.35 }, tail: { n: 7, len: 0.16, spread: 0.6 },
    c: { back: '#fbb3b4', belly: '#fcc9c6', head: '#fbb0b1', neck: '#fbb9b8', wing: '#26191c', covert: '#ee4f63', tip: '#171013', tail: '#fbb3b4', arm: '#f4707c' }, legs: '#f0808c', longLegs: 1.05, eye: '#f7e07a', flap: 1.0, voice: [420, 0.25, 'honk'] },
  { id: 'owl', name: 'Barn owl', latin: 'Tyto alba', size: 0.98, body: [0.76, 0.225], neck: [0.05, 0.19, 0.03], head: 0.205,
    beak: { type: 'hook', len: 0.085, w: 0.035, h: 0.06, c: ['#ecd9bd'] }, wing: { span: 1.32, chord: 0.5, point: 0.3, slot: 0.2 }, tail: { n: 9, len: 0.26, spread: 0.7 },
    c: { back: '#d9a55c', belly: '#fbf6ea', head: '#d7a55f', neck: '#dfb273', wing: '#e3b671', covert: '#c98f49', tip: '#f3e2bf', tail: '#ecc98d' }, legs: '#e8d7bd', bigEye: 1.35, flatFace: true, flap: 0.85, voice: [1300, 0.6, 'hiss'],
    paint: (z, p) => { if (z !== 'head') return null; const r = Math.hypot(p.hx * 0.92, p.hy * 0.95); return p.hz > 0.2 && r < 0.8 ? '#fffaf0' : p.hz > 0.02 && r < 0.98 ? '#a8733a' : null; } },
  { id: 'puffin', name: 'Atlantic puffin', latin: 'Fratercula arctica', size: 0.86, body: [0.74, 0.24], neck: [0.06, 0.17, 0.02], head: 0.18,
    beak: { type: 'puffin', len: 0.2, w: 0.055, h: 0.17, c: ['#4d6478', '#f3d774', '#ef5a24', '#ee4a1c'] }, wing: { span: 0.95, chord: 0.28, point: 0.85, slot: 0.05 }, tail: { n: 7, len: 0.15, spread: 0.7 },
    c: { back: '#17171b', belly: '#fbfaf5', head: '#17171b', neck: '#17171b', wing: '#1d1d22', covert: '#26262d', tip: '#101013', tail: '#17171b' }, legs: '#f4682a', flap: 1.7, voice: [170, 0.5, 'groan'],
    paint: (z, p) => z === 'head' && Math.abs(p.hx) > 0.3 && p.hy < 0.55 && p.hz > -0.45 ? '#f3f1ec' : null },
  { id: 'swan', name: 'Mute swan', latin: 'Cygnus olor', size: 1.2, body: [1.05, 0.27], neck: [0.8, 0.075, 0.06], head: 0.115,
    beak: { type: 'bill', len: 0.2, w: 0.06, h: 0.06, c: ['#1b1819', '#ef7a2c', '#ef7a2c', '#d9621c'] }, wing: { span: 1.55, chord: 0.44, point: 0.6, slot: 0.35 }, tail: { n: 7, len: 0.24, spread: 0.6 },
    c: { back: '#fbfaf6', belly: '#f3f1ea', head: '#fcf8ec', neck: '#fcfaf3', wing: '#f7f5ef', covert: '#ffffff', tip: '#e8e6df', tail: '#f8f6f0' }, legs: '#2b2827', flap: 0.85, voice: [260, 0.5, 'honk'] },
  { id: 'toucan', name: 'Keel-billed toucan', latin: 'Ramphastos sulfuratus', size: 0.94, body: [0.78, 0.2], neck: [0.08, 0.15, 0.04], head: 0.16,
    beak: { type: 'toucan', len: 0.5, w: 0.07, h: 0.15, c: ['#1a1a1c', '#8fce3c', '#7cc53a', '#f08a24', '#7cc53a', '#c3252b'] }, wing: { span: 1.0, chord: 0.36, point: 0.35, slot: 0.3 }, tail: { n: 7, len: 0.42, spread: 0.4 },
    c: { back: '#141416', belly: '#17171a', head: '#141416', neck: '#f9d92e', wing: '#18181b', covert: '#202126', tip: '#0e0e10', tail: '#141416' }, legs: '#5a8fc0', eye: '#79c14a', flap: 1.25, voice: [560, 0.16, 'croak'],
    paint: (z, p) => (z === 'neck' && p.up > 0.45) ? '#141416' : z === 'head' && p.hy < 0.2 && p.hz > -0.8 ? '#f9d92e' : z === 'body' && p.b > 0.82 && p.up < 0.1 ? '#f9d92e' : z === 'body' && p.b < 0.18 ? (p.up > 0 ? '#ffffff' : '#d42a2a') : null },
  { id: 'pelican', name: 'Brown pelican', latin: 'Pelecanus occidentalis', size: 1.22, body: [0.92, 0.25], neck: [0.2, 0.11, 0.12], head: 0.13,
    beak: { type: 'pouch', len: 0.62, w: 0.055, h: 0.06, c: ['#b9a583', '#d5b98a', '#e2a15e'] }, wing: { span: 1.65, chord: 0.44, point: 0.5, slot: 0.55 }, tail: { n: 7, len: 0.18, spread: 0.7 },
    c: { back: '#8e8479', belly: '#584a40', head: '#f8e6ae', neck: '#fbf3e2', wing: '#4a4139', covert: '#a59a8c', tip: '#2b2521', tail: '#7b7168' }, legs: '#2f2b29', eye: '#d9e6ee', flap: 0.7, voice: [150, 0.3, 'groan'] },
  { id: 'gull', name: 'Herring gull', latin: 'Larus argentatus', size: 0.98, body: [0.85, 0.2], neck: [0.1, 0.13, 0.03], head: 0.14,
    beak: { type: 'cone', len: 0.18, w: 0.04, h: 0.055, c: ['#f4c62f', '#f4c62f', '#f0b52a', '#e04a2a'] }, wing: { span: 1.45, chord: 0.3, point: 0.95, slot: 0.05 }, tail: { n: 9, len: 0.27, spread: 0.75 },
    c: { back: '#a9b6c2', belly: '#ffffff', head: '#ffffff', neck: '#ffffff', wing: '#a5b3c0', covert: '#b3bfca', tip: '#191b1f', tail: '#ffffff' }, legs: '#f0a7a7', eye: '#f6e9a0', flap: 0.9, voice: [980, 0.45, 'cry'] },
  { id: 'mallard', name: 'Mallard', latin: 'Anas platyrhynchos', size: 0.92, body: [0.88, 0.235], neck: [0.26, 0.1, 0.07], head: 0.145,
    beak: { type: 'bill', len: 0.2, w: 0.08, h: 0.05, c: ['#e8bf2c', '#edc93e'] }, wing: { span: 1.12, chord: 0.32, point: 0.8, slot: 0.1 }, tail: { n: 7, len: 0.2, spread: 0.6 },
    c: { back: '#9b8f82', belly: '#d9d5cc', head: '#0f6b46', neck: '#0f6b46', wing: '#7f7367', covert: '#a2968a', tip: '#564b42', tail: '#f3f0ea', bar: '#2c4fc4' }, legs: '#f08030', flap: 1.5, voice: [410, 0.17, 'honk'],
    paint: (z, p) => z === 'neck' && p.n < 0.32 ? '#fbfaf5' : z === 'body' && p.b > 0.72 ? '#6d3a24' : z === 'body' && p.b < 0.16 ? '#1c1b1c' : null },
  { id: 'cockatoo', name: 'Pink cockatoo', latin: 'Cacatua leadbeateri', size: 0.94, body: [0.76, 0.205], neck: [0.08, 0.155, 0.04], head: 0.17,
    beak: { type: 'hook', len: 0.13, w: 0.065, h: 0.11, c: ['#efe7da', '#d9cfc0'] }, wing: { span: 1.1, chord: 0.42, point: 0.4, slot: 0.3 }, tail: { n: 9, len: 0.36, spread: 0.6 }, crest: ['#fff7f2', '#f0564a', '#f7c948', '#fff7f2'],
    c: { back: '#fff6f2', belly: '#fbc3bd', head: '#fcd0c9', neck: '#fbbfb8', wing: '#fff3ee', covert: '#ffffff', tip: '#f8b2aa', tail: '#fff2ec' }, legs: '#8b8580', flap: 1.15, voice: [1100, 0.45, 'squawk'] },
  { id: 'hummingbird', name: 'Ruby-throated hummingbird', latin: 'Archilochus colubris', size: 0.7, body: [0.72, 0.17], neck: [0.06, 0.13, 0.05], head: 0.155,
    beak: { type: 'needle', len: 0.46, w: 0.018, h: 0.02, c: ['#1d1a1a'] }, wing: { span: 0.95, chord: 0.24, point: 0.95, slot: 0 }, tail: { n: 7, len: 0.32, spread: 0.6 },
    c: { back: '#1f9a5b', belly: '#eee9dc', head: '#23a563', neck: '#23a563', wing: '#4b4f58', covert: '#26a868', tip: '#2f323a', tail: '#1c4f3c' }, legs: '#2a2626', flap: 3.2, shine: true, voice: [3200, 0.12, 'chirp'],
    paint: (z, p) => (z === 'head' && p.hy < -0.05 && p.hz > -0.5) || (z === 'neck' && p.up < 0) ? '#d8133f' : null },
  { id: 'raven', name: 'Common raven', latin: 'Corvus corax', size: 1.04, body: [0.88, 0.21], neck: [0.1, 0.14, 0.03], head: 0.15,
    beak: { type: 'cone', len: 0.23, w: 0.05, h: 0.085, c: ['#1a1a1d'] }, wing: { span: 1.35, chord: 0.44, point: 0.45, slot: 0.7 }, tail: { n: 9, len: 0.42, spread: 0.7, taper: 0.25 },
    c: { back: '#24262f', belly: '#1c1d24', head: '#23252e', neck: '#24262f', wing: '#1d1f29', covert: '#2c3040', tip: '#13141a', tail: '#1b1c24' }, legs: '#1b1b1e', shine: true, flap: 0.9, voice: [240, 0.4, 'croak'] },
];
export const speciesById = id => SPECIES.find(s => s.id === id) || SPECIES[0];

// Dyes remap a species' own light and dark, so its markings survive.
export const PLUMAGES = [
  { id: 'natural', name: 'Natural', ramp: null, chip: null },
  { id: 'sunset', name: 'Sunset', ramp: ['#6b1f4d', '#ee5a3a', '#ffd489'] },
  { id: 'lagoon', name: 'Lagoon', ramp: ['#0c3a5b', '#1597a8', '#c6f5df'] },
  { id: 'orchid', name: 'Orchid', ramp: ['#3a1d66', '#b04ac4', '#ffd3ec'] },
  { id: 'moss', name: 'Moss', ramp: ['#243b1e', '#7a9e34', '#f0efb4'] },
  { id: 'midnight', name: 'Midnight', ramp: ['#0b1130', '#3048a0', '#b9d2ff'] },
  { id: 'marigold', name: 'Marigold', ramp: ['#6d3207', '#f5a30e', '#fff2b8'] },
  { id: 'rose', name: 'Rose', ramp: ['#7b1b36', '#f06a86', '#ffe3e2'] },
  { id: 'snow', name: 'Snow', ramp: ['#8fa6bd', '#dfe8f0', '#ffffff'] },
];

export const HATS = [
  ['none', 'No hat'], ['santa', 'Santa hat'], ['tophat', 'Top hat'], ['party', 'Party hat'], ['wizard', 'Wizard hat'], ['cowboy', 'Cowboy hat'],
  ['beanie', 'Bobble hat'], ['crown', 'Crown'], ['aviator', 'Flying goggles'], ['propeller', 'Propeller cap'], ['pirate', 'Pirate hat'],
  ['chef', 'Chef hat'], ['viking', 'Viking helmet'], ['flowers', 'Flower crown'], ['grad', 'Mortarboard'], ['halo', 'Halo'], ['headset', 'Headset'],
  ['redsox', 'Red Sox cap'], ['bruins', 'Bruins hat'], ['bowtie', 'Bowtie'], ['lobster', 'Lobster'], ['poop', 'Poop'], ['duck', 'Rubber duck'],
  ['plunger', 'Plunger'], ['cone', 'Traffic cone'], ['hotdog', 'Hot dog'], ['egg', 'Fried egg'], ['banana', 'Banana peel'], ['jester', 'Jester hat'], ['sombrero', 'Sombrero'],
].map(([id, name]) => ({ id, name }));
export const ONE_COLOR = ['none', 'crown', 'chef', 'halo', 'redsox', 'bruins', 'lobster', 'poop', 'duck', 'cone', 'hotdog', 'egg', 'banana']; // these ignore the hat colour
export const HAT_COLORS = ['#e4572e', '#f4b62c', '#2a9d74', '#2f6fd6', '#7d4cc2', '#ef7fa8', '#f7f3ea', '#26262e'];

/** Calls a player can give their bird. `voice` is what audio.js plays; the first keeps whatever the species really sounds like. */
export const CALLS = [
  { id: 'own', name: 'Its own' },
  { id: 'caw', name: 'Caw', voice: [0, 0, 'caw'] },
  { id: 'quack', name: 'Quack', voice: [0, 0, 'quack'] },
  { id: 'honk', name: 'Honk', voice: [330, 0.28, 'honk'] },
  { id: 'hoot', name: 'Hoot', voice: [0, 0, 'hoot'] },
  { id: 'tweet', name: 'Tweet', voice: [0, 0, 'tweet'] },
  { id: 'cuckoo', name: 'Cuckoo', voice: [0, 0, 'cuckoo'] },
  { id: 'screech', name: 'Screech', voice: [1900, 0.5, 'screech'] },
  { id: 'squawk', name: 'Squawk', voice: [820, 0.4, 'squawk'] },
  { id: 'rooster', name: 'Cock-a-doodle-doo', voice: [0, 0, 'rooster'] },
];
export const voiceOf = look => CALLS.find(c => c.id === look.call)?.voice || speciesById(look.species).voice;
