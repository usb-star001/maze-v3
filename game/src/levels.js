// The campaign: 40 levels in 5 depths of 8. Each level is a seed plus a difficulty spec —
// maze size, wardens, keys, shifting walls — so the whole campaign is data, not code paths.
// Par times come from each maze's solution length: beat par for 3 stars.

import { generateMaze } from './maze.js';
import { levelSeed } from './rng.js';

/** The five depths: name, palette and the mood of their eight levels. */
export const DEPTHS = [
  {
    name: 'Verdant Halls',
    floor: '#2e5d3a',
    floorAlt: '#356845',
    wallTop: '#7fae6d',
    wallLeft: '#4c7a3f',
    wallRight: '#5d8f4c',
    glow: '#b7ff9e',
    bg: '#0d1f12',
  },
  {
    name: 'Sunken Vaults',
    floor: '#274b63',
    floorAlt: '#2e5672',
    wallTop: '#6fa8c9',
    wallLeft: '#3d6d8f',
    wallRight: '#4f83a6',
    glow: '#9ee6ff',
    bg: '#0a1620',
  },
  {
    name: 'Ember Galleries',
    floor: '#5d3327',
    floorAlt: '#6a3b2d',
    wallTop: '#c98a5f',
    wallLeft: '#8f5535',
    wallRight: '#a66842',
    glow: '#ffc46b',
    bg: '#1f100a',
  },
  {
    name: 'Violet Deep',
    floor: '#3d2c5e',
    floorAlt: '#47356c',
    wallTop: '#9a7fd1',
    wallLeft: '#5f4891',
    wallRight: '#715aa6',
    glow: '#d9b3ff',
    bg: '#130b24',
  },
  {
    name: 'The Warden Heart',
    floor: '#4a2430',
    floorAlt: '#552b38',
    wallTop: '#c96a7f',
    wallLeft: '#8f3d4f',
    wallRight: '#a65063',
    glow: '#ff9eb0',
    bg: '#1c0a10',
  },
];

/**
 * The difficulty spec of campaign level n (1-based). Size, wardens, keys and shifting
 * walls all escalate inside each depth and step up again at the next depth.
 */
export function levelSpec(n) {
  const depth = Math.floor((n - 1) / 8);
  const step = (n - 1) % 8;
  return {
    number: n,
    depth,
    name: `${DEPTHS[depth].name} ${step + 1}`,
    size: 11 + depth * 4 + Math.floor(step / 2) * 2,
    braid: 0.12 + depth * 0.05,
    wardens: n < 3 ? 0 : Math.min(3, 1 + Math.floor((n - 3) / 9)),
    wardenStepMs: Math.max(240, 460 - depth * 40 - step * 12),
    keys: n < 5 ? 0 : Math.min(3, 1 + Math.floor((n - 5) / 12)),
    shards: 6 + depth * 2 + step,
    shifting: n >= 9,
    shiftEveryMs: Math.max(6000, 14000 - depth * 1600),
    fogRadius: Math.max(3, 5 - Math.floor(depth / 2)),
  };
}

/** All 40 campaign specs, in order. */
export const CAMPAIGN = Array.from({ length: 40 }, (_, i) => levelSpec(i + 1));

/**
 * Builds a playable level: the spec's maze plus its par time.
 * Par assumes a brisk solver: 0.55 s per solution step plus 4 s per key detour.
 */
export function buildLevel(spec, seed = levelSeed(spec.number)) {
  const maze = generateMaze(seed, spec);
  const parSeconds = Math.round(maze.solutionLength * 0.55 + spec.keys * 4 + 6);
  return { spec, maze, parSeconds, seed };
}

/** The endless spec for a given floor: campaign rules, size and wardens keep growing. */
export function endlessSpec(floor) {
  const depth = Math.min(4, Math.floor((floor - 1) / 3));
  return {
    number: floor,
    depth,
    name: `Rift Floor ${floor}`,
    size: Math.min(41, 13 + floor * 2),
    braid: 0.16 + depth * 0.04,
    wardens: Math.min(4, 1 + Math.floor(floor / 3)),
    wardenStepMs: Math.max(220, 420 - floor * 14),
    keys: Math.min(3, Math.floor(floor / 2)),
    shards: 8 + floor,
    shifting: floor >= 2,
    shiftEveryMs: Math.max(5000, 12000 - floor * 500),
    fogRadius: Math.max(3, 5 - Math.floor(floor / 4)),
  };
}

/** Stars for a finished run: 3 at or under par, 2 within 1.6x par, otherwise 1. */
export function starsFor(seconds, parSeconds) {
  if (seconds <= parSeconds) return 3;
  if (seconds <= parSeconds * 1.6) return 2;
  return 1;
}
