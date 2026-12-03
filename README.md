# Cinder Lap

![Cinder Lap bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/srakart28/cinder-lap/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/srakart28/cinder-lap/reward.svg)

An original top-down circuit racer for the make.fun
[best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

Three laps around a live volcano island: a long ash start/finish straight, a
climb up the east coast over a bridge above a river of lava, the north
straight, and a tight hairpin that wraps the crater cone. You race three AI
rivals — the green Ash Viper, the blue Basalt and the magenta Magma — each with
its own silhouette, pace and cornering nerve, and a gentle rubber-band keeps
the field close for the whole race.

Braking early into the corners is faster than bravery: run wide onto the ash
and its drag will eat your lap, scrape the rock barrier and you will see the
sparks and feel the speed go. Cross the line for lap times, sector splits and
a best lap; finish for the full results table.

## Play

Open `game/index.html` in a desktop browser, or serve the game locally:

```
node serve.ts        # then open http://localhost:8080
```

- **WASD / arrow keys** — steer, accelerate, brake and reverse
- **Enter / Space** — start, confirm
- **R** — race again from the finish screen
- **P / Escape** — pause

The HUD stays off the road: lap counter and position along the top, the
circuit minimap at the top left, a big speed readout at the bottom right.

## Layout

- `main.ts` — the hand-in program: audits the entry, copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`
- `game/` — the game itself, plain static files, no dependencies, no network
  - `game/src/track.js` — the circuit: spline, samples, corner speeds
  - `game/src/terrain.js` — the island, painted once to an offscreen canvas
  - `game/src/cars.js` — the four cars and their physics
  - `game/src/ai.js` — the rival drivers (and the screenshot autopilot)
  - `game/src/race.js` — countdown, laps, sectors, positions, results
  - `game/src/render.js` — camera, cars, HUD, minimap, screens
  - `game/src/particles.js` — sparks, smoke, dust, streaks, skid marks
  - `game/src/audio.js` — synthesised engine, skid and event sounds
  - `game/src/input.js`, `game/src/config.js`, `game/src/random.js`,
    `game/src/shots.js`, `game/src/main.js`
- `screenshots/` — four real renders of the game: the crater hairpin, the
  grid start, flat-out over the lava bridge, and the finish table
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Licence

MIT — see `LICENSE`.
