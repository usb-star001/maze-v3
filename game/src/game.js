// The game state machine: one run of one level. The player steps tile to tile, collects
// shards and keys, and races the clock to the exit portal while wardens hunt and walls
// shift. A run is timed and counted — seconds, steps, shards, catches — and scored.

import { bfsDistances, isFloor, shiftWall } from './maze.js';
import { buildLevel, endlessSpec, starsFor, DEPTHS } from './levels.js';
import { makeWarden, updateWarden, wardenRenderPos, wardenSpawns } from './warden.js';
import { revealAround } from './minimap.js';
import { mulberry32, dailySeed, randomSeed } from './rng.js';
import * as sfx from './audio.js';

export const PHASE = {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  CAUGHT: 'caught',
  CLEARED: 'cleared',
  GAMEOVER: 'gameover',
};

/** Starts a run of a built level in a mode ('campaign' | 'daily' | 'endless'). */
export function startRun(mode, spec, seed) {
  const { maze, parSeconds } = buildLevel(spec, seed);
  const dist = bfsDistances(maze.grid, maze.start[0], maze.start[1]);
  const wardens = wardenSpawns(maze, spec.wardens, dist).map(([x, y], i) =>
    makeWarden(x, y, spec.wardenStepMs + i * 70),
  );
  const state = {
    mode,
    spec,
    seed,
    maze,
    parSeconds,
    palette: DEPTHS[spec.depth],
    phase: PHASE.PLAYING,
    player: {
      x: maze.start[0],
      y: maze.start[1],
      fromX: maze.start[0],
      fromY: maze.start[1],
      renderX: maze.start[0],
      renderY: maze.start[1],
      moveT: 1,
    },
    wardens,
    hearts: 3,
    invulnerable: 0,
    keysLeft: maze.keys.map((k) => k.slice()),
    keysHeld: 0,
    shardsLeft: new Set(maze.shards.map(([x, y]) => `${x},${y}`)),
    shardsGot: 0,
    exitOpen: spec.keys === 0,
    explored: new Set(),
    shifting: new Map(),
    shiftTimer: spec.shiftEveryMs,
    shiftRng: mulberry32(seed ^ 0x9e3779b9),
    elapsedMs: 0,
    steps: 0,
    catches: 0,
    score: 0,
    pulseTimer: 0,
    message: '',
    messageUntil: 0,
    result: null,
  };
  revealAround(state.explored, maze.grid, state.player.x, state.player.y, spec.fogRadius);
  return state;
}

/** Starts a campaign run of level n (1..40). */
export function startCampaign(n, campaignSpecs) {
  return startRun('campaign', campaignSpecs[n - 1], undefined);
}

/** Starts today's Daily Rift at the given floor. */
export function startDaily(floor) {
  return startRun('daily', endlessSpec(floor), dailySeed() + floor * 7919);
}

/** Starts an Endless run at the given floor with a fresh seed. */
export function startEndless(floor) {
  return startRun('endless', endlessSpec(floor), randomSeed());
}

/** Attempts one player step; returns true when the step happened. */
export function stepPlayer(state, dx, dy) {
  if (state.phase !== PHASE.PLAYING) return false;
  const p = state.player;
  if (p.moveT < 0.55) return false;
  const nx = p.x + dx;
  const ny = p.y + dy;
  if (!isFloor(state.maze.grid, nx, ny)) return false;
  p.fromX = p.x;
  p.fromY = p.y;
  p.x = nx;
  p.y = ny;
  p.moveT = 0;
  state.steps++;
  sfx.stepSound(state.steps);
  revealAround(state.explored, state.maze.grid, nx, ny, state.spec.fogRadius);
  collectAt(state, nx, ny);
  return true;
}

/** Picks up whatever lies on the player's tile: shards, keys, the exit itself. */
function collectAt(state, x, y) {
  const shardKey = `${x},${y}`;
  if (state.shardsLeft.has(shardKey)) {
    state.shardsLeft.delete(shardKey);
    state.shardsGot++;
    state.score += 100;
    sfx.shardSound();
  }
  const keyIndex = state.keysLeft.findIndex(([kx, ky]) => kx === x && ky === y);
  if (keyIndex >= 0) {
    state.keysLeft.splice(keyIndex, 1);
    state.keysHeld++;
    state.score += 250;
    sfx.keySound();
    if (state.keysLeft.length === 0 && !state.exitOpen) {
      state.exitOpen = true;
      sfx.portalSound();
      say(state, 'The portal is open!');
    } else {
      say(state, `Key ${state.keysHeld} of ${state.spec.keys} — the portal stays chained`);
    }
  }
  if (x === state.maze.exit[0] && y === state.maze.exit[1]) {
    if (state.exitOpen) clearLevel(state);
    else say(state, `Chained shut — ${state.keysLeft.length} key${state.keysLeft.length === 1 ? '' : 's'} still hidden`);
  }
}

