// The rules of the game, shared by browser and server. Tune points here.
export const COOLDOWN = 5;           // seconds between drops
export const GOAL = 10000;           // the first to reach this wins the round and picks where the next one is
export const GRAVITY = 14;           // how fast it falls, in units per second squared

// Cooler tricks multiply more. `time` must match tricks.js.
export const TRICK_BONUS = {
  rollL: { name: 'Barrel roll', mult: 1.5, time: 0.8 }, rollR: { name: 'Barrel roll', mult: 1.5, time: 0.8 },
  frontflip: { name: 'Front flip', mult: 2, time: 0.9 }, backflip: { name: 'Backflip', mult: 2, time: 0.95 },
  helicopter: { name: 'Helicopter', mult: 2.5, time: 1.35 }, corkscrew: { name: 'Corkscrew', mult: 3, time: 1.6 },
  uturn: { name: 'U-turn', mult: 2.5, time: 1.5 }, loop: { name: 'Loop the loop', mult: 3.5, time: 2.1 }, rodeo: { name: 'Rodeo flip', mult: 4, time: 1.3 },
};
export const CHAIN_BONUS = 0.5, CHAIN_MAX = 2; // extra per trick already landed in the same run

export const HIT_MAX = 9900; // the most one hit can bring, tricks and all, so nobody wins in one. Only targets worth GOAL by themselves (Harrison's and Santa) go past it
/** What a hit is worth once tricks are counted. */
export const worth = (h, mult = 1) => { const p = Math.max(1, Math.round(h.pts * mult)); return h.kind === 'lucky' ? Math.min(LUCKY_MAX, p) : h.pts >= GOAL ? p : Math.min(HIT_MAX, p); };
/** Fame is how many Wikipedia languages write about a landmark: the Statue of Liberty has about 160. */
/** The very famous are eased off above 3,000, so the best of them come out around 8,500. */
export const ease = pts => pts <= 3000 ? pts : 3000 + (pts - 3000) * 0.46;
export const famePoints = links => Math.min(10000, Math.round((80 + 3 * links ** 1.55) / 10) * 10);

// Ordinary things on the map: [points, what to call an unnamed one]. Keys are OpenMapTiles subclass, then class.
export const THINGS = {
  fast_food: [15, 'a fast food place'], restaurant: [20, 'a restaurant'], cafe: [20, 'a café'], bar: [25, 'a bar'], pub: [25, 'a pub'], bakery: [30, 'a bakery'], ice_cream: [120, 'an ice cream shop'],
  parking: [10, 'a car park'], bicycle_parking: [10, 'a bike rack'], bus_stop: [20, 'a bus stop'], subway_entrance: [30, 'a subway entrance'], atm: [15, 'a cash machine'], bank: [25, 'a bank'], fuel: [20, 'a petrol station'], charging_station: [30, 'a car charger'],
  waste_basket: [40, 'a bin. Tidy.'], recycling: [45, 'a recycling point'], toilets: [150, 'a public toilet. So close.'], post_box: [60, 'a post box'], telephone: [90, 'a phone box'], drinking_water: [110, 'a drinking fountain. Oh no.'], bench: [15, 'a bench'], gate: [10, 'a gate'], lift_gate: [15, 'a barrier'], bollard: [12, 'a bollard'],
  hotel: [30, 'a hotel'], hostel: [35, 'a hostel'], guest_house: [35, 'a guest house'], hairdresser: [45, 'a hair salon'], laundry: [70, 'a laundrette'], dry_cleaning: [90, 'a dry cleaner'], clothes: [30, 'a clothes shop'], jewelry: [60, 'a jeweller'], supermarket: [20, 'a supermarket'], car: [70, 'a car dealership'], car_wash: [200, 'a car wash. Cruel.'], car_repair: [35, 'a garage'],
  school: [40, 'a school'], kindergarten: [40, 'a nursery'], college: [70, 'a college'], university: [80, 'a university'], library: [80, 'a library'], police: [160, 'a police station'], fire_station: [140, 'a fire station'], prison: [220, 'a prison'], townhall: [180, 'the town hall'], courthouse: [200, 'a courthouse'], diplomatic: [260, 'an embassy. An incident.'],
  playground: [70, 'a playground'], garden: [35, 'a garden'], park: [40, 'a park'], swimming_pool: [130, 'a swimming pool'], pitch: [40, 'a sports pitch'], golf: [100, 'a golf course'], golf_course: [100, 'a golf course'], stadium: [350, 'a stadium'], sports_centre: [60, 'a sports centre'], picnic_site: [140, 'a picnic'], camp_site: [110, 'a campsite'], dog_park: [120, 'a dog park'],
  statue: [450, 'a statue'], artwork: [280, 'a piece of public art'], monument: [420, 'a monument'], fountain: [220, 'a fountain'], museum: [260, 'a museum'], gallery: [90, 'an art gallery'], attraction: [240, 'a tourist attraction'], viewpoint: [150, 'a viewpoint'], castle: [480, 'a castle'], ruins: [260, 'some ruins'], archaeological_site: [280, 'an ancient site'], windmill: [380, 'a windmill'], lighthouse: [550, 'a lighthouse'],
  theatre: [130, 'a theatre'], cinema: [110, 'a cinema'], zoo: [450, 'a zoo'], aquarium: [450, 'an aquarium'], theme_park: [450, 'a theme park'], casino: [160, 'a casino'], nightclub: [90, 'a nightclub'], christian: [80, 'a church'], station: [130, 'a train station'], ferry_terminal: [170, 'a ferry terminal'], alpine_hut: [280, 'a mountain hut'], shelter: [90, 'a shelter'], guidepost: [110, 'a signpost'], board: [80, 'an information board'], mountain_peak: [240, 'a mountain top'], aerodrome_label: [300, 'an airfield'], shop: [22, 'a shop'], office: [20, 'an office'], lodging: [30, 'somewhere to stay'], attraction_other: [200, 'an attraction'],
};
export const CHAINS = /mcdonald|burger king|subway|starbucks|kfc|dunkin|wendy|taco bell|domino|pizza hut|7-eleven|costa|pret a manger|chipotle|five guys|papa john|popeyes|jimmy john|tim hortons/i;

