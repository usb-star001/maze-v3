// Screenshot staging: ?shot=title|play|boss|win puts the game into a deterministic scene
// so the entry's screenshots are real renders of this code, framed at their best. The
// staging only moves the player, wardens and camera; it never draws anything the game
// itself cannot draw, and the win shot shows the game's own result screen.

import { CAMPAIGN } from './levels.js';
import { startCampaign, startDaily, stepPlayer, updateRun, PHASE } from './game.js';
import { bfsPath, bfsDistances } from './maze.js';
import { revealAround } from './minimap.js';
import { rotate } from './render.js';

/** Walks the player along the solution path for `steps` tiles (or to a target tile). */
function walkToward(state, target, maxSteps) {
  for (let i = 0; i < maxSteps; i++) {
    const path = bfsPath(state.maze.grid, state.player.x, state.player.y, target[0], target[1]);
    if (!path || path.length < 2) break;
    state.player.moveT = 1;
    stepPlayer(state, path[1][0] - state.player.x, path[1][1] - state.player.y);
    state.player.moveT = 1;
    state.player.renderX = state.player.x;
    state.player.renderY = state.player.y;
    state.elapsedMs += 480; // a brisk step's worth of run time, so staged clocks read true
    if (state.phase !== PHASE.PLAYING) break;
  }
}

/** Simulates a few seconds of play so wardens, timers and fog look mid-run. */
function simulate(state, seconds) {
  for (let t = 0; t < seconds * 1000; t += 50) {
    updateRun(state, 50);
    if (state.phase !== PHASE.PLAYING) break;
  }
}

/** Snaps the camera onto the player so the staged frame is composed, not mid-pan. */
function snapCamera(ui, state) {
  const [rx, ry] = rotate(state.player.renderX, state.player.renderY, ui.view.rotation, state.maze.width, state.maze.height);
  ui.view.camX = rx;
  ui.view.camY = ry;
}

/** Stages the scene named by ?shot= and leaves the game paused on it for the camera. */
export function stageShot(params, ui) {
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? 1);
  if (shot === 'title') {
    ui.begin(startCampaign(1, CAMPAIGN), 1);
    const state = ui.getState();
    walkToward(state, state.maze.exit, 8);
    revealAround(state.explored, state.maze.grid, state.player.x, state.player.y, 8);
    simulate(state, 2);
    snapCamera(ui, state);
    state.phase = PHASE.PAUSED;
    ui.showScreen('title-screen');
    return;
  }
  if (shot === 'play') {
    ui.begin(startCampaign(12, CAMPAIGN), 12);
    const state = ui.getState();
    state.invulnerable = 999999; // staging only: the run poses mid-hunt, uncaught
    walkToward(state, state.maze.exit, 22);
    simulate(state, 4);
    // Keep the hunters in frame but off the player's tile, so both read at a glance.
    const dist = bfsDistances(state.maze.grid, state.player.x, state.player.y);
    for (const w of state.wardens) {
      if (dist[w.y][w.x] >= 6) continue;
      let best = null;
      for (let y = 0; y < state.maze.height; y++) {
        for (let x = 0; x < state.maze.width; x++) {
          const d = dist[y][x];
          if (d < 6 || d > 9) continue;
          const near = Math.abs(x - w.x) + Math.abs(y - w.y);
          if (!best || near < best.near) best = { x, y, near };
        }
      }
      if (best) {
        w.x = best.x;
        w.y = best.y;
        w.fromX = best.x;
        w.fromY = best.y;
        w.renderX = best.x;
        w.renderY = best.y;
        w.alert = 0.7;
      }
    }
    snapCamera(ui, state);
    state.phase = PHASE.PAUSED;
    return;
  }
  if (shot === 'boss') {
    ui.begin(startCampaign(33, CAMPAIGN), 33);
    const state = ui.getState();
    state.invulnerable = 999999; // staging only: the hunter poses, it does not catch
    walkToward(state, state.maze.exit, 16);
    const w = state.wardens[0];
    if (w) {
      const path = bfsPath(state.maze.grid, w.x, w.y, state.player.x, state.player.y);
      if (path && path.length > 8) {
        const [wx, wy] = path[path.length - 8];
        w.x = wx;
        w.y = wy;
        w.fromX = wx;
        w.fromY = wy;
        w.renderX = wx;
        w.renderY = wy;
        w.alert = 0.85;
      }
    }
    revealAround(state.explored, state.maze.grid, state.player.x, state.player.y, 7);
    simulate(state, 0.6);
    snapCamera(ui, state);
    state.phase = PHASE.PAUSED;
    return;
  }
  if (shot === 'win') {
    ui.begin(startDaily(3), 3);
    const state = ui.getState();
    state.invulnerable = 999999; // staging only: the run completes for the camera
    for (const key of [...state.keysLeft]) walkToward(state, key, 999);
    walkToward(state, state.maze.exit, 999);
    simulate(state, 0.3);
    snapCamera(ui, state);
    if (state.phase === PHASE.CLEARED) ui.showResult();
    else state.phase = PHASE.PAUSED;
    return;
  }
  ui.begin(startCampaign(seed, CAMPAIGN), seed);
  ui.getState().phase = PHASE.PAUSED;
}
