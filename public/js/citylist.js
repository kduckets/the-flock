// How 3D buildings look around the world, and which spots have a hand-made model instead. Shared by browser and server.
export const CITY_ZOOM = 14, CITY_VERSION = 5; // raise the version when what is left out of the map changes
/** Hidden characters, each found in one part of the world only. The farther from the listed places, the more they are worth. Their models are in eggs.js. */
export const EGGS = [
  { kind: 'lobster', name: 'Larry the Lobstah', type: 'wicked good shot', lat: 42.27855, lon: -70.875, pts: 2500, az: 200 },
  { kind: 'mime', name: 'Pierre the Mime', type: 'he had nothing to say about it', lat: 48.83901, lon: 2.20729, pts: 2500, az: 60 },
  { kind: 'mummy', name: 'The Mummy on Vacation', type: 'that will take some unwrapping', lat: 29.79305, lon: 31.18886, pts: 2500, az: 20 },
  { kind: 'dropbear', name: 'The Drop Bear', type: 'for once, something dropped on him', lat: -33.66762, lon: 151.19542, pts: 3000, az: 170 },
  { kind: 'kiwi', name: 'Bruce the Giant Kiwi', type: 'he never saw a bird do that before', lat: -44.75731, lon: 168.01602, pts: 3000, az: 330 },
  { kind: 'llama', name: 'Llama del Rey', type: 'no prob-llama', lat: -13.28, lon: -72.45114, pts: 3000, az: 320 },
  { kind: 'capybara', name: 'Chill Capybara', type: 'still completely relaxed', lat: -22.985, lon: -43.41343, pts: 2500, az: 90 },
  { kind: 'tanuki', name: 'The Tanuki', type: 'he will put it on his tab', lat: 35.47093, lon: 138.62, pts: 3000, az: 120 },
  { kind: 'puffin', name: 'Puffin in a Sweater', type: 'dry clean only', lat: 64.85027, lon: -23.04542, pts: 3000, az: 300 },
  { kind: 'camel', name: 'Cool Camel', type: 'right on the sunglasses', lat: 25.05793, lon: 55.41886, pts: 3000, az: 310 },
  { kind: 'penguin', name: 'Sir Reginald Penguin', type: 'how terribly rude', lat: -54.32601, lon: -36.34886, pts: 3500, az: 310 },
  { kind: 'yak', name: 'Yakety Yak', type: "don't talk back", lat: 27.89708, lon: 86.81741, pts: 3500, az: 50 },
  { kind: 'prospector', name: 'Prospector Pete', type: 'that is not gold', lat: 36.22277, lon: -112.26398, pts: 3000, az: 130 },
  { kind: 'jerseydevil', name: 'The Jersey Devil', type: 'deep in the Pine Barrens', lat: 39.75, lon: -74.55, pts: 5000, az: 30 },
  { kind: 'mothman', name: 'Mothman', type: 'of Point Pleasant, West Virginia', lat: 38.92555, lon: -82.07771, pts: 5500, az: 180 },
  { kind: 'alien', name: 'The Roswell Visitor', type: 'he comes in peace, or did', lat: 33.54809, lon: -104.74657, pts: 5000, az: 180 },
  { kind: 'haggis', name: 'The Wild Haggis', type: 'of the Scottish Highlands', lat: 57.08249, lon: -3.65343, pts: 5500, az: 180 },
  { kind: 'vampire', name: 'Count Batula', type: 'of Transylvania', lat: 45.5292, lon: 25.36229, pts: 5500, az: 180 },
  { kind: 'moose', name: 'Sergeant Moose', type: 'that is a very polite sorry', lat: 51.45285, lon: -116.19657, pts: 5000, az: 180 },
  { kind: 'fennec', name: 'Fennec of the Sahara', type: 'all ears', lat: 21.11012, lon: -11.40458, pts: 7000, az: 180 },
  { kind: 'deathworm', name: 'The Mongolian Death Worm', type: 'straight down the hatch', lat: 43.76421, lon: 102.29657, pts: 7500, az: 180 },
  { kind: 'mokele', name: 'Mokele-mbembe', type: 'last seen in the Congo', lat: 1.37144, lon: 17.14084, pts: 7500, az: 180 },
  { kind: 'lemur', name: 'King of the Lemurs', type: 'of Madagascar', lat: -18.7065, lon: 44.75687, pts: 7000, az: 180 },
  { kind: 'tortoise', name: 'Turbo the Tortoise', type: 'fastest in the Galápagos', lat: -0.63741, lon: -90.38343, pts: 7000, az: 180 },
  { kind: 'komodo', name: 'Chef Komodo', type: 'of Komodo Island', lat: -8.55868, lon: 119.46831, pts: 7000, az: 180 },
  { kind: 'mammoth', name: 'The Last Mammoth', type: 'of Wrangel Island', lat: 71.20737, lon: 179.18627, pts: 9000, az: 180 },
  { kind: 'polarbear', name: 'Gelato Bear', type: 'extra topping', lat: 78.19719, lon: 15.99542, pts: 8000, az: 180 },
  { kind: 'postman', name: 'The Loneliest Postman', type: 'on the most remote island with people on it', lat: -37.066, lon: -12.315, pts: 9500, az: 180 },
  { kind: 'castaway', name: 'The Castaway of Point Nemo', type: 'farther from land than anyone', lat: -48.88, lon: -123.39, pts: 9900, az: 180 },
];
import { ACTS, ACT_POINTS } from './actlist.js';
/** Phish on stage at the great outdoor venues of the United States. `az` is the way the stage faces, up the hill to the crowd. The model is in phish.js. */
export const PHISH = [
  { id: 'gorge', at: 'The Gorge', type: 'mid-jam, and they never stopped', lat: 47.10099, lon: -119.99538, pts: 4900, az: 165 },
  { id: 'redrocks', at: 'Red Rocks', type: 'the rocks have heard worse', lat: 39.66539, lon: -105.2054, pts: 4900, az: 270, look: 'rocks' },
  { id: 'bowl', at: 'the Hollywood Bowl', type: 'that note was not in the setlist', lat: 34.1129, lon: -118.3388, pts: 3900, az: 220, look: 'bowl' },
  { id: 'alpine', at: 'Alpine Valley', type: 'right in the middle of set two', lat: 42.73824, lon: -88.43403, pts: 3900, az: 325 },
  { id: 'dicks', at: "Dick's Sporting Goods Park", type: 'a Labor Day tradition', lat: 39.80545, lon: -104.89192, pts: 3900, az: 0, look: 'stadium' },
  { id: 'deercreek', at: 'Deer Creek', type: 'worth the drive through the corn', lat: 40.00441, lon: -85.92844, pts: 3500, az: 290 },
  { id: 'spac', at: 'SPAC', type: 'the lawn saw everything', lat: 43.05426, lon: -73.80633, pts: 3500, az: 95 },
  { id: 'merriweather', at: 'Merriweather', type: 'they worked it into the jam', lat: 39.20884, lon: -76.86251, pts: 3500, az: 40 },
  { id: 'shoreline', at: 'Shoreline', type: 'the encore just got longer', lat: 37.42686, lon: -122.08061, pts: 3000, az: 317 },
  { id: 'jonesbeach', at: 'Jones Beach', type: 'the gulls get blamed for it', lat: 40.60121, lon: -73.50271, pts: 3000, az: 320 },
  { id: 'greatwoods', at: 'Great Woods', type: 'the tapers got all of that', lat: 41.99244, lon: -71.21961, pts: 3000, az: 135 },
];
/** Landmarks a plain block would ruin. `reach` = metres from the middle that count as hitting a wide one. `clear` = metres of map buildings to leave out around each. */
export const MODELS = [
  ...EGGS.map(({ kind, lat, lon, az }) => ({ kind, lat, lon, az, clear: 40, egg: true })),
  ...PHISH.map(({ lat, lon, az, look }) => ({ kind: 'phish', lat, lon, az, look, clear: 210 })),
  ...ACTS.map(({ id, lat, lon, az, level }) => ({ kind: 'act', act: id, lat, lon, az, level, clear: 215, ahead: 90 })), // ahead: the clearing reaches out over the crowd
  { kind: 'liberty', lat: 40.68925, lon: -74.0445, clear: 75 },
  { kind: 'eiffel', reach: 60, lat: 48.85837, lon: 2.29448, clear: 80 },
  { kind: 'christ', lat: -22.95171, lon: -43.21215, clear: 260, landmark: /^Christ the Redeemer/ }, // on the summit as the elevation data has it
  { kind: 'pyramid', lat: 29.97919, lon: 31.13421, clear: 125, base: 230, height: 139 },
  { kind: 'pyramid', lat: 29.97605, lon: 31.13079, clear: 125, base: 215, height: 136, cap: true },
  { kind: 'pyramid', lat: 29.97253, lon: 31.12826, clear: 65, base: 104, height: 62 },
  // `az` is the bearing the front faces, or the line a bridge follows. Bridges are `span` metres between towers and count as hit anywhere along `half`.
  { kind: 'opera', reach: 108, lat: -33.85677, lon: 151.21521, clear: 105, az: 14, landmark: /^Sydney Opera House/ },
  { kind: 'harbourbridge', lat: -33.85222, lon: 151.21062, clear: 45, az: 27.4, half: 330, landmark: /^Sydney Harbour Bridge/ },
  { kind: 'tokyotower', lat: 35.65865, lon: 139.74543, clear: 75, az: 34, landmark: /^Tokyo Tower/ },
  { kind: 'suspension', lat: 37.8199, lon: -122.4785, clear: 40, az: 174.7, half: 960, span: 1280, side: 343, deck: 70, tower: 227, wide: 27, colour: '#c8432b', landmark: /^Golden Gate Bridge/ },
  { kind: 'suspension', lat: 40.70606, lon: -73.99686, clear: 40, az: 133, half: 500, span: 486, side: 284, deck: 41, tower: 84, wide: 26, colour: '#8b8074', stone: true, landmark: /^Brooklyn Bridge/ },
  { kind: 'towerbridge', lat: 51.50553, lon: -0.07539, clear: 50, az: 23, half: 125, landmark: /^Tower Bridge/ },
  { kind: 'taj', reach: 75, lat: 27.17501, lon: 78.04208, clear: 68, az: 180, landmark: /^Taj Mahal/ },
  { kind: 'pisa', lat: 43.72305, lon: 10.39639, clear: 14, az: 180, landmark: /^Leaning Tower of Pisa/ },
  { kind: 'colosseum', reach: 112, lat: 41.89018, lon: 12.49231, clear: 80, az: 115, landmark: /^Colosseum/ },
  { kind: 'stonehenge', lat: 51.17888, lon: -1.8262, clear: 60, az: 50, landmark: /^Stonehenge/ },
  { kind: 'needle', lat: 47.6205, lon: -122.34932, clear: 45, az: 0, landmark: /^Space Needle/ },
  { kind: 'cntower', lat: 43.64257, lon: -79.38708, clear: 45, az: 17, landmark: /^CN Tower/ },
  { kind: 'arch', reach: 100, lat: 38.62456, lon: -90.185, clear: 115, az: 17.6, landmark: /^Gateway Arch/ },
  { kind: 'fenway', reach: 85, lat: 42.3465, lon: -71.0972, clear: 118, az: 180, landmark: /^Fenway Park$/ },
  { kind: 'santa', lat: 79.72145, lon: -75.74365, clear: 40, az: 302 }, // hides somewhere new each round, see santaSpot
  { kind: 'rudolph', lat: 79.714097, lon: -75.886703, clear: 40, az: 302 }, // the map cannot reach 90 north, so the "North Pole" is on the ice of Ellesmere Island
  { kind: 'northpole', lat: 79.753665, lon: -75.965668, clear: 40, az: 302 }, // the pole and the cabin, near the start. Everyone else is scattered
  { kind: 'candy', lat: 79.749, lon: -75.99, clear: 10, az: 300, look: 0 },
  { kind: 'candy', lat: 79.7585, lon: -76.005, clear: 10, az: 150, look: 1 },
  { kind: 'candy', lat: 79.76, lon: -75.915, clear: 10, az: 220, look: 2 },
  { kind: 'candy', lat: 79.7462, lon: -75.925, clear: 10, az: 20, look: 3 },
  { kind: 'candy', lat: 79.7715, lon: -75.96, clear: 10, az: 200, look: 4 },
  { kind: 'candy', lat: 79.756, lon: -76.115, clear: 10, az: 90, look: 5 },
  { kind: 'candy', lat: 79.735, lon: -76.035, clear: 10, az: 340, look: 6 },
  { kind: 'candy', lat: 79.747, lon: -75.79, clear: 10, az: 280, look: 7 },
  { kind: 'candy', lat: 79.778, lon: -75.88, clear: 10, az: 215, look: 8 },
  { kind: 'candy', lat: 79.77, lon: -76.105, clear: 10, az: 130, look: 9 },
  { kind: 'sleigh', lat: 79.744093, lon: -75.846649, clear: 30, az: 250 },
  { kind: 'snowman', lat: 79.742666, lon: -76.078964, clear: 10, az: 320 },
  { kind: 'elf', lat: 79.725534, lon: -76.151062, clear: 10, az: 215, look: 'snow' },
  { kind: 'elf', lat: 79.765465, lon: -75.85466, clear: 10, az: 302, look: 'gift' },
  { kind: 'elf', lat: 79.779689, lon: -76.030899, clear: 10, az: 330, look: 'cane' },
  { kind: 'elf', lat: 79.749796, lon: -76.199127, clear: 10, az: 290, look: 'train' },
  { kind: 'harrisons', lat: 42.68003, lon: -71.12442, clear: 17, az: 240 },
  { kind: 'obelisk', lat: 38.88948, lon: -77.03524, clear: 25, az: 0, landmark: /^Washington Monument/ },
  { kind: 'sagrada', reach: 48, lat: 41.4036, lon: 2.17436, clear: 62, az: 135, name: 'Sagrada Família', landmark: /Sagrada Fam|Expiatory Church of the Holy Family/ },
  { kind: 'basil', lat: 55.75251, lon: 37.62307, clear: 42, az: 60, landmark: /^(St\.|Saint) Basil/ },
  { kind: 'burj', reach: 45, lat: 25.1412, lon: 55.18555, clear: 70, az: 140, name: 'Burj Al Arab', landmark: /Burj Al Arab/ },
];
/** Santa's hiding places: hollows with hills around them, a good flight from the North Pole pin. Each round he is in one of them. */
const HIDEOUTS = [[79.72145, -75.74365], [79.82669, -76.25635], [79.82669, -76], [79.67848, -75.88785], [79.71573, -76.28839], [79.75285, -75.51935], [79.8182, -76.44861], [79.67561, -76.3685]];
export const santaSpot = start => { const [lat, lon] = HIDEOUTS[Math.floor((start || 0) / 7) % HIDEOUTS.length]; return { lat, lon }; };
/** Local places with their own fixed points. `secret` ones have no beam or radar dot, and no label until you are close. `shy` ones are on the radar, but have no beam and only a short-range label. `big` ones (hills, parks) are easier to hit. */
export const LOCALS = [
  ...EGGS.map(({ kind, name, type, lat, lon, pts }) => ({ id: 'egg-' + kind, name, type, lat, lon, pts, secret: true })),
  ...PHISH.map(({ id, at, type, lat, lon, pts }) => ({ id: 'phish-' + id, name: 'Phish at ' + at, type, lat, lon, pts, reach: 24 })),
  ...ACTS.map(({ id, who, at, type, lat, lon }) => ({ id: 'act-' + id, name: `${who} at ${at}`, type, lat, lon, pts: ACT_POINTS, reach: 16 })),
  { id: 'local-garrison', name: 'Garrison', type: 'local legend', lat: 42.40431, lon: -71.13124, pts: 9900 },
  { id: 'local-harrisons', name: "Harrison's Roast Beef", type: 'roast beef shop', lat: 42.68003, lon: -71.12442, pts: 420000 },
  { id: 'local-santa', name: 'Santa', type: 'right on the red hat', lat: 79.72145, lon: -75.74365, pts: 1000000, secret: true },
  { id: 'local-rudolph', name: 'Rudolph', type: 'right on the shiny nose', lat: 79.714097, lon: -75.886703, pts: 5000, shy: true },
  { id: 'local-snowman', name: 'Snowman', type: 'carrot and all', lat: 79.742666, lon: -76.078964, pts: 1000, shy: true },
  { id: 'local-jingle', name: 'Jingle the Elf', type: 'busy building a snowman', lat: 79.725534, lon: -76.151062, pts: 1000, shy: true },
  { id: 'local-pepper', name: 'Pepper the Elf', type: 'wrapping up', lat: 79.765465, lon: -75.85466, pts: 1000, shy: true },
  { id: 'local-minty', name: 'Minty the Elf', type: 'on candy cane duty', lat: 79.779689, lon: -76.030899, pts: 1000, shy: true },
  { id: 'local-twinkle', name: 'Twinkle the Elf', type: 'testing the toys', lat: 79.749796, lon: -76.199127, pts: 1000, shy: true },
  { id: 'local-sleigh', name: 'Dasher and Dancer', type: 'parked by the sleigh', lat: 79.744093, lon: -75.846649, pts: 1000, shy: true },
  { id: 'local-florabama', name: 'Flora-Bama', type: 'beach bar on the state line', lat: 30.28112, lon: -87.51802, pts: 5000 },
  { id: 'local-weirhill', name: 'Weir Hill', type: 'hill', lat: 42.6936, lon: -71.1042, pts: 420, big: true },
];
/** How far a point is from a landmark; bridges are measured from the nearest point along them. */
export const apart = (l, x, z) => { let dx = x - l.x, dz = z - l.z; if (l.half) { const s = Math.sin(l.az * Math.PI / 180), c = -Math.cos(l.az * Math.PI / 180), k = Math.max(-l.half, Math.min(l.half, dx * s + dz * c)); dx -= s * k; dz -= c * k; } return Math.hypot(dx, dz); };
const BRICK = [[150, 84, 66], [168, 108, 84], [126, 74, 60], [186, 150, 118], [201, 178, 146], [170, 160, 146], [142, 122, 104], [190, 182, 168]];
/** Local wall colours, a roof colour for low buildings (or null for a flat grey one), and whether houses have pitched roofs. */
const STYLES = {
  white: { wall: [[236, 234, 226], [232, 228, 216], [235, 235, 232], [226, 214, 190], [234, 230, 222]], roof: [226, 224, 216], pitched: false },
  brick: { wall: BRICK, roof: null, pitched: true },
  suburb: { wall: [...BRICK, [224, 220, 210], [206, 210, 212], [196, 186, 160], [156, 170, 182], [226, 222, 214]], roof: [104, 98, 96], pitched: true },
  nordic: { wall: [[150, 48, 40], [138, 44, 38], [226, 222, 212], [206, 158, 72], [230, 228, 222], [112, 122, 118]], roof: [84, 80, 80], pitched: true },
  europe: { wall: [[198, 183, 154], [191, 168, 133], [204, 193, 174], [184, 156, 126], [195, 188, 176], [176, 158, 139]], roof: [176, 98, 68], pitched: true },
  alpine: { wall: [[120, 82, 54], [142, 98, 64], [228, 220, 204], [104, 72, 50], [216, 200, 172]], roof: [96, 88, 84], pitched: true },
  desert: { wall: [[214, 188, 146], [204, 174, 132], [222, 202, 166], [190, 160, 122], [228, 214, 186]], roof: [206, 184, 148], pitched: false },
  asia: { wall: [[212, 208, 198], [188, 186, 180], [222, 212, 194], [170, 160, 148], [200, 204, 206], [180, 150, 126]], roof: [98, 104, 116], pitched: true },
  bright: { wall: [[232, 206, 150], [222, 156, 126], [170, 200, 196], [236, 228, 210], [210, 140, 110], [196, 206, 168], [226, 214, 190]], roof: [178, 110, 80], pitched: false },
};
const BOXES = [ // south, north, west, east: the first that fits wins
  [36.0, 37.7, 24.3, 25.9, 'white'], [45.6, 47.6, 6.8, 13.5, 'alpine'], [57, 82, -52, 32, 'nordic'], [49.8, 61, -11, 2, 'brick'], [50.6, 53.7, 2, 7.2, 'brick'], [35.5, 57, -10, 40, 'europe'], [12, 37.5, -18, 62, 'desert'],
  [24.5, 84, -170, -50, 'suburb'], [-60, 24.5, -120, -30, 'bright'], [18.5, 23, -161, -154, 'suburb'], [-50, -8, 110, 180, 'suburb'], [-12, 55, 60, 150, 'asia'], [-36, 12, -20, 52, 'bright'] ];
export const styleAt = (lat, lon) => STYLES[BOXES.find(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e)?.[4] || 'europe'];
