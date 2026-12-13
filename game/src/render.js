// Isometric rendering: the maze is drawn as extruded diamond tiles with three shaded wall
// faces, a camera that follows the player, and a view that rotates in 90-degree steps
// (Q / E or drag). Everything is canvas vector drawing — no image assets — so the game
// loads offline from its own files and every screenshot is a render of this code.

export const TILE_W = 64;
export const TILE_H = 32;
export const WALL_H = 42;

/** Rotates grid coordinates by the camera's quarter-turn (0..3). */
export function rotate(x, y, rotation, width, height) {
  switch (rotation & 3) {
    case 0:
      return [x, y];
    case 1:
      return [height - 1 - y, x];
    case 2:
      return [width - 1 - x, height - 1 - y];
    default:
      return [y, width - 1 - x];
  }
}

/** The inverse rotation: screen-grid back to maze-grid (for mouse picking). */
export function unrotate(x, y, rotation, width, height) {
  switch (rotation & 3) {
    case 0:
      return [x, y];
    case 1:
      return [y, height - 1 - x];
    case 2:
      return [width - 1 - x, height - 1 - y];
    default:
      return [width - 1 - y, x];
  }
}

/** Grid to isometric screen coordinates (before camera offset). */
export function iso(x, y) {
  return [(x - y) * (TILE_W / 2), (x + y) * (TILE_H / 2)];
}

/** Screen coordinates back to fractional grid coordinates (before camera offset). */
export function unIso(sx, sy) {
  const gx = sx / TILE_W + sy / TILE_H;
  const gy = sy / TILE_H - sx / TILE_W;
  return [gx, gy];
}

function diamond(ctx, cx, cy, w, h) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

/**
 * Draws one frame. `view` carries the camera (grid position, rotation, rotation tween),
 * `state` the level being played. Tiles outside the explored fog draw dimmed, so the
 * maze reads as a place being discovered, not a diagram.
 */
