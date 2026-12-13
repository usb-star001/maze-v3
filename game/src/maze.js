// Maze generation and solving. A maze is a tile grid (1 = wall, 0 = floor) carved by a
// recursive backtracker, braided with loops, then dressed with an exit, keys and shards.
// Every placement and every shifting wall is checked with breadth-first search, so a level
// is always solvable: the solver in this file is the game's proof, run by the test suite.

import { mulberry32, randInt, shuffled } from './rng.js';

export const WALL = 1;
export const FLOOR = 0;

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** True when (x, y) is inside the grid. */
export function inBounds(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

/** True when (x, y) is a floor tile a character can stand on. */
export function isFloor(grid, x, y) {
  return inBounds(grid, x, y) && grid[y][x] === FLOOR;
}

/**
 * Breadth-first distances from (sx, sy) over floor tiles.
 * Returns a 2D array of distances, -1 where unreachable.
 */
export function bfsDistances(grid, sx, sy) {
  const h = grid.length;
  const w = grid[0].length;
  const dist = Array.from({ length: h }, () => new Array(w).fill(-1));
  if (!isFloor(grid, sx, sy)) return dist;
  const queue = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (isFloor(grid, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = dist[y][x] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

/** The shortest path from (sx, sy) to (tx, ty) as a list of [x, y], or null when unreachable. */
export function bfsPath(grid, sx, sy, tx, ty) {
  if (!isFloor(grid, tx, ty)) return null;
  const dist = bfsDistances(grid, tx, ty);
  if (dist[sy]?.[sx] === -1 || dist[sy]?.[sx] === undefined) return null;
  const path = [[sx, sy]];
  let [x, y] = [sx, sy];
  while (x !== tx || y !== ty) {
    let stepped = false;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(grid, nx, ny) && dist[ny][nx] === dist[y][x] - 1) {
        x = nx;
        y = ny;
        path.push([x, y]);
        stepped = true;
        break;
      }
    }
    if (!stepped) return null;
  }
  return path;
}

/** Every floor tile of the grid as [x, y] pairs. */
export function floorTiles(grid) {
  const out = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (grid[y][x] === FLOOR) out.push([x, y]);
    }
  }
  return out;
}

/** Carves a perfect maze on an odd-sized grid with a recursive backtracker. */
function carvePerfectMaze(rng, width, height) {
  const grid = Array.from({ length: height }, () => new Array(width).fill(WALL));
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx * 2;
      const ny = y + dy * 2;
      if (nx > 0 && ny > 0 && nx < width - 1 && ny < height - 1 && grid[ny][nx] === WALL) {
        options.push([nx, ny, x + dx, y + dy]);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, wx, wy] = options[Math.floor(rng() * options.length)];
    grid[wy][wx] = FLOOR;
    grid[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  return grid;
}

/** Knocks down a share of interior walls so the maze has loops to escape through. */
function braid(rng, grid, share) {
  const candidates = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[0].length - 1; x++) {
      if (grid[y][x] !== WALL) continue;
      const horizontal = grid[y][x - 1] === FLOOR && grid[y][x + 1] === FLOOR;
      const vertical = grid[y - 1][x] === FLOOR && grid[y + 1][x] === FLOOR;
      if (horizontal || vertical) candidates.push([x, y]);
    }
  }
  const count = Math.floor(candidates.length * share);
  for (const [x, y] of shuffled(rng, candidates).slice(0, count)) {
    grid[y][x] = FLOOR;
  }
}

/** Dead-end floor tiles (exactly one floor neighbour), farthest first from the start. */
function deadEndsByDistance(grid, dist) {
  const out = [];
  for (const [x, y] of floorTiles(grid)) {
    let neighbours = 0;
    for (const [dx, dy] of DIRS) if (isFloor(grid, x + dx, y + dy)) neighbours++;
    if (neighbours === 1 && dist[y][x] > 0) out.push([x, y, dist[y][x]]);
  }
  return out.sort((a, b) => b[2] - a[2]);
}

/**
 * Builds one level's maze from a seed and a difficulty spec.
 * The exit is the floor tile farthest from the start; keys sit in the farthest dead ends;
 * shards scatter over the remaining floor. Returns everything the game needs to play it.
 */
export function generateMaze(seed, spec) {
  const rng = mulberry32(seed);
  const width = spec.size % 2 === 0 ? spec.size + 1 : spec.size;
  const height = width;
  const grid = carvePerfectMaze(rng, width, height);
  braid(rng, grid, spec.braid);

  const start = [1, 1];
  const dist = bfsDistances(grid, start[0], start[1]);
  let exit = start;
  let exitDist = 0;
  for (const [x, y] of floorTiles(grid)) {
    if (dist[y][x] > exitDist) {
      exitDist = dist[y][x];
      exit = [x, y];
    }
  }

  const taken = new Set([`${start[0]},${start[1]}`, `${exit[0]},${exit[1]}`]);
  const keys = [];
  for (const [x, y] of deadEndsByDistance(grid, dist)) {
    if (keys.length >= spec.keys) break;
    if (taken.has(`${x},${y}`)) continue;
    keys.push([x, y]);
    taken.add(`${x},${y}`);
  }
  while (keys.length < spec.keys) {
    const [x, y] = floorTiles(grid)[randInt(rng, 0, floorTiles(grid).length - 1)];
    if (!taken.has(`${x},${y}`) && dist[y][x] > exitDist / 3) {
      keys.push([x, y]);
      taken.add(`${x},${y}`);
    }
  }

  const shardPool = shuffled(
    rng,
    floorTiles(grid).filter(([x, y]) => !taken.has(`${x},${y}`) && dist[y][x] >= 3),
  );
  const shards = shardPool.slice(0, spec.shards);

  const solution = bfsPath(grid, start[0], start[1], exit[0], exit[1]);
  return {
    grid,
    width,
    height,
    start,
    exit,
    keys,
    shards,
    solutionLength: solution ? solution.length - 1 : 0,
    floorCount: floorTiles(grid).length,
  };
}

/**
 * One shifting-wall step: flips one wall to floor or one floor to wall, but only when the
 * maze stays solvable afterwards (player can still reach the exit and every uncollected key).
 * Returns the flipped tile as { x, y, toWall } or null when no safe flip exists.
 */
export function shiftWall(rng, grid, player, exit, keysLeft) {
  const candidates = [];
  for (let y = 1; y < grid.length - 1; y++) {
    for (let x = 1; x < grid[0].length - 1; x++) {
      if ((x === player[0] && y === player[1]) || (x === exit[0] && y === exit[1])) continue;
      if (keysLeft.some(([kx, ky]) => kx === x && ky === y)) continue;
      const touchesFloor = DIRS.some(([dx, dy]) => isFloor(grid, x + dx, y + dy));
      if (touchesFloor) candidates.push([x, y]);
    }
  }
  for (const [x, y] of shuffled(rng, candidates)) {
    const was = grid[y][x];
    grid[y][x] = was === WALL ? FLOOR : WALL;
    const dist = bfsDistances(grid, player[0], player[1]);
    const solvable =
      dist[exit[1]][exit[0]] >= 0 && keysLeft.every(([kx, ky]) => dist[ky][kx] >= 0);
    if (solvable) return { x, y, toWall: was === FLOOR };
    grid[y][x] = was;
  }
  return null;
}

/** True when the maze can be solved from the start: exit and every key reachable. */
export function isSolvable(maze) {
  const dist = bfsDistances(maze.grid, maze.start[0], maze.start[1]);
  if (dist[maze.exit[1]][maze.exit[0]] < 0) return false;
  return maze.keys.every(([x, y]) => dist[y][x] >= 0);
}
