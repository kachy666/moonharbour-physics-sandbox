# moonharbour-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kachy666/moonharbour-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/kachy666/moonharbour-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

MOONHARBOUR — a moonlit tidal physics sandbox. Drag the moon across the sky to raise and lower the tide, build piers and breakwaters from beams, buoys and sandbags, float lantern boats, and guide the lighthouse keeper's rowboat home through 7 tides. Storm tide 7 tests everything you built.

- **Drag the moon:** the tide follows it — low moon, high water; high moon, the sea drops away.
- **Build:** beams pin to each other, the dock and the seabed; ropes tie parts together; joints snap under storm force and the harbour really collapses.
- **Float:** lantern boats bob on a wave heightfield with real buoyancy; sandbags pile and block the swell; wind gusts shove everything sideways.
- **The goal:** bring the keeper home to the dock in each of the 7 tides, keep the lanterns lit, keep your structures standing.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

`?seed=N` fixes the stars, splashes and waves; `?shot=tide|build|storm|home&seed=7` stages a screenshot scene.

## Layout

- `game/index.html` — the page and the HUD (tide, score, moon phase, boats home).
- `game/src/` — one file per job: `config.js` (tuning), `random.js` (seeded RNG), `physics.js` (bodies, pin joints, buoyancy, seabed), `water.js` (tide, waves, moon, wind), `world.js` (tides, keeper, scoring), `input.js` (tools, toolbar, moon drag), `render.js` (canvas drawing), `shots.js` (screenshot staging), `main.js` (loop, screens).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 4 captures of the game running in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=z918dj9h&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
