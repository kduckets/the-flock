// How 3D buildings look around the world, and which spots have a hand-made model instead. Shared by browser and server.
export const CITY_ZOOM = 14;
/** Landmarks a plain block would ruin. `clear` = metres of map buildings to leave out around each. */
export const MODELS = [
  { kind: 'liberty', lat: 40.68925, lon: -74.0445, clear: 75 },
  { kind: 'eiffel', lat: 48.85837, lon: 2.29448, clear: 80 },
  { kind: 'christ', lat: -22.95171, lon: -43.21215, clear: 260, landmark: /^Christ the Redeemer/ }, // on the summit as the elevation data has it
  { kind: 'pyramid', lat: 29.97919, lon: 31.13421, clear: 125, base: 230, height: 139 },
  { kind: 'pyramid', lat: 29.97605, lon: 31.13079, clear: 125, base: 215, height: 136, cap: true },
  { kind: 'pyramid', lat: 29.97253, lon: 31.12826, clear: 65, base: 104, height: 62 },
];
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
