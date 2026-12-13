// Boot and screens: the title, level select, HUD, pause and result overlays, the camera,
// and saved progress. The maze itself lives in game.js; this file presents it.

import { CAMPAIGN, DEPTHS } from './levels.js';
import { PHASE, startCampaign, startDaily, startEndless, stepPlayer, updateRun, formatTime } from './game.js';
import { drawFrame, pickTile, rotate } from './render.js';
import { drawMinimap, exploredPercent } from './minimap.js';
import { bindInput, screenDirToStep } from './input.js';
import { toggleMute, isMuted, rotateSound } from './audio.js';
import { stageShot } from './shots.js';

const SAVE_KEY = 'prism-warden-save-v1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');
const el = (id) => document.getElementById(id);

let save = loadSave();
let state = null;
let resultShownFor = null;
let view = { camX: 1, camY: 1, rotation: 0, rotationFrom: 0, rotationT: 1 };
let lastFrame = performance.now();
let currentLevel = 1;
let riftFloor = 1;

/** Loads saved progress (stars per level, best rift floor) from localStorage. */
function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? { stars: {}, bestRift: 0, totalScore: 0 };
  } catch {
    return { stars: {}, bestRift: 0, totalScore: 0 };
  }
}

/** Persists progress. */
function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private mode: progress simply does not persist.
  }
}

/** Shows one overlay screen and hides the rest. */
function showScreen(name) {
  for (const id of ['title-screen', 'levels-screen', 'how-screen', 'pause-screen', 'result-screen']) {
    el(id).classList.toggle('hidden', id !== name);
  }
  el('hud').classList.toggle('hidden', name !== null);
}

/** Sizes the canvas to its container at device pixel ratio (capped for performance). */
function resize() {
  const wrap = el('stage');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(wrap.clientWidth * dpr);
  canvas.height = Math.round(wrap.clientHeight * dpr);
  canvas.style.width = `${wrap.clientWidth}px`;
  canvas.style.height = `${wrap.clientHeight}px`;
}

/** Begins a run and points the camera at the player. */
function begin(run, levelNumber) {
  state = run;
  currentLevel = levelNumber;
  view = { camX: run.player.x, camY: run.player.y, rotation: 0, rotationFrom: 0, rotationT: 1 };
  showScreen(null);
  updateHud();
}

/** Rotates the camera a quarter-turn with a short tween. */
function rotateView(delta) {
  if (!state) return;
  view.rotationFrom = view.rotation;
  view.rotation = (view.rotation + delta + 4) % 4;
  view.rotationT = 0;
  rotateSound();
}

/** Updates every HUD readout from the run state. */
function updateHud() {
  if (!state) return;
  el('hud-level').textContent =
    state.mode === 'campaign'
      ? `Level ${state.spec.number} · ${state.spec.name}`
      : `${state.mode === 'daily' ? 'Daily Rift' : 'Endless'} · Floor ${state.spec.number}`;
  el('hud-time').textContent = formatTime(state.elapsedMs / 1000);
  el('hud-par').textContent = `par ${formatTime(state.parSeconds)}`;
  el('hud-steps').textContent = `${state.steps} steps`;
  el('hud-shards').textContent = `◆ ${state.shardsGot}/${state.maze.shards.length}`;
  el('hud-keys').textContent =
    state.spec.keys === 0 ? 'portal open' : `⚷ ${state.keysHeld}/${state.spec.keys}${state.exitOpen ? ' · portal open' : ''}`;
  el('hud-hearts').textContent = '♥'.repeat(state.hearts) + '♡'.repeat(Math.max(0, 3 - state.hearts));
  el('hud-explored').textContent = `map ${exploredPercent(state.explored, state.maze)}%`;
  el('hud-score').textContent = `${state.score} pts`;
  el('hud-message').textContent = state.elapsedMs < state.messageUntil ? state.message : '';
  drawMinimap(minimapCtx, state);
}

