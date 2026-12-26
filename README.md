# The Flock

A multiplayer browser game. Design a bird, join your friends, and fly over real places on Earth while you talk.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000. Open a second window to see a second bird.

`?flock=name` in the address starts a separate flock. `?time=0.5` shifts the time of day (0 to 1), which is handy for seeing sunset or night.

## Play with friends on other computers

Browsers only allow microphones on `https://` or `localhost`, so host the game somewhere with HTTPS. Any service that runs a Node server with WebSockets works: start command `npm start`, port from `PORT`.

**Render:** in the Render dashboard choose New, then Blueprint, and pick this repo. `render.yaml` fills in the settings. The free plan sleeps after 15 minutes without players and takes about a minute to wake.

Run one instance only. Flocks live in that process's memory.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on (3000) |
| `MAX_BIRDS` | Most players in one flock (16) |
| `TURN_URL`, `TURN_USER`, `TURN_PASS` | Optional. Voice relay for networks that block direct connections. Without it, those pairs' voices go through the game server |
| `TILE_CACHE` | Folder for cached map tiles (`./cache`) |

## Controls

W/S rise and descend, A/D turn (or drag). Space poops (hold it to fling at a bird in view; C or Esc while holding, or sliding off the Poop button, lets go of the bird so the throw goes to the ground), R flaps, Shift dives, X slows down, and near a mountain peak it lands you there (steer up or flap to take off; `peakBy` in `public/js/flight.js` decides what counts as a peak) (left trigger on a gamepad), climbing out of a dive gives a turbo that grows with how far you dove, five front flips in a row start a 10-second full speed coast, V opens the radar (a map from above, off by default; Z or a tap on it zooms), double-tapping a touch screen does a front flip, Q/E barrel roll, 1 to 7 do the other tricks (7 is a U-turn) (T lists them), F flies you back to the flock, L opens the scores, B changes your bird without leaving the flock, C calls, M mutes, N toggles sound, I swaps up and down (also a switch in the bird builder, and remembered). Scroll zooms, right-drag looks around. Gamepads and touch work too. The compass turns with your bird, and its gold dot points to the flock and its purple dot to the nearest creature.

## Points

Hitting another player with a flung poop starts a battle: one on one in a cage, first to land three hits takes all the other's points. Birds outside can join in by flinging at either one. Whoever starts the game can switch on **Team cage matches** when picking the place. Then everyone nearby is swept into a cage that grows with the flock and split at random into red and blue teams (with an odd number, the bird with the most points gets the extra teammate). The teams line up facing each other for a 3-2-1, then it's three hits and you're out, with no friendly fire. Birds that are out can fly free or circle the cage and watch. The last team flying shares out the losers' points. It works like dodgeball: the cage is split down the middle, the two sides always face each other, and birds only move side to side and up and down (a barrel roll gives a sideways boost). Nothing is guided. Shots fly straight across from where you are, so line up with someone to hit them; hold for a faster, bigger one. A beef, heavy (10 seconds of rapid fire; fly into it or shoot it from across the cage, then hold to keep firing), a shield and a golden egg (one huge shot) float in on both sides now and then. The rules are in `public/js/battlelist.js`.

**Wingmates:** fly close to someone and do the same trick within 4 seconds, or answer their call, and a ribbon of light links you. While it is lit, whatever either of you hits pays you both 75%. It fades as you drift apart and breaks after 30 seconds. Sandwiches are not shared. A throw held past its hardest will lock onto your wingmate if nobody else is in view: hitting them breaks the link, starts a battle with them one hit down, and marks you as a traitor for the rest of the round. In team matches wingmates are on the same side (when every bird is paired and the numbers do not divide, one pair is split). The rules are in `public/js/allylist.js`.

Drop one poop every 5 seconds. The server works out what is really at that spot on Earth and scores it.

