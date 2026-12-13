// The Warden: the guardian that hunts the player through the maze. It pathfinds with the
// same breadth-first search that proves the maze solvable, re-pathing whenever the walls
// shift. It is relentless but readable: it telegraphs its hunt with a rising pulse, and
// it cannot cross a wall the player cannot cross.

import { bfsPath, isFloor } from './maze.js';

/** Creates a warden at (x, y) stepping every stepMs milliseconds. */
export function makeWarden(x, y, stepMs) {
  return {
    x,
    y,
    fromX: x,
    fromY: y,
    stepMs,
    timer: stepMs,
    moveT: 1,
    path: [],
    alert: 0,
  };
}

/** Places wardens far from the start: the farthest floor tiles from the player. */
export function wardenSpawns(maze, count, distFromStart) {
  const far = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (maze.grid[y][x] === 0 && distFromStart[y][x] >= 8) {
        far.push([x, y, distFromStart[y][x]]);
      }
    }
  }
  far.sort((a, b) => b[2] - a[2]);
  const spawns = [];
  for (const [x, y] of far) {
    if (spawns.length >= count) break;
    if (spawns.every(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) >= 6)) {
      spawns.push([x, y]);
    }
  }
  return spawns;
}

/**
 * Advances one warden by dtMs. Re-paths to the player on each step; when the maze shifts
 * under it (its tile became a wall), it steps to the nearest floor tile instead of dying.
 * Returns true when the warden reaches the player's tile.
 */
export function updateWarden(warden, grid, player, dtMs) {
  warden.moveT = Math.min(1, warden.moveT + dtMs / 160);
  warden.timer -= dtMs;
  if (warden.timer > 0) return warden.x === player[0] && warden.y === player[1];
  warden.timer = warden.stepMs;

  if (!isFloor(grid, warden.x, warden.y)) {
    const escape = nearestFloor(grid, warden.x, warden.y);
    if (escape) stepTo(warden, escape[0], escape[1]);
    return false;
  }

  const path = bfsPath(grid, warden.x, warden.y, player[0], player[1]);
  warden.path = path ?? [];
  warden.alert = path ? Math.max(0, 1 - path.length / 18) : 0;
  if (path && path.length > 1) {
    stepTo(warden, path[1][0], path[1][1]);
  }
  return warden.x === player[0] && warden.y === player[1];
}

/** Moves a warden one tile, remembering where it came from for the render tween. */
function stepTo(warden, x, y) {
  warden.fromX = warden.x;
  warden.fromY = warden.y;
  warden.x = x;
  warden.y = y;
  warden.moveT = 0;
}

/** The closest floor tile to (x, y) by breadth-first search over all tiles. */
export function nearestFloor(grid, x, y) {
  const seen = new Set([`${x},${y}`]);
  const queue = [[x, y]];
  for (let head = 0; head < queue.length; head++) {
    const [cx, cy] = queue[head];
    if (isFloor(grid, cx, cy)) return [cx, cy];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const key = `${nx},${ny}`;
      if (ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length && !seen.has(key)) {
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return null;
}

/** The warden's render position: a smooth slide between its last tile and its current one. */
export function wardenRenderPos(warden) {
  const t = warden.moveT;
  const ease = t * t * (3 - 2 * t);
  return [
    warden.fromX + (warden.x - warden.fromX) * ease,
    warden.fromY + (warden.y - warden.fromY) * ease,
  ];
}