/** Fills the result screen from a finished run and saves campaign progress. */
function showResult() {
  const r = state.result;
  const cleared = state.phase === PHASE.CLEARED;
  el('result-title').textContent = cleared
    ? currentLevel === 40 && state.mode === 'campaign'
      ? 'The Warden Heart falls silent'
      : 'Level cleared'
    : 'The Warden got you';
  el('result-stars').textContent = cleared ? '★★★'.slice(0, r.stars) + '☆☆☆'.slice(0, 3 - r.stars) : '☆☆☆';
  el('result-lines').innerHTML = [
    `Time <b>${formatTime(r.seconds)}</b> (par ${formatTime(r.parSeconds)})`,
    `Steps <b>${r.steps}</b> · Shards <b>${r.shards}/${r.shardsTotal}</b> · Caught <b>${r.catches}×</b>`,
    `Score <b>${r.score}</b>`,
  ].join('<br>');
  el('result-next').textContent =
    state.mode === 'campaign'
      ? currentLevel < 40
        ? 'Next level'
        : 'Back to title'
      : 'Deeper floor';
  el('result-next').classList.toggle('hidden', !cleared);
  if (cleared && state.mode === 'campaign') {
    save.stars[currentLevel] = Math.max(save.stars[currentLevel] ?? 0, r.stars);
    save.totalScore += r.score;
    persist();
  }
  if (cleared && state.mode !== 'campaign') {
    save.bestRift = Math.max(save.bestRift, state.spec.number);
    save.totalScore += r.score;
    persist();
  }
  showScreen('result-screen');
}

/** Builds the 40-button level select with stars and locks. */
function buildLevelGrid() {
  const grid = el('level-grid');
  grid.innerHTML = '';
  const unlocked = 1 + Math.max(0, ...Object.keys(save.stars).map(Number));
  CAMPAIGN.forEach((spec) => {
    const b = document.createElement('button');
    b.className = 'level-btn';
    const stars = save.stars[spec.number] ?? 0;
    b.disabled = spec.number > unlocked;
    b.innerHTML = `<b>${spec.number}</b><span>${spec.name}</span><em>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</em>`;
    b.style.borderColor = DEPTHS[spec.depth].glow;
    b.addEventListener('click', () => begin(startCampaign(spec.number, CAMPAIGN), spec.number));
    grid.appendChild(b);
  });
}