// What the ground is when nothing in particular was hit.
export const GROUND = { sea: [5, 'open water'], lake: [15, 'a lake'], river: [20, 'a river'], snow: [20, 'fresh snow'], rock: [10, 'a rock'], wood: [12, 'a tree'], grass: [8, 'some grass'], farm: [15, 'a farm field'], road: [18, 'the road'], roof: [25, 'a rooftop'], sand: [25, 'the beach'], land: [8, 'the ground'] };

// Rare and silly: never more than LUCKY_MAX, tricks included. Each one has a scene in moments.js.
export const LUCKY_MAX = 1000;
export const FUNNY = {
  town: [['Mr. Grady', 1000], ['a dad on the head', 700], ['a wedding photo', 900], ['a freshly washed convertible', 500], ["a businessman's phone, mid-call", 450], ['an ice cream cone, one lick in', 400], ['a street magician', 550], ["someone's clean laundry", 300], ['a parking warden', 600], ['a mime, who said nothing', 650], ['a pigeon. Awkward.', 350], ['a man saying it is good luck', 777], ["a food critic's soup", 750], ['a very expensive hat', 450], ['a live news reporter', 850],
    ['a hot dog cart', 350], ['a man asleep on a bench', 400], ['a chess player, one move from winning', 500], ['a living statue, who finally moved', 650], ["a busker's guitar case", 300], ['a birthday cake, candles lit', 800], ['a jogger, on for a personal best', 400], ['a pizza delivery', 350], ['a garden gnome, on holiday', 250]],
  wild: [['Mr. Grady', 1000], ['a hiker, mid-selfie', 450], ["a dad on the head. He's on holiday", 700], ["a park ranger's hat", 400], ['a proposal, just as they said yes', 900], ['a tent with the door open', 350], ["a birdwatcher's binoculars", 700], ['a sandwich, briefly unattended', 300], ['a goat that did not react', 250], ['an influencer', 550], ['a meditation retreat', 600],
    ['a picnic, just laid out', 450], ['a cow, who kept chewing', 250], ['a beekeeper', 500], ["a landscape painter's canvas", 650], ['a scarecrow', 200], ['a garden gnome, on holiday', 250]],
  water: [['a surprised dolphin', 800], ["a fisherman's lunch", 350], ['a yacht owner in white trousers', 700], ['a surfer, on the best wave of the day', 600], ['a paddleboarder', 350], ['a seagull. Professional courtesy.', 300], ['a cruise ship buffet', 650],
    ['a rubber duck', 200], ['a couple in a swan boat', 550], ['a scuba diver, just surfacing', 500], ['a message in a bottle', 750], ['a man on an inflatable flamingo', 450]],
  snow: [['Mr. Grady', 1000], ['a snowman, right in the carrot', 450], ['a skier at full speed', 600], ["a mountaineer's flag", 700], ['a mug of hot chocolate', 350],
    ['an igloo', 300], ['a snowboarder', 450], ['an ice fisherman', 550], ['a husky, mid-howl', 350]],
};
export const FUNNY_CHANCE = 0.16;
export const UNIQUE_BONUS = 1.5; // the only one around here
/** How close a drop must land to count, in world units (about 5 metres each). The more it is worth, the closer. */
const nearer = (pts, few, many, far, close) => far - (far - close) * Math.min(1, Math.max(0, Math.log(pts / few) / Math.log(many / few)));
export const PEAK = { state: 1500, country: 2500 }; // the flag on the highest peak of a state or province, or of a whole country
export const DATA_CENTER = 4000;  // any real data center
export const landmarkReach = (pts, big) => nearer(pts, 300, 10000, 14, 9) * (big ? 2.2 : 1) + nearer(pts, 200, 1500, 6, 0); // big = mountains, lakes, parks. The last part goes easy on targets in the hundreds
export const thingReach = pts => nearer(pts, 20, 450, 8, 5.5);
export const SPOT = 12;          // on plain ground, landing this close to an earlier splat counts as the same spot
