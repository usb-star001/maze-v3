// Headless verification for Prism Warden's maze core (run: node tests/maze.test.mjs).
// Proves, for every campaign level and a sweep of endless floors: the maze is solvable
// (exit and every key reachable), shifting walls never break solvability, wardens can
// always path to the player on an open maze, and the Daily Rift seed is deterministic.

import { generateMaze, isSolvable, shiftWall, bfsPath, bfsDistances } from '../game/src/maze.js';
import { CAMPAIGN, buildLevel, endlessSpec } from '../game/src/levels.js';
import { makeWarden, updateWarden, wardenSpawns } from '../game/src/warden.js';
import { mulberry32, levelSeed, dailySeed } from '../game/src/rng.js';

let assertions = 0;
function check(condition, label) {
  assertions++;
  if (!condition) {
    console.error(`FAIL: ${label}`);
    process.exitCode = 1;
  }
}

// 1. Every campaign level is solvable with all keys reachable.
for (const spec of CAMPAIGN) {
  const { maze, parSeconds } = buildLevel(spec);
  check(isSolvable(maze), `level ${spec.number} solvable`);
  check(maze.solutionLength >= 10, `level ${spec.number} solution length ${maze.solutionLength} >= 10`);
  check(maze.keys.length === spec.keys, `level ${spec.number} key count ${maze.keys.length} === ${spec.keys}`);
  check(maze.shards.length === spec.shards, `level ${spec.number} shard count ${maze.shards.length} === ${spec.shards}`);
  check(parSeconds > 0, `level ${spec.number} par ${parSeconds}s > 0`);
  const dist = bfsDistances(maze.grid, maze.start[0], maze.start[1]);
  const spawns = wardenSpawns(maze, spec.wardens, dist);
  check(spawns.length === spec.wardens, `level ${spec.number} warden spawns ${spawns.length} === ${spec.wardens}`);
  for (const [wx, wy] of spawns) {
    check(bfsPath(maze.grid, wx, wy, maze.start[0], maze.start[1]) !== null, `level ${spec.number} warden at ${wx},${wy} can reach start`);
  }
}

// 2. Shifting walls never break solvability: 300 shifts on shifting levels.
for (const spec of CAMPAIGN.filter((s) => s.shifting)) {
  const { maze } = buildLevel(spec);
  const grid = maze.grid.map((row) => row.slice());
  const rng = mulberry32(levelSeed(spec.number) ^ 0x51ab);
  let flips = 0;
  for (let i = 0; i < 300; i++) {
    const flip = shiftWall(rng, grid, maze.start, maze.exit, maze.keys);
    if (flip) flips++;
    const dist = bfsDistances(grid, maze.start[0], maze.start[1]);
    check(dist[maze.exit[1]][maze.exit[0]] >= 0, `level ${spec.number} shift ${i}: exit reachable`);
    check(maze.keys.every(([x, y]) => dist[y][x] >= 0), `level ${spec.number} shift ${i}: keys reachable`);
  }
  check(flips > 100, `level ${spec.number} shifting actually flips (${flips}/300)`);
}

// 3. A warden catches a stationary player on an open maze.
{
  const { maze } = buildLevel(CAMPAIGN[10]);
  const dist = bfsDistances(maze.grid, maze.start[0], maze.start[1]);
  const [[wx, wy]] = wardenSpawns(maze, 1, dist);
  const warden = makeWarden(wx, wy, 300);
  let caught = false;
  for (let t = 0; t < 120000 && !caught; t += 50) {
    caught = updateWarden(warden, maze.grid, maze.start, 50);
  }
  check(caught, 'warden catches a stationary player');
}

// 4. Endless floors 1..12 are solvable; the Daily Rift seed is deterministic.
for (let floor = 1; floor <= 12; floor++) {
  const spec = endlessSpec(floor);
  const maze = generateMaze(dailySeed(new Date(Date.UTC(2026, 11, 13))) + floor * 7919, spec);
  check(isSolvable(maze), `daily floor ${floor} solvable`);
}
check(
  dailySeed(new Date(Date.UTC(2026, 11, 13))) === dailySeed(new Date(Date.UTC(2026, 11, 13, 23, 59))),
  'daily seed stable within a UTC day',
);
check(
  dailySeed(new Date(Date.UTC(2026, 11, 13))) !== dailySeed(new Date(Date.UTC(2026, 11, 14))),
  'daily seed changes with the date',
);

// 5. Same seed, same maze (byte-identical grid).
{
  const a = generateMaze(levelSeed(17), CAMPAIGN[16]);
  const b = generateMaze(levelSeed(17), CAMPAIGN[16]);
  check(JSON.stringify(a.grid) === JSON.stringify(b.grid), 'level 17 regenerates identically');
  check(JSON.stringify(a.keys) === JSON.stringify(b.keys), 'level 17 keys regenerate identically');
}

console.log(`${assertions} assertions, ${process.exitCode ? 'FAILURES ABOVE' : 'all passed'}`);