/** The render loop: update the run, ease the camera, draw, refresh the HUD. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (!state) return;
  updateRun(state, dt);
  // Winning happens inside stepPlayer (an input handler), not updateRun, so a
  // before/after phase comparison around updateRun misses it and the game
  // freezes on the maze. Show the result once per finished run instead.
  if ((state.phase === PHASE.CLEARED || state.phase === PHASE.GAMEOVER) && resultShownFor !== state) {
    resultShownFor = state;
    showResult();
  }

  const [prx, pry] = rotate(state.player.renderX, state.player.renderY, view.rotation, state.maze.width, state.maze.height);
  view.camX += (prx - view.camX) * Math.min(1, dt / 90);
  view.camY += (pry - view.camY) * Math.min(1, dt / 90);
  view.rotationT = Math.min(1, view.rotationT + dt / 220);
  drawFrame(ctx, canvas, state, view, state.elapsedMs);
  updateHud();
}

/** Wires buttons and input, then opens the title (or a staged screenshot scene). */
function boot() {
  resize();
  window.addEventListener('resize', resize);
  el('btn-play').addEventListener('click', () => {
    const next = Math.min(40, 1 + Math.max(0, ...Object.keys(save.stars).map(Number)));
    begin(startCampaign(next, CAMPAIGN), next);
  });
  el('btn-levels').addEventListener('click', () => {
    buildLevelGrid();
    showScreen('levels-screen');
  });
  el('btn-daily').addEventListener('click', () => {
    riftFloor = 1;
    begin(startDaily(riftFloor), riftFloor);
  });
  el('btn-endless').addEventListener('click', () => {
    riftFloor = 1;
    begin(startEndless(riftFloor), riftFloor);
  });
  el('btn-how').addEventListener('click', () => showScreen('how-screen'));
  el('btn-how-back').addEventListener('click', () => showScreen('title-screen'));
  el('btn-levels-back').addEventListener('click', () => showScreen('title-screen'));
  el('btn-resume').addEventListener('click', () => {
    if (state) state.phase = PHASE.PLAYING;
    showScreen(null);
  });
  el('btn-quit').addEventListener('click', () => showScreen('title-screen'));
  el('result-next').addEventListener('click', () => {
    if (state.mode === 'campaign') {
      if (currentLevel < 40) begin(startCampaign(currentLevel + 1, CAMPAIGN), currentLevel + 1);
      else showScreen('title-screen');
    } else {
      riftFloor++;
      begin(state.mode === 'daily' ? startDaily(riftFloor) : startEndless(riftFloor), riftFloor);
    }
  });
  el('result-retry').addEventListener('click', () => {
    if (state.mode === 'campaign') begin(startCampaign(currentLevel, CAMPAIGN), currentLevel);
    else begin(state.mode === 'daily' ? startDaily(riftFloor) : startEndless(riftFloor), riftFloor);
  });
  el('result-title-btn').addEventListener('click', () => showScreen('title-screen'));
  el('btn-mute').addEventListener('click', () => {
    el('btn-mute').textContent = toggleMute() ? '🔇' : '🔊';
  });
  el('btn-rotate').addEventListener('click', () => rotateView(1));
  el('btn-pause').addEventListener('click', () => {
    if (state && state.phase === PHASE.PLAYING) {
      state.phase = PHASE.PAUSED;
      showScreen('pause-screen');
    }
  });
  for (const [id, dir] of [['pad-up', 'up'], ['pad-down', 'down'], ['pad-left', 'left'], ['pad-right', 'right']]) {
    el(id).addEventListener('click', () => {
      if (!state) return;
      const [sx, sy] = screenDirToStep(dir, view.rotation);
      stepPlayer(state, sx, sy);
    });
  }

  bindInput(
    canvas,
    {
      onStep: (dx, dy) => state && stepPlayer(state, dx, dy),
      onRotate: rotateView,
      onRestart: () => {
        if (!state) return;
        if (state.mode === 'campaign') begin(startCampaign(currentLevel, CAMPAIGN), currentLevel);
        else begin(state.mode === 'daily' ? startDaily(riftFloor) : startEndless(riftFloor), riftFloor);
      },
      onPause: () => {
        if (!state) return;
        if (state.phase === PHASE.PLAYING) {
          state.phase = PHASE.PAUSED;
          showScreen('pause-screen');
        } else if (state.phase === PHASE.PAUSED) {
          state.phase = PHASE.PLAYING;
          showScreen(null);
        }
      },
      onMute: () => {
        el('btn-mute').textContent = toggleMute() ? '🔇' : '🔊';
      },
      onPick: (sx, sy) => {
        if (!state) return;
        const [tx, ty] = pickTile(canvas, state, view, sx, sy);
        const dx = Math.sign(tx - state.player.x);
        const dy = Math.sign(ty - state.player.y);
        if (Math.abs(tx - state.player.x) + Math.abs(ty - state.player.y) === 1) {
          stepPlayer(state, dx, dy);
        }
      },
    },
    () => view.rotation,
  );

  const params = new URLSearchParams(location.search);
  if (params.has('shot')) {
    stageShot(params, { begin, showScreen, showResult, el, getState: () => state, view });
  } else {
    showScreen('title-screen');
    // A living backdrop: level 1 behind the title, gently idling.
    begin(startCampaign(1, CAMPAIGN), 1);
    state.phase = PHASE.PAUSED;
    showScreen('title-screen');
  }
  requestAnimationFrame(frame);
}

boot();