- **Landmarks** (the glowing beams) score by fame, measured by how many Wikipedia languages cover them.
- **Flags** stand on the highest peak of every country, state and province in `data/peaks.json`: 2,500 for a country, 1,500 for a state or province (where nobody has recorded the very highest, the tallest known mountain there stands in for it). `node scripts/peaks.mjs` refreshes the list from Wikidata. The one on the Moon is worth 4,200.
- **Data centers** are worth 4,000 each, wherever they really are. `data/datacenters.json` lists every one OpenStreetMap knows; `node scripts/datacenters.mjs` refreshes it.
- **Everyday things**, from a bin to a lighthouse, come from OpenStreetMap. Common ones score little.
- **One of a kind** in the area: ×1.5. **Lucky hits**, like a dad on the head, turn up at random for 200 to 1,000, and never more, even with a trick.
- **Creatures**, from Bigfoot to the Kraken, turn up nearby every minute or so and wander about: 3,500 to 9,000. So does a man called Clyde. They run off after the first hit, or after four minutes.
- A **beef, heavy** floats by every few minutes. The first bird to fly into it eats it for 3,000 and a burst of speed. Timing is in `public/js/snacklist.js`; `SNACK_SECONDS=10 npm start` serves them fast.
- **Buildings** are real OpenStreetMap footprints everywhere, with real heights where the map knows them and sensible guesses where it does not. Twenty-three landmarks are hand-made in `public/js/monuments.js` and `public/js/wonders.js`, from the Statue of Liberty to Tower Bridge; you can fly under the bridges and poop on their decks. Their positions are in `public/js/citylist.js`. Local colours and roofs are in `public/js/citylist.js`; add `?flat` to the address to compare without.
- **Phish** are playing eleven outdoor venues in the United States (`PHISH` in `public/js/citylist.js`, models in `public/js/phish.js`), worth 3,000 to 4,900. Near a stage the calm music gives way to an improvised jam, made up in the browser with no recordings (`#groove` in `public/js/audio.js`).
- **Miles flown**: each bird's real distance over the map this round, under its speed, and beside everyone's points on the winner screen.
- **City acts**: every city on the globe has its best-known act on stage at a famous local venue, worth 6,000 (`public/js/actlist.js`, performers in `acts.js`). Their style plays softly all over town and swells near the stage. All of it is improvised in the browser by `jams.js`: no recordings, and no melodies from real songs.
- **Echo guard**: a microphone that picks up the speakers is muted, and only that one, with a note to its player (`public/js/echoguard.js`). It compares loudness figures the game already has, so it costs next to nothing.
- **North Pole sweets**: every candy cane and gingerbread person is worth 345. `public/js/sweets.js` lists where each one stands, for both the models and the scoring.
- **Tricks** multiply ×1.5 to ×4, plus ×0.5 for each trick chained before it. No single hit pays more than 9,900 (`HIT_MAX`), so nobody wins in one. The exceptions are Harrison's Roast Beef and Santa (1,000,000), who hides in a different spot each round near the North Pole pin (`HIDEOUTS`), while Rudolph (5,000), two reindeer, four elves and a snowman (1,000 each) are scattered around it. Hidden characters, one to a region, are listed in `EGGS` in `citylist.js` (spoilers) and modelled in `eggs.js`; the farther from the pins, the more they pay. The map cannot reach 90° north, so that pin really flies over Ellesmere Island.
- **First come, first served:** each spot pays out once per round, to whoever hits it first. After that it's worth nothing to anyone. Lucky hits are people, not places, so they always count.

- **Smooth flying:** `public/js/warm.js` prepares shaders in the background before anything new is drawn, and the next stretch of map is handed to the graphics card in small pieces, then swapped in already sharp.
- **Slow machines:** the picture steps down (`public/js/governor.js`) only when frames measurably run late, and back up when there is room. The first step is all but invisible. Add `?quality=high` or `?quality=light` to the address to fix it.
- **Flock Cam:** big or funny hits, creatures, crashes, sandwiches and good runs of tricks are replayed for everyone from another angle. What earns a replay is set in `public/js/replay.js`, and the people and things behind the lucky hits are in `public/js/moments.js`.
- **Winning:** the first player to 10,000 points wins. The game stops, everyone sees the winner and the final scores, and the winner picks where the next round is (or carries on from where they are). If they leave or take more than 60 seconds, the runner-up picks, and so on down the board and round again until someone does. The target is `GOAL` in `public/js/scoring.js`.
- **The crown:** whoever has the most points wears a crown, over any hat, until someone pulls ahead.
- **Aim:** drops must land close to count, within about 150 to 330 feet of a landmark (closer for the valuable ones) or anywhere on a wide one. See `landmarkReach` in `public/js/scoring.js`.
- **The first pick:** whoever arrives first has 60 seconds to choose too. A spot they have tapped counts; otherwise the flock goes to one of the pins at random.
- **Gathering:** a new game takes off 30 seconds after the place is picked, so friends can get in. Everyone who is in can fly about together in a small lobby in the clouds. The same happens after a winner picks the next place. With nobody else around there is no wait. Whoever picked can press Start now. `GATHER_SECONDS=0 npm start` skips the wait.
- **Rounds:** a round starts when the first bird takes off and lasts until everyone has left or the flock moves on. Each new one puts every player back on zero and frees every claimed spot. The splat log keeps earlier rounds. Dropping out and reconnecting doesn't start a new round.

