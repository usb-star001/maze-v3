# maze-v3

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/usb-star001/maze-v3/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/usb-star001/maze-v3/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**[▶ Play Prism Warden in your browser](https://usb-star001.github.io/maze-v3/)**

[![Prism Warden — isometric maze hunt](screenshots/1-title.jpg)](https://usb-star001.github.io/maze-v3/)

**Prism Warden** is an isometric maze hunt: a guardian prism pathfinds through the maze to catch you while the walls shift around you — and every shift is proven solvable before it happens. Escape through the portal, feed it its keys, and beat par.

- **40 campaign levels** in 5 depths (Verdant Halls → The Warden Heart), mazes from 11×11 to 33×33
- **Isometric 3D-look rendering** with extruded walls, a following camera and 90° view rotation (Q/E or drag)
- **Guardian boss AI**: up to 3 wardens (4 in the Rift) hunting by breadth-first pathfinding, eye reddening as they close in
- **Shifting walls** from level 9: the maze rearranges every 6–14 s, each flip verified solvable by BFS first
- **Keys & chained portal**: 0–3 keys per level hidden in far dead ends
- **Fog-of-war minimap** that fills as you explore, plus an EXIT compass when the portal is off-screen
- **Timed and counted runs**: seconds, steps, shards, catches; par times and ★★★ ratings; score with time bonuses
- **3 modes**: Campaign, Daily Rift (one seed per UTC day, endless floors), Endless
- **Solver-verified**: 19,576 headless assertions prove every level solvable, every key reachable, and 300 wall-shifts per shifting level never breaking the path (`node tests/maze.test.mjs`)
- Keyboard, mouse and touch; procedural WebAudio sound; progress saved locally; zero assets, zero network requests

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` to `out/` and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Verify the maze core:

```sh
node tests/maze.test.mjs
```

## How to play

WASD / arrows (or click a neighbouring tile, swipe, or the on-screen pad) to move — movement is screen-relative (W up, A left, S down, D right) and stays that way after rotating. Q/E rotates the isometric view. Reach the glowing portal — from level 5 it is chained until you hold every key. The Warden hunts by shortest path; three catches end the run. Shards are worth 100, keys 250, clearing 500 plus a time bonus. Beat par for three stars.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
