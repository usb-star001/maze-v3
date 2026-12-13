// The map that fills as you go: a top-down minimap with fog of war. Tiles near the player
// are revealed permanently; the exit appears once its tile has been seen, wardens appear
// while they stand on revealed ground. Exploration is progress you can watch.

/** Reveals tiles within a Manhattan radius of (x, y) into the explored set. */
export function revealAround(explored, grid, x, y, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length) {
        explored.add(`${nx},${ny}`);
      }
    }
  }
}

/** How much of the maze has been explored, as a percentage of its floor. */
export function exploredPercent(explored, maze) {
  let seen = 0;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (maze.grid[y][x] === 0 && explored.has(`${x},${y}`)) seen++;
    }
  }
  return Math.round((seen / maze.floorCount) * 100);
}

/** Draws the minimap: revealed floor and walls, keys, the exit, wardens and the player. */
export function drawMinimap(ctx, state) {
  const { maze, palette, player, wardens, explored, keysLeft } = state;
  const size = ctx.canvas.width;
  const cell = size / maze.width;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (!explored.has(`${x},${y}`)) continue;
      ctx.fillStyle = maze.grid[y][x] === 1 ? palette.wallLeft : palette.floorAlt;
      ctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  if (explored.has(`${maze.exit[0]},${maze.exit[1]}`)) {
    ctx.fillStyle = state.exitOpen ? palette.glow : '#9a9a9a';
    ctx.fillRect(maze.exit[0] * cell - 1, maze.exit[1] * cell - 1, cell + 2, cell + 2);
  }
  ctx.fillStyle = '#ffd94d';
  for (const [kx, ky] of keysLeft) {
    if (explored.has(`${kx},${ky}`)) ctx.fillRect(kx * cell, ky * cell, cell, cell);
  }
  ctx.fillStyle = '#ff4d5e';
  for (const w of wardens) {
    if (explored.has(`${w.x},${w.y}`)) {
      ctx.beginPath();
      ctx.arc((w.x + 0.5) * cell, (w.y + 0.5) * cell, Math.max(2, cell * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc((player.x + 0.5) * cell, (player.y + 0.5) * cell, Math.max(2.2, cell * 0.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.glow;
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
}
