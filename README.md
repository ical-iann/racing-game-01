# Ember Coast Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ical-iann/racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ical-iann/racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Ember Coast Grand Prix is a complete top-down arcade racing game: 3 laps of a twisty coastal circuit against 3 AI rivals, with a 3-2-1-GO countdown, lap and best-lap timing, a live minimap, drift and wall-scrape effects, and a finish screen — built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

## Play

Serve `game/` with any static server (or `node serve.ts`, then open http://localhost:8080) and drive with the arrow keys or WASD; Space brakes, P pauses, R restarts. The game runs fully offline — no network requests, no libraries.

## How it is built

- `game/src/track.js` — the circuit: a closed Catmull-Rom spline with curvature data for AI braking points.
- `game/src/cars.js` — car physics (grip, drift, off-track drag, wall scrape) and AI steering.
- `game/src/world.js` — race state: countdown, checkpoint-gated laps, timing, positions, particles.
- `game/src/render.js` — canvas renderer: track, cars, HUD, minimap, menus.
- `game/src/shots.js` — the `?shot=start|play|end` screenshot scenes (real race simulation with an AI driver).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