All the numbers and jokes are in `public/js/scoring.js`.

### Keeping scores

Scores are saved in `data/scores.json`. Hosts without a permanent disk, including Render's free plan, erase that on every restart. To keep scores there, create a free [Upstash](https://upstash.com) Redis database and set its two REST values:

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Save scores in Upstash |
| `DATA_DIR` | Or save the file somewhere permanent, such as a paid Render disk |

## Flying together

- **Alone**, there is no limit. New land loads as you travel, and F glides along by itself so you can enjoy the view.
- **Together**, the biggest group is the flock. Anyone who ends up more than about three quarters of a mile from everyone in it is warned, then carried back after 10 seconds.
- **Split evenly**, such as two against two: the group with the most points between them is the flock, and the others are carried back to it. If the points are level too, nobody is pulled back.
- **Everyone on their own**, such as two birds apart: nobody is pulled back.
- New arrivals join beside whoever is already flying.

## Obstacles

Every couple of minutes something crosses the flock's path: balloons, a helicopter, a plane, rival birds, a drone swarm, a falling satellite or meteors. Everyone sees the same thing at the same moment.

- Getting hit means a crash landing and 20 seconds on the ground, then the wind carries you back to the flock.
- A crash costs what the spot you land on is worth, but never takes you below zero.
- Birds on autopilot can be hit too. A tab in the background can't.

Timing is in `public/js/hazardlist.js`; the paths and models are in `public/js/hazards.js`. `HAZARD_SECONDS=20 npm start` sends one every 20 seconds, for trying them out.

Creatures are in `public/js/beastlist.js` (points, timing, words) and `public/js/beasts.js` (models). `BEAST_SECONDS=10 npm start` sends them quickly.

## How it fits together

- `server.js`: static files, tile cache, flock state, voice introductions
- `public/js/world.js`, `terrain.js`, `sky.js`: landscape from real elevation and satellite data, light, clouds, sea
- `public/js/species.js`, `bird.js`, `hats.js`: the birds. Add a species or a call by adding an entry to `species.js`
- `public/js/flight.js`: flight feel, the flock's gliding route, and the return distances (`WARN`, `HARD`, `GRACE`)
- `public/js/groups.js`: who counts as the flock
- `public/js/mapdata.js`, `mapworker.js`: builds each stretch of land in the background
- `public/js/tricks.js`: aerobatics. Each trick is a short entry describing its rotation and path
- `public/js/spothats.js`: the hat left on each claimed spot
- `public/js/battle.js`, `battlelist.js`, `server/battles.js`: poop battles (cage, rules, refereeing)
- `public/js/poop.js`, `scoring.js`, `scores.js`: drops, rules, leaderboard
- `server/targets.js`, `server/scores.js`: what was hit, and saved scores
- `public/js/voice.js`: peer-to-peer voice

## Map data

Imagery: [Sentinel-2 cloudless](https://s2maps.eu) 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0. Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS. Landmarks: [Wikidata](https://www.wikidata.org), CC0. Places: [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright). Check the providers' terms before running a large public service.

The picture shown when the link is shared is `public/share.jpg`. Apps need its full address, so if you host the game somewhere else, change the two `share.jpg` links at the top of `public/index.html`.

Microphones go through a gentle noise filter, `public/js/micfilter.js`: it removes rumble and turns down the background between words. If it cannot run, the plain microphone is used.

Climb and keep climbing (about a minute) to reach space, where the Sun, the Moon and every planet can be visited and claimed. F or the To Earth button flies you home. When all your friends are up there, the same button on the ground flies you to them. Planets live in `public/js/planetlist.js` (places, sizes, points) and `public/js/space.js` (looks). Satellites, aliens, meteor showers and hidden things are in `public/js/spacelist.js` (what, where, points) and `public/js/adrift.js` (looks); past the solar system are Proxima Centauri, a nebula and a black hole.

## Bandwidth

Browsers fetch terrain, photos and buildings straight from their publishers (`public/js/sources.js`), and the server only steps in when one cannot be reached, or on localhost. Code is sent compressed. A first visit costs the server about 1 MB.

## Who played

The server writes a `PLAYED` line to its own log when someone leaves, and every five minutes while they fly: name, seconds, points and miles since the last line (`server/diary.js`).