export function drawFrame(ctx, canvas, state, view, timeMs) {
  const { maze, palette, player, wardens, explored, keysLeft, shardsLeft, exitOpen } = state;
  const { width, height } = maze;
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const [pcx, pcy] = iso(view.camX, view.camY);
  const ox = canvas.width / 2 - pcx;
  const oy = canvas.height / 2 - pcy - 30;
  const rot = view.rotation;

  const drawables = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [rx, ry] = rotate(x, y, rot, width, height);
      drawables.push({ x, y, rx, ry, depth: rx + ry });
    }
  }
  drawables.sort((a, b) => a.depth - b.depth);

  const lift = (x, y) => {
    const s = state.shifting.get(`${x},${y}`);
    if (!s) return maze.grid[y][x] === 1 ? WALL_H : 0;
    const t = Math.min(1, (timeMs - s.at) / 450);
    const e = t * t * (3 - 2 * t);
    return s.toWall ? WALL_H * e : WALL_H * (1 - e);
  };

  for (const tile of drawables) {
    const { x, y, rx, ry } = tile;
    const [sx, sy] = iso(rx, ry);
    const cx = sx + ox;
    const cy = sy + oy;
    if (cx < -90 || cy < -110 || cx > canvas.width + 90 || cy > canvas.height + 90) continue;
    const seen = explored.has(`${x},${y}`);
    const h = lift(x, y);
    const checker = (x + y) % 2 === 0;

    diamond(ctx, cx, cy, TILE_W, TILE_H);
    ctx.fillStyle = seen ? (checker ? palette.floor : palette.floorAlt) : shade(palette.floor, 0.32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.stroke();

    if (h > 1) {
      const top = cy - h;
      ctx.beginPath();
      ctx.moveTo(cx - TILE_W / 2, cy);
      ctx.lineTo(cx, cy + TILE_H / 2);
      ctx.lineTo(cx, top + TILE_H / 2);
      ctx.lineTo(cx - TILE_W / 2, top);
      ctx.closePath();
      ctx.fillStyle = seen ? palette.wallLeft : shade(palette.wallLeft, 0.4);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + TILE_W / 2, cy);
      ctx.lineTo(cx, cy + TILE_H / 2);
      ctx.lineTo(cx, top + TILE_H / 2);
      ctx.lineTo(cx + TILE_W / 2, top);
      ctx.closePath();
      ctx.fillStyle = seen ? palette.wallRight : shade(palette.wallRight, 0.4);
      ctx.fill();
      diamond(ctx, cx, top, TILE_W, TILE_H);
      ctx.fillStyle = seen ? palette.wallTop : shade(palette.wallTop, 0.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.stroke();
    }

    if (x === maze.exit[0] && y === maze.exit[1]) drawPortal(ctx, cx, cy, palette, exitOpen, timeMs);
    if (keysLeft.some(([kx, ky]) => kx === x && ky === y)) drawKey(ctx, cx, cy, timeMs);
    if (shardsLeft.has(`${x},${y}`)) drawShard(ctx, cx, cy, timeMs, x * 7 + y * 13);
  }

  const sprites = [];
  for (const w of wardens) {
    const [rx, ry] = rotate(w.renderX, w.renderY, rot, width, height);
    sprites.push({ kind: 'warden', rx, ry, w });
  }
  {
    const [rx, ry] = rotate(player.renderX, player.renderY, rot, width, height);
    sprites.push({ kind: 'player', rx, ry });
  }
  sprites.sort((a, b) => a.rx + a.ry - (b.rx + b.ry));
  for (const s of sprites) {
    const [sx, sy] = iso(s.rx, s.ry);
    const cx = sx + ox;
    const cy = sy + oy;
    if (s.kind === 'player') drawPlayer(ctx, cx, cy, palette, timeMs, state.invulnerable > 0);
    else drawWarden(ctx, cx, cy, timeMs, s.w.alert);
  }

  drawExitCompass(ctx, canvas, state, view);
}

/** The exit portal: a glowing ring with a light pillar, chained shut until keys are held. */
function drawPortal(ctx, cx, cy, palette, open, timeMs) {
  const pulse = 0.75 + 0.25 * Math.sin(timeMs / 280);
  const grad = ctx.createLinearGradient(cx, cy - 90, cx, cy);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, open ? palette.glow : 'rgba(160,160,160,0.5)');
  ctx.globalAlpha = open ? 0.35 * pulse : 0.15;
  ctx.fillStyle = grad;
  ctx.fillRect(cx - 7, cy - 90, 14, 90);
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 20, 10, 0, 0, Math.PI * 2);
  ctx.strokeStyle = open ? palette.glow : '#9a9a9a';
  ctx.lineWidth = open ? 3 : 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 12 * pulse, 6 * pulse, 0, 0, Math.PI * 2);
  ctx.fillStyle = open ? palette.glow : '#6f6f6f';
  ctx.globalAlpha = open ? 0.85 : 0.5;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (!open) {
    ctx.strokeStyle = '#cfcfcf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - 6);
    ctx.lineTo(cx + 16, cy + 6);
    ctx.moveTo(cx + 16, cy - 6);
    ctx.lineTo(cx - 16, cy + 6);
    ctx.stroke();
  }
}

/** A floating key diamond, bobbing above its tile. */
function drawKey(ctx, cx, cy, timeMs) {
  const bob = Math.sin(timeMs / 300) * 3;
  ctx.save();
  ctx.translate(cx, cy - 16 + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#8a6d1a';
  ctx.fillRect(-6, -6, 12, 12);
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.restore();
}

/** A small collectible shard crystal. */
function drawShard(ctx, cx, cy, timeMs, phase) {
  const bob = Math.sin(timeMs / 380 + phase) * 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 12 + bob);
  ctx.lineTo(cx + 4, cy - 4 + bob);
  ctx.lineTo(cx, cy + 2 + bob);
  ctx.lineTo(cx - 4, cy - 4 + bob);
  ctx.closePath();
  ctx.fillStyle = '#aef3ff';
  ctx.fill();
}

