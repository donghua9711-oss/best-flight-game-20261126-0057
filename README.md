# SKYHAUL — Canyon Courier

An original chase-view flight game for make.fun's **best flight game** bounty: fly a
bush plane through a desert canyon on three sorties — a timed ring run, a canyon
cargo drop, and a final runway landing — with a lit instrument panel, fuel and
damage that matter, and a full campaign score.

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/donghua9711-oss/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/donghua9711-oss/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
![Rank](https://make.fun/badge/best-flight-game-20261126-0057/donghua9711-oss/best-flight-game-20261126-0057/rank.svg)
![Reward](https://make.fun/badge/best-flight-game-20261126-0057/donghua9711-oss/best-flight-game-20261126-0057/reward.svg)

## Play it

The game is plain static files under `game/` — no build step, no network.
Serve the folder with any static server and open it in a desktop browser:

```
node serve.ts        # then open http://localhost:8080
```

## Controls

- **W / S** — throttle up / down
- **Arrow keys** — pitch and bank (turn)
- **Space** — drop cargo (sortie 2), confirm menus
- **P** — pause, **M** — mute, **R** — restart sortie

## The sorties

1. **Ring Run** — thread eight glowing rings down the canyon against the clock.
2. **Canyon Drop** — carry a supply crate to the mesa camp and drop it on the target.
3. **Final Approach** — bring her home: a slow, aligned, gentle touchdown on the runway.

Fuel burns with throttle and the airframe takes damage from terrain and hard
arrivals, so every sortie is a set of decisions, not just a joyride.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output folder and writes the dossier with the kit's vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `game/index.html` — the page: canvas, HUD and menu panels.
- `game/js/flight-model.js` — flight physics: lift, stall, fuel, damage.
- `game/js/terrain.js` — the procedural canyon, runway, rings and drop zone.
- `game/js/render-world.js` — the 3D projector: terrain, sky, runway, rings.
- `game/js/aircraft.js` — the plane and the lit cockpit instruments.
- `game/js/missions.js` — the three sorties and the campaign scoring.
- `game/js/audio.js` — synthesized engine, wind and chimes (WebAudio, no files).
- `game/js/main.js` — boot, input, the game loop and the screens.
- `screenshots/` — real renders of the game, taken in a browser.