/** Shows a HUD message for a few seconds. */
export function say(state, text) {
  state.message = text;
  state.messageUntil = state.elapsedMs + 3200;
}

/** Ends the run in victory: time bonus, stars, and the result the screens display. */
function clearLevel(state) {
  const seconds = state.elapsedMs / 1000;
  const timeBonus = Math.max(0, Math.round((state.parSeconds * 1.6 - seconds) * 10));
  state.score += 500 + timeBonus + state.hearts * 150;
  state.result = {
    seconds,
    steps: state.steps,
    shards: state.shardsGot,
    shardsTotal: state.maze.shards.length,
    catches: state.catches,
    score: state.score,
    stars: starsFor(seconds, state.parSeconds),
    parSeconds: state.parSeconds,
  };
  state.phase = PHASE.CLEARED;
  sfx.clearSound();
}

/** A warden reached the player: lose a heart, respawn at the start, or end the run. */
function caught(state) {
  state.catches++;
  state.hearts--;
  sfx.caughtSound();
  if (state.hearts <= 0) {
    state.phase = PHASE.GAMEOVER;
    state.result = {
      seconds: state.elapsedMs / 1000,
      steps: state.steps,
      shards: state.shardsGot,
      shardsTotal: state.maze.shards.length,
      catches: state.catches,
      score: state.score,
      stars: 0,
      parSeconds: state.parSeconds,
    };
    return;
  }
  const p = state.player;
  p.x = state.maze.start[0];
  p.y = state.maze.start[1];
  p.fromX = p.x;
  p.fromY = p.y;
  p.renderX = p.x;
  p.renderY = p.y;
  p.moveT = 1;
  state.invulnerable = 2500;
  say(state, `Caught! ${state.hearts} heart${state.hearts === 1 ? '' : 's'} left`);
}

/** Advances the run by dtMs: tweens, wardens, shifting walls, the clock. */
export function updateRun(state, dtMs) {
  if (state.phase !== PHASE.PLAYING) return;
  state.elapsedMs += dtMs;
  state.invulnerable = Math.max(0, state.invulnerable - dtMs);

  const p = state.player;
  p.moveT = Math.min(1, p.moveT + dtMs / 140);
  const ease = p.moveT * p.moveT * (3 - 2 * p.moveT);
  p.renderX = p.fromX + (p.x - p.fromX) * ease;
  p.renderY = p.fromY + (p.y - p.fromY) * ease;

  let nearestAlert = 0;
  for (const w of state.wardens) {
    const hit = updateWarden(w, state.maze.grid, [p.x, p.y], dtMs);
    const [wx, wy] = wardenRenderPos(w);
    w.renderX = wx;
    w.renderY = wy;
    nearestAlert = Math.max(nearestAlert, w.alert);
    if (hit && state.invulnerable <= 0) {
      caught(state);
      if (state.phase !== PHASE.PLAYING) return;
    }
  }
  state.pulseTimer -= dtMs;
  if (state.wardens.length > 0 && state.pulseTimer <= 0) {
    sfx.wardenPulse(nearestAlert);
    state.pulseTimer = 900 - nearestAlert * 550;
  }

  if (state.spec.shifting) {
    state.shiftTimer -= dtMs;
    if (state.shiftTimer <= 0) {
      state.shiftTimer = state.spec.shiftEveryMs;
      const flip = shiftWall(state.shiftRng, state.maze.grid, [p.x, p.y], state.maze.exit, state.keysLeft);
      if (flip) {
        state.shifting.set(`${flip.x},${flip.y}`, { at: state.elapsedMs, toWall: flip.toWall });
        sfx.shiftSound();
        say(state, 'The walls shift…');
      }
    }
  }
  for (const [key, s] of state.shifting) {
    if (state.elapsedMs - s.at > 600) state.shifting.delete(key);
  }
}

/** Formats a run time as m:ss.t for the HUD and result screens. */
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