/** The player: a bright prism runner with a soft shadow and a bobbing stride. */
function drawPlayer(ctx, cx, cy, palette, timeMs, invulnerable) {
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 12, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 16 + Math.sin(timeMs / 200) * 2, 7, 0, 0, Math.PI * 2);
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.8;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const bob = Math.abs(Math.sin(timeMs / 150)) * 3;
  const top = cy - 30 - bob;
  ctx.globalAlpha = invulnerable ? 0.55 + 0.3 * Math.sin(timeMs / 60) : 1;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(cx + 10, cy - 8 - bob);
  ctx.lineTo(cx, cy - 2 - bob);
  ctx.lineTo(cx - 10, cy - 8 - bob);
  ctx.closePath();
  ctx.fillStyle = '#f4fbff';
  ctx.fill();
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, top + 10, 3, 0, Math.PI * 2);
  ctx.fillStyle = palette.glow;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The Warden: a tall dark prism with one hunting eye that brightens as it closes in. */
function drawWarden(ctx, cx, cy, timeMs, alert) {
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 15, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  const hover = Math.sin(timeMs / 240) * 2;
  const top = cy - 52 + hover;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(cx + 14, cy - 10 + hover);
  ctx.lineTo(cx, cy - 2 + hover);
  ctx.lineTo(cx - 14, cy - 10 + hover);
  ctx.closePath();
  ctx.fillStyle = '#1b1026';
  ctx.fill();
  ctx.strokeStyle = '#5a3d80';
  ctx.lineWidth = 2;
  ctx.stroke();
  const eyeR = 3 + alert * 2.5 + Math.sin(timeMs / 120) * 0.5;
  ctx.beginPath();
  ctx.arc(cx, top + 16, eyeR, 0, Math.PI * 2);
  ctx.fillStyle = alert > 0.55 ? '#ff4d5e' : '#ffb84d';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, top + 16, eyeR + 4, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,77,94,${0.25 + alert * 0.4})`;
  ctx.stroke();
}

/** A compass arrow at the screen edge pointing toward the exit when it is off-screen. */
function drawExitCompass(ctx, canvas, state, view) {
  const { maze, palette, player } = state;
  const [erx, ery] = rotate(maze.exit[0], maze.exit[1], view.rotation, maze.width, maze.height);
  const [prx, pry] = rotate(player.renderX, player.renderY, view.rotation, maze.width, maze.height);
  const [ex, ey] = iso(erx, ery);
  const [px, py] = iso(prx, pry);
  const dx = ex - px;
  const dy = ey - py;
  if (Math.abs(dx) < canvas.width / 2 - 60 && Math.abs(dy) < canvas.height / 2 - 60) return;
  const angle = Math.atan2(dy, dx);
  const cx = canvas.width / 2 + Math.cos(angle) * (Math.min(canvas.width, canvas.height) / 2 - 46);
  const cy = canvas.height / 2 + Math.sin(angle) * (Math.min(canvas.width, canvas.height) / 2 - 46);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fillStyle = state.exitOpen ? palette.glow : '#9a9a9a';
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', cx, cy + 24);
}

/** Converts a screen click to the maze tile under it (for click-to-move). */
export function pickTile(canvas, state, view, sx, sy) {
  const [pcx, pcy] = iso(view.camX, view.camY);
  const ox = canvas.width / 2 - pcx;
  const oy = canvas.height / 2 - pcy - 30;
  const [gx, gy] = unIso(sx - ox, sy - oy);
  const rx = Math.round(gx);
  const ry = Math.round(gy);
  const [x, y] = unrotate(rx, ry, view.rotation, state.maze.width, state.maze.height);
  return [x, y];
}
