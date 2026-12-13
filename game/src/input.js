// Input: keyboard (WASD and arrows, camera-relative), mouse (click a neighbouring tile
// to step, drag to rotate), touch (swipe to step, on-screen buttons), and the action keys
// Q/E rotate, R restart, P pause, M mute. Input only reports intentions; game.js decides.

const KEY_DIRS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

/**
 * Maps a screen direction to a maze step under the camera's rotation.
 * The mapping is screen-relative: "up" always steps to the tile that renders
 * up-screen (the up-right tile of the iso diamond), whatever the rotation.
 * render.js rotates maze coords into view coords, so input must apply the
 * inverse rotation to the step — applying the same rotation instead inverts
 * movement on quarter-turned views (W would step down-screen).
 */
export function screenDirToStep(dir, rotation) {
  const base = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[dir];
  let [dx, dy] = base;
  for (let i = 0; i < (rotation & 3); i++) {
    [dx, dy] = [dy, -dx];
  }
  return [dx, dy];
}

/**
 * Wires all input sources to a handlers object:
 * { onStep(dx, dy), onRotate(delta), onRestart(), onPause(), onMute(), onPick(sx, sy) }.
 * Returns a function that unwires everything.
 */
export function bindInput(canvas, handlers, getRotation) {
  const held = new Set();
  let repeatTimer = null;

  const fireHeld = () => {
    const dir = [...held].pop();
    if (!dir) return;
    const [dx, dy] = screenDirToStep(dir, getRotation());
    handlers.onStep(dx, dy);
  };

  const onKeyDown = (e) => {
    if (e.code === 'KeyQ') return handlers.onRotate(-1);
    if (e.code === 'KeyE') return handlers.onRotate(1);
    if (e.code === 'KeyR') return handlers.onRestart();
    if (e.code === 'KeyP' || e.code === 'Escape') return handlers.onPause();
    if (e.code === 'KeyM') return handlers.onMute();
    const dir = KEY_DIRS[e.code];
    if (dir) {
      e.preventDefault();
      if (!held.has(dir)) {
        held.add(dir);
        fireHeld();
        clearInterval(repeatTimer);
        repeatTimer = setInterval(fireHeld, 150);
      }
    }
  };
  const onKeyUp = (e) => {
    const dir = KEY_DIRS[e.code];
    if (dir) {
      held.delete(dir);
      if (held.size === 0) clearInterval(repeatTimer);
    }
  };

  let dragStart = null;
  const onPointerDown = (e) => {
    dragStart = [e.clientX, e.clientY];
  };
  const onPointerUp = (e) => {
    if (!dragStart) return;
    const dx = e.clientX - dragStart[0];
    const dy = e.clientY - dragStart[1];
    dragStart = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      handlers.onRotate(dx > 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dy) > 40 || Math.abs(dx) > 40) {
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      const [sx, sy] = screenDirToStep(dir, getRotation());
      handlers.onStep(sx, sy);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    handlers.onPick(e.clientX - rect.left, e.clientY - rect.top);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    clearInterval(repeatTimer);
  };
}
