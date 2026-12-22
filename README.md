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
| `TURN_URL`, `TURN_USER`, `TURN_PASS` | Relay for voice when two players' networks block direct connections |
| `TILE_CACHE` | Folder for cached map tiles (`./cache`) |

## Controls

W/S rise and descend, A/D turn (or drag). Space flaps, Shift dives, Q/E barrel roll, 1 to 6 do the other tricks (T lists them), F joins the formation, C calls, M mutes, N toggles sound, I swaps up and down. Scroll zooms, right-drag looks around. Gamepads and touch work too.

## How it fits together

- `server.js`: static files, tile cache, flock state, voice introductions
- `public/js/world.js`, `terrain.js`, `sky.js`: landscape from real elevation and satellite data, light, clouds, sea
- `public/js/species.js`, `bird.js`, `hats.js`: the birds. Add a species by adding an entry to `species.js`
- `public/js/flight.js`: flight feel, flock route, and the return distances (`WARN`, `HARD`, `GRACE`)
- `public/js/tricks.js`: aerobatics. Each trick is a short entry describing its rotation and path
- `public/js/voice.js`: peer-to-peer voice

## Map data

Imagery: [Sentinel-2 cloudless](https://s2maps.eu) 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0. Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS. Check both providers' terms before running a large public service.
