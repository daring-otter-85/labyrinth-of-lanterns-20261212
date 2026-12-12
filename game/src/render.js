// Painting the night: stone-and-moss walls under a warm lantern, gloom sentries,
// a moon gate, and the panel that maps the labyrinth as it is explored. Pure
// canvas 2D, drawn fresh every frame from the world state — no image assets.

import { CELL, DIFFICULTIES, FONT_TITLE, FONT_UI, LAYOUT, LEVELS, PALETTE, VIEW } from './config.js';
import { DIR_E, DIR_N, DIR_S, DIR_W, cellIndex, hasWall } from './maze.js';
import { cellHash, clamp } from './random.js';
import {
  SCREEN_COMPLETE, SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAYING,
  SCREEN_TITLE, SCREEN_VICTORY, formatTime,
} from './world.js';

/** Camera top-left in world pixels: follows the bearer, clamped to the maze. */
export function cameraFor(game) {
  const worldW = game.maze.cols * CELL;
  const worldH = game.maze.rows * CELL;
  const clampAxis = (focus, view, world) => {
    if (world <= view) return (world - view) / 2;
    return clamp(focus - view / 2, 0, world - view);
  };
  return {
    x: clampAxis(game.player.x, LAYOUT.viewW, worldW),
    y: clampAxis(game.player.y, LAYOUT.viewH, worldH),
  };
}

/** The clickable buttons for the current screen; drawing and clicks share this. */
export function buttonsFor(game) {
  const centre = VIEW.width / 2;
  if (game.screen === SCREEN_TITLE) {
    const buttons = DIFFICULTIES.map((difficulty, i) => ({
      id: `difficulty-${i}`,
      label: difficulty.label,
      sub: difficulty.blurb,
      x: centre - 330 + i * 224,
      y: 472,
      w: 212,
      h: 64,
      selected: game.difficultyIndex === i,
    }));
    buttons.push({ id: 'start', label: 'Light the lantern', sub: 'Enter', x: centre - 170, y: 562, w: 340, h: 62, primary: true });
    buttons.push({ id: 'help', label: 'How to play', sub: 'H', x: centre - 110, y: 640, w: 220, h: 44 });
    return buttons;
  }
  if (game.screen === SCREEN_PAUSED) {
    return [
      { id: 'resume', label: 'Keep walking', sub: 'P', x: centre - 150, y: 392, w: 300, h: 56, primary: true },
      { id: 'restart-level', label: 'Restart this level', sub: 'R', x: centre - 150, y: 464, w: 300, h: 52 },
      { id: 'title', label: 'Back to title', sub: '', x: centre - 150, y: 532, w: 300, h: 52 },
    ];
  }
  if (game.screen === SCREEN_COMPLETE) {
    return [
      { id: 'next', label: `Descend to level ${game.level + 1}`, sub: 'Enter', x: centre - 180, y: 566, w: 360, h: 60, primary: true },
      { id: 'title', label: 'Back to title', sub: '', x: centre - 110, y: 642, w: 220, h: 44 },
    ];
  }
  if (game.screen === SCREEN_OVER || game.screen === SCREEN_VICTORY) {
    return [
      { id: 'start', label: 'Walk it again', sub: 'Enter', x: centre - 160, y: 574, w: 320, h: 60, primary: true },
      { id: 'title', label: 'Back to title', sub: '', x: centre - 110, y: 650, w: 220, h: 44 },
    ];
  }
  if (game.screen === SCREEN_HELP) {
    return [{ id: 'close-help', label: 'Back', sub: 'Esc', x: centre - 100, y: 668, w: 200, h: 50, primary: true }];
  }
  return [];
}

function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function text(ctx, value, x, y, { size = 16, colour = PALETTE.ink, align = 'left', weight = 600, font = FONT_UI, spacing = 0 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function drawBackdrop(ctx, game) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, PALETTE.nightTop);
  gradient.addColorStop(1, PALETTE.nightBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Fixed stars with a slow twinkle, hashed so they never swim.
  for (let i = 0; i < 130; i += 1) {
    const x = cellHash(i, 3, 11) * VIEW.width;
    const y = cellHash(i, 7, 13) * VIEW.height;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(game.time * 0.7 + i * 1.7));
    ctx.globalAlpha = 0.5 * twinkle;
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(x, y, cellHash(i, 5, 17) * 1.5 + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The moon, small in the top-right corner, clear of the HUD text.
  const moonX = 1256;
  const moonY = 30;
  const halo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, 40);
  halo.addColorStop(0, 'rgba(240,246,255,0.5)');
  halo.addColorStop(1, 'rgba(240,246,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eef3ff';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.nightTop;
  ctx.beginPath();
  ctx.arc(moonX + 6, moonY - 3.5, 11, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -3, -7, -11, 0, -5);
  ctx.bezierCurveTo(7, -11, 11, -3, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? PALETTE.heart : 'rgba(157,178,212,0.25)';
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-3.4, -4.6, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawKeyIcon(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.strokeStyle = filled ? PALETTE.key : 'rgba(157,178,212,0.35)';
  ctx.lineWidth = size * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-size * 0.28, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.02, 0);
  ctx.lineTo(size * 0.55, 0);
  ctx.moveTo(size * 0.38, 0);
  ctx.lineTo(size * 0.38, size * 0.3);
  ctx.moveTo(size * 0.55, 0);
  ctx.lineTo(size * 0.55, size * 0.38);
  ctx.stroke();
  ctx.restore();
}

function drawFlame(ctx, x, y, size, flicker) {
  ctx.save();
  ctx.translate(x, y);
  const sway = Math.sin(flicker * 9) * size * 0.08;
  const gradient = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 1.15);
  gradient.addColorStop(0, '#fff3c4');
  gradient.addColorStop(0.45, PALETTE.lantern);
  gradient.addColorStop(1, 'rgba(255,122,40,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(sway, -size);
  ctx.bezierCurveTo(size * 0.62, -size * 0.25, size * 0.5, size * 0.55, 0, size * 0.72);
  ctx.bezierCurveTo(-size * 0.5, size * 0.55, -size * 0.62, -size * 0.25, sway, -size);
  ctx.fill();
  ctx.restore();
}

function pill(ctx, x, y, w, h) {
  roundedRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(19,31,56,0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawHud(ctx, game, ui) {
  const y = LAYOUT.hudY;
  const h = LAYOUT.hudH;
  const mid = y + h / 2;

  pill(ctx, 22, y, 252, h);
  text(ctx, `LEVEL ${game.level} / ${LEVELS.length}`, 44, mid - 11, { size: 13, colour: PALETTE.muted, spacing: 1.6 });
  text(ctx, game.levelSpec.name, 44, mid + 13, { size: 19, weight: 700 });

  pill(ctx, 288, y, 176, h);
  text(ctx, 'SCORE', 310, mid - 11, { size: 13, colour: PALETTE.muted, spacing: 1.6 });
  text(ctx, String(game.score).padStart(6, '0'), 310, mid + 13, { size: 21, weight: 800, colour: PALETTE.ember });

  pill(ctx, 478, y, 148, h);
  text(ctx, 'TIME', 500, mid - 11, { size: 13, colour: PALETTE.muted, spacing: 1.6 });
  text(ctx, formatTime(game.elapsed), 500, mid + 13, { size: 21, weight: 800 });

  pill(ctx, 640, y, 264, h);
  drawFlame(ctx, 668, mid + 2, 15, game.time);
  text(ctx, 'LANTERN OIL', 690, mid - 12, { size: 13, colour: PALETTE.muted, spacing: 1.4 });
  const oilFraction = Math.max(0, game.oil / game.oilMax);
  roundedRect(ctx, 690, mid + 4, 150, 13, 6);
  ctx.fillStyle = 'rgba(10,18,38,0.9)';
  ctx.fill();
  if (oilFraction > 0) {
    roundedRect(ctx, 692, mid + 6, Math.max(8, 146 * oilFraction), 9, 4);
    ctx.fillStyle = oilFraction < 0.22 ? PALETTE.bad : oilFraction < 0.45 ? PALETTE.lanternDeep : PALETTE.oil;
    ctx.fill();
  }
  text(ctx, `${Math.ceil(game.oil)}s`, 850, mid + 10, { size: 16, weight: 800, colour: oilFraction < 0.22 ? PALETTE.bad : PALETTE.ink });

  pill(ctx, 918, y, 238, h);
  for (let i = 0; i < Math.max(3, game.lives); i += 1) {
    drawHeart(ctx, 946 + i * 27, mid, 22, i < game.lives);
  }
  for (let i = 0; i < game.keysTotal; i += 1) {
    drawKeyIcon(ctx, 1092 + i * 28, mid, 23, i < game.keysHeld);
  }

  text(ctx, game.difficulty.label, 1232, mid - 11, { size: 15, weight: 700, align: 'right', colour: PALETTE.muted });
  text(ctx, ui.muted ? 'sound off' : 'sound on', 1232, mid + 13, { size: 12.5, colour: PALETTE.faint, align: 'right' });
}

function drawFloor(ctx, game, camera) {
  const minX = Math.max(0, Math.floor(camera.x / CELL) - 1);
  const minY = Math.max(0, Math.floor(camera.y / CELL) - 1);
  const maxX = Math.min(game.maze.cols - 1, Math.floor((camera.x + LAYOUT.viewW) / CELL) + 1);
  const maxY = Math.min(game.maze.rows - 1, Math.floor((camera.y + LAYOUT.viewH) / CELL) + 1);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const explored = game.explored.has(cellIndex(game.maze, x, y));
      ctx.fillStyle = explored ? PALETTE.floorExplored : ((x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB);
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      // Stone speckles and the odd worn flagstone, fixed per cell.
      for (let s = 0; s < 2; s += 1) {
        const sx = x * CELL + 7 + cellHash(x, y, s * 3 + 1) * (CELL - 14);
        const sy = y * CELL + 7 + cellHash(x, y, s * 5 + 2) * (CELL - 14);
        ctx.globalAlpha = 0.08 + cellHash(x, y, s + 9) * 0.08;
        ctx.fillStyle = explored ? '#9db2d4' : '#5d76a3';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 + cellHash(x, y, s + 4) * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (cellHash(x, y, 21) > 0.86) {
        ctx.strokeStyle = 'rgba(93,118,163,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const cx = x * CELL + CELL / 2;
        const cy = y * CELL + CELL / 2;
        ctx.moveTo(cx - 12, cy + 8);
        ctx.lineTo(cx - 2, cy - 3);
        ctx.lineTo(cx + 11, cy + 5);
        ctx.stroke();
      }
    }
  }
  // Entrance marker: a worn ring where every run begins.
  const startX = (game.startCell.x + 0.5) * CELL;
  const startY = (game.startCell.y + 0.5) * CELL;
  ctx.strokeStyle = 'rgba(255,198,92,0.4)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(startX, startY, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTraps(ctx, game) {
  for (const trap of game.traps) {
    ctx.save();
    ctx.translate(trap.x, trap.y);
    const pulse = 0.75 + 0.25 * Math.sin(game.time * 2.2 + trap.phase);
    ctx.globalAlpha = 0.2 * pulse;
    ctx.fillStyle = PALETTE.bramble;
    ctx.beginPath();
    ctx.ellipse(0, 4, 23, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#8e3a63';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2 + trap.phase;
      const lean = Math.sin(game.time * 1.6 + trap.phase + i) * 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * 15, Math.sin(angle) * 10 + 5);
      ctx.quadraticCurveTo(
        Math.cos(angle) * 8 + lean, -6,
        Math.cos(angle) * 3 + lean * 1.6, -15 - cellHash(trap.cellX, trap.cellY, i) * 7,
      );
      ctx.stroke();
      ctx.fillStyle = PALETTE.bramble;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * 3 + lean * 1.6, -15 - cellHash(trap.cellX, trap.cellY, i) * 7, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWalls(ctx, game, camera) {
  const visible = game.segments.filter((seg) => (
    Math.max(seg.x1, seg.x2) >= camera.x - CELL && Math.min(seg.x1, seg.x2) <= camera.x + LAYOUT.viewW + CELL
    && Math.max(seg.y1, seg.y2) >= camera.y - CELL && Math.min(seg.y1, seg.y2) <= camera.y + LAYOUT.viewH + CELL
  ));
  ctx.lineCap = 'round';
  // Three passes: a deep shadow, the stone body, then a mossy lit crest.
  const passes = [
    { width: 18, dy: 4, colour: () => PALETTE.wallDark },
    { width: 14, dy: 0, colour: (seg) => (cellHash(seg.cx, seg.cy, 31) > 0.5 ? PALETTE.wallStone : PALETTE.wallStoneLight) },
    { width: 3, dy: -5.5, colour: (seg) => (cellHash(seg.cx, seg.cy, 37) > 0.42 ? PALETTE.moss : PALETTE.mossLight) },
  ];
  for (const pass of passes) {
    ctx.lineWidth = pass.width;
    for (const seg of visible) {
      ctx.strokeStyle = pass.colour(seg);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1 + pass.dy);
      ctx.lineTo(seg.x2, seg.y2 + pass.dy);
      ctx.stroke();
    }
  }
  // Moss tufts and pale stones along the crest, hashed so they sit still.
  for (const seg of visible) {
    const along = cellHash(seg.cx, seg.cy, 41);
    if (along < 0.45) continue;
    const x = seg.x1 + (seg.x2 - seg.x1) * along;
    const y = seg.y1 + (seg.y2 - seg.y1) * along - 6;
    ctx.fillStyle = along > 0.75 ? PALETTE.mossLight : PALETTE.moss;
    for (let leaf = 0; leaf < 3; leaf += 1) {
      ctx.beginPath();
      ctx.ellipse(x + (leaf - 1) * 5, y - leaf * 1.6, 4.6, 2.8, (leaf - 1) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPortal(ctx, game) {
  const { x, y } = game.exit;
  const open = game.gateOpen;
  ctx.save();
  ctx.translate(x, y);
  // Beacon: a pillar of moonlight so the way out can be found and seen.
  const beam = ctx.createLinearGradient(0, -150, 0, 10);
  beam.addColorStop(0, 'rgba(94,230,200,0)');
  beam.addColorStop(1, open ? 'rgba(94,230,200,0.34)' : 'rgba(94,230,200,0.16)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.lineTo(-4, -150);
  ctx.lineTo(4, -150);
  ctx.lineTo(13, 12);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 52);
  glow.addColorStop(0, open ? 'rgba(94,230,200,0.55)' : 'rgba(94,230,200,0.28)');
  glow.addColorStop(1, 'rgba(94,230,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch.
  ctx.strokeStyle = '#3d6b8f';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 8, 23, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-23, 8);
  ctx.lineTo(-23, 24);
  ctx.moveTo(23, 8);
  ctx.lineTo(23, 24);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.moss;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 5, 23, Math.PI * 1.08, Math.PI * 1.55);
  ctx.stroke();
  // Swirling doorway.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 8, 19, Math.PI, 0);
  ctx.lineTo(19, 24);
  ctx.lineTo(-19, 24);
  ctx.closePath();
  ctx.clip();
  const door = ctx.createLinearGradient(0, -16, 0, 26);
  door.addColorStop(0, open ? '#b8fff0' : '#2c5f74');
  door.addColorStop(1, open ? PALETTE.portalDeep : '#17394d');
  ctx.fillStyle = door;
  ctx.fillRect(-20, -18, 40, 44);
  ctx.strokeStyle = open ? 'rgba(255,255,255,0.75)' : 'rgba(157,178,212,0.4)';
  ctx.lineWidth = 2.4;
  for (let ring = 0; ring < 3; ring += 1) {
    ctx.beginPath();
    ctx.arc(0, 6, 5 + ring * 5.5, game.time * (1.4 + ring * 0.4) + ring, game.time * (1.4 + ring * 0.4) + ring + 4.2);
    ctx.stroke();
  }
  ctx.restore();
  if (!open) {
    // Chains and a lock for every key still missing.
    ctx.strokeStyle = '#c8d4ea';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-19, -8);
    ctx.lineTo(19, 18);
    ctx.moveTo(19, -8);
    ctx.lineTo(-19, 18);
    ctx.stroke();
    roundedRect(ctx, -8, -2, 16, 15, 3);
    ctx.fillStyle = '#8a6a2f';
    ctx.fill();
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#3a2c10';
    ctx.beginPath();
    ctx.arc(0, 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // A backed label, readable over stone and floor alike, kept inside the maze.
  const labelX = clamp(x, 62, game.maze.cols * CELL - 62);
  roundedRect(ctx, labelX - 58, y + 30, 116, 20, 10);
  ctx.fillStyle = 'rgba(9,17,34,0.85)';
  ctx.fill();
  ctx.strokeStyle = open ? 'rgba(94,230,200,0.7)' : 'rgba(157,178,212,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, open ? 'MOON GATE · OPEN' : 'MOON GATE', labelX, y + 40.5, {
    size: 11.5, weight: 800, align: 'center', colour: open ? PALETTE.portal : PALETTE.ink, spacing: 1,
  });
}

function drawPickups(ctx, game) {
  for (const pickup of game.pickups) {
    if (pickup.taken) continue;
    const bob = Math.sin(game.time * 2.6 + pickup.phase) * 3.2;
    ctx.save();
    ctx.translate(pickup.x, pickup.y + bob);
    if (pickup.kind === 'ember') {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 20);
      glow.addColorStop(0, 'rgba(255,215,106,0.65)');
      glow.addColorStop(1, 'rgba(255,215,106,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(game.time * 1.8 + pickup.phase);
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      for (let point = 0; point < 8; point += 1) {
        const radius = point % 2 === 0 ? 8.5 : 3.4;
        const angle = (point / 8) * Math.PI * 2;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (point === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (pickup.kind === 'key') {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 30);
      glow.addColorStop(0, 'rgba(255,207,77,0.6)');
      glow.addColorStop(1, 'rgba(255,207,77,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(Math.sin(game.time * 2 + pickup.phase) * 0.35 - 0.5);
      ctx.strokeStyle = PALETTE.key;
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-9, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(17, 0);
      ctx.moveTo(10, 0);
      ctx.lineTo(10, 8);
      ctx.moveTo(17, 0);
      ctx.lineTo(17, 10);
      ctx.stroke();
      ctx.fillStyle = '#fff0b8';
      ctx.beginPath();
      ctx.arc(-12, -4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pickup.kind === 'flask') {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 24);
      glow.addColorStop(0, 'rgba(255,184,77,0.5)');
      glow.addColorStop(1, 'rgba(255,184,77,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a4a21';
      roundedRect(ctx, -3.5, -14, 7, 6, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,225,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-3, -9);
      ctx.lineTo(3, -9);
      ctx.bezierCurveTo(10, -2, 11, 4, 8, 10);
      ctx.bezierCurveTo(5, 15, -5, 15, -8, 10);
      ctx.bezierCurveTo(-11, 4, -10, -2, -3, -9);
      ctx.fill();
      ctx.fillStyle = PALETTE.oil;
      ctx.beginPath();
      ctx.ellipse(0, 8, 7.4, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();
      drawFlame(ctx, 0, 6, 6.5, game.time + pickup.phase);
    } else if (pickup.kind === 'heart') {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
      glow.addColorStop(0, 'rgba(255,107,122,0.55)');
      glow.addColorStop(1, 'rgba(255,107,122,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      drawHeart(ctx, 0, 2, 30, true);
    }
    ctx.restore();
  }
}

function drawPath(ctx, game) {
  if (game.path.length === 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,198,92,0.85)';
  game.path.forEach((cell, i) => {
    const x = (cell.x + 0.5) * CELL;
    const y = (cell.y + 0.5) * CELL;
    const pulse = 3.6 + Math.sin(game.time * 6 - i * 0.7) * 1.1;
    ctx.globalAlpha = Math.max(0.35, 0.95 - i * 0.025);
    ctx.beginPath();
    ctx.arc(x, y, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = Math.max(0.3, 0.9 - i * 0.025);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(x, y, pulse * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,198,92,0.85)';
  });
  ctx.globalAlpha = 1;
  if (game.pathTarget) {
    const x = (game.pathTarget.x + 0.5) * CELL;
    const y = (game.pathTarget.y + 0.5) * CELL;
    ctx.strokeStyle = PALETTE.lantern;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 13 + Math.sin(game.time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSentry(ctx, game, sentry) {
  ctx.save();
  ctx.translate(sentry.x, sentry.y + Math.sin(game.time * 3 + sentry.phase) * 3);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
  glow.addColorStop(0, sentry.hunting ? 'rgba(255,107,122,0.4)' : 'rgba(155,132,255,0.36)');
  glow.addColorStop(1, 'rgba(122,99,216,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  // A tattered gloom cloak with a wavy hem.
  const body = ctx.createLinearGradient(0, -22, 0, 24);
  body.addColorStop(0, sentry.hunting ? '#c9b8ff' : '#a794f2');
  body.addColorStop(1, 'rgba(84,62,168,0.72)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, -4, 17, Math.PI, 0);
  ctx.lineTo(17, 14);
  for (let wave = 0; wave < 4; wave += 1) {
    const x = 17 - wave * 8.5;
    ctx.quadraticCurveTo(x - 4.25, 22 + Math.sin(game.time * 7 + sentry.phase + wave * 1.6) * 3.4, x - 8.5, 14);
  }
  ctx.lineTo(-17, -4);
  ctx.closePath();
  ctx.fill();
  // Hollow hood and two watching eyes.
  ctx.fillStyle = 'rgba(24,16,52,0.88)';
  ctx.beginPath();
  ctx.ellipse(sentry.faceX * 2, -8, 10.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const eyeColour = sentry.hunting ? '#ff8a96' : '#d9ccff';
  ctx.fillStyle = eyeColour;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sentry.faceX * 2 + side * 4.4, -9, sentry.hunting ? 2.7 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = eyeColour;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (sentry.hunting) {
    ctx.arc(sentry.faceX * 2, -1, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
  } else {
    ctx.moveTo(sentry.faceX * 2 - 3, -2);
    ctx.lineTo(sentry.faceX * 2 + 3, -2);
  }
  ctx.stroke();
  // Wispy arms reaching for the light.
  ctx.strokeStyle = 'rgba(169,148,242,0.8)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const reach = Math.sin(game.time * 4 + sentry.phase + side) * 3;
    ctx.beginPath();
    ctx.moveTo(side * 14, 2);
    ctx.quadraticCurveTo(side * 23, 6 + reach, side * 20, 14 + reach);
    ctx.stroke();
  }
  ctx.restore();
  if (sentry.hunting) {
    text(ctx, '!', sentry.x, sentry.y - 36, { size: 22, weight: 900, align: 'center', colour: PALETTE.heart });
  }
}

function drawPlayer(ctx, game) {
  const player = game.player;
  const blink = player.invulnerable > 0 && Math.floor(game.time * 12) % 2 === 0;
  ctx.save();
  ctx.translate(player.x, player.y);
  // Her own pool of lantern light, so the hero reads at a glance in any frame.
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 58);
  halo.addColorStop(0, 'rgba(255,205,110,0.5)');
  halo.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,130,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 20, 19, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.scale(1.16, 1.16);
  if (blink) ctx.globalAlpha = 0.45;
  // Soft shadow.
  ctx.fillStyle = 'rgba(4,8,20,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 19, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 2.6 : Math.sin(game.time * 2) * 0.8;
  ctx.translate(0, -bob);
  const lean = player.moving ? Math.sin(player.walkPhase) * 0.05 : 0;
  ctx.rotate(lean);
  const facing = player.faceX < -0.25 ? -1 : 1;
  ctx.scale(facing, 1);
  // Boots stepping under the cloak.
  ctx.fillStyle = '#3a2a1c';
  const step = player.moving ? Math.sin(player.walkPhase) * 7 : 0;
  roundedRect(ctx, -9 + step, 15, 9, 6, 3);
  ctx.fill();
  roundedRect(ctx, 1 - step, 15, 9, 6, 3);
  ctx.fill();
  // Teal cloak with a warm lining.
  const cloak = ctx.createLinearGradient(0, -18, 0, 20);
  cloak.addColorStop(0, '#2e8f86');
  cloak.addColorStop(1, '#17635f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.bezierCurveTo(13, -16, 16, 2, 14, 18);
  ctx.quadraticCurveTo(0, 22, -14, 18);
  ctx.bezierCurveTo(-16, 2, -13, -16, 0, -19);
  ctx.fill();
  ctx.fillStyle = '#f2b04e';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 18);
  ctx.quadraticCurveTo(0, 20, -6, 18);
  ctx.closePath();
  ctx.fill();
  // Scarf tails flying behind.
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -11);
  ctx.quadraticCurveTo(-17, -9 + Math.sin(game.time * 6) * 2.4, -21, -2 + Math.sin(game.time * 6 + 1) * 3);
  ctx.stroke();
  // Hooded head.
  ctx.fillStyle = '#f4c99b';
  ctx.beginPath();
  ctx.arc(1, -15, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath();
  ctx.arc(-1, -18, 9.8, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(8, -12, 4, -21);
  ctx.quadraticCurveTo(-4, -25, -10, -17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.beginPath();
  ctx.arc(5.4, -15, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b96a4a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(5, -10.6, 3, 0.15 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,138,128,0.55)';
  ctx.beginPath();
  ctx.arc(8, -11.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Arm out to the lantern, swinging as she walks.
  const swing = player.moving ? Math.sin(player.walkPhase) * 0.16 : Math.sin(game.time * 2.2) * 0.06;
  ctx.save();
  ctx.translate(9, -4);
  ctx.rotate(swing);
  ctx.strokeStyle = '#1d7a72';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 5);
  ctx.stroke();
  ctx.translate(16, 7);
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -3, 4.6, Math.PI, 0);
  ctx.stroke();
  roundedRect(ctx, -7, -3, 14, 17, 3);
  ctx.fillStyle = 'rgba(255,214,120,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, 14);
  ctx.stroke();
  drawFlame(ctx, 0, 6, 7.5, game.time * 1.4);
  ctx.restore();
  ctx.restore();
}

function drawFireflies(ctx, game, camera) {
  for (const fly of game.fireflies) {
    const x = fly.x + Math.sin(game.time * 0.6 + fly.phase) * fly.drift;
    const y = fly.y + Math.cos(game.time * 0.5 + fly.phase * 1.3) * fly.drift * 0.7;
    if (x < camera.x - 20 || x > camera.x + LAYOUT.viewW + 20) continue;
    if (y < camera.y - 20 || y > camera.y + LAYOUT.viewH + 20) continue;
    const glow = 0.25 + 0.75 * Math.max(0, Math.sin(game.time * 1.7 + fly.phase * 3));
    ctx.globalAlpha = glow * 0.85;
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = glow * 0.22;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMazeView(ctx, game, ui) {
  const camera = cameraFor(game);
  const shakeX = game.shake > 0 ? Math.sin(game.time * 70) * game.shake * 5 : 0;
  const shakeY = game.shake > 0 ? Math.cos(game.time * 63) * game.shake * 4 : 0;

  ctx.save();
  roundedRect(ctx, LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH, 18);
  ctx.clip();
  ctx.fillStyle = '#0d1930';
  ctx.fillRect(LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH);
  ctx.translate(LAYOUT.viewX - camera.x + shakeX, LAYOUT.viewY - camera.y + shakeY);
  drawFloor(ctx, game, camera);
  drawTraps(ctx, game);
  drawPath(ctx, game);
  drawWalls(ctx, game, camera);
  drawPickups(ctx, game);
  drawPortal(ctx, game);
  for (const sentry of game.sentries) drawSentry(ctx, game, sentry);
  drawPlayer(ctx, game);
  drawFireflies(ctx, game, camera);
  for (const particle of game.particles) {
    ctx.globalAlpha = 1 - particle.t / particle.life;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floater of game.floaters) {
    ctx.globalAlpha = 1 - floater.t / floater.life;
    text(ctx, floater.text, floater.x, floater.y, { size: 17, weight: 900, align: 'center', colour: PALETTE.ember });
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Lantern light and night fog, in screen space so the maze stays readable.
  ctx.save();
  roundedRect(ctx, LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH, 18);
  ctx.clip();
  const px = LAYOUT.viewX + game.player.x - camera.x;
  const py = LAYOUT.viewY + game.player.y - camera.y;
  const oilFraction = Math.max(0.25, game.oil / game.oilMax);
  const lightRadius = 300 + oilFraction * 150 + Math.sin(game.time * 7) * 7;
  const fog = ctx.createRadialGradient(px, py, lightRadius * 0.32, px, py, lightRadius * 1.55);
  fog.addColorStop(0, 'rgba(6,10,24,0)');
  fog.addColorStop(0.62, 'rgba(6,10,24,0.16)');
  fog.addColorStop(1, 'rgba(4,7,18,0.58)');
  ctx.fillStyle = fog;
  ctx.fillRect(LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH);
  ctx.globalCompositeOperation = 'lighter';
  const warmth = ctx.createRadialGradient(px, py, 4, px, py, lightRadius);
  warmth.addColorStop(0, 'rgba(255,190,90,0.34)');
  warmth.addColorStop(0.5, 'rgba(255,160,70,0.13)');
  warmth.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = warmth;
  ctx.fillRect(LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH);
  ctx.globalCompositeOperation = 'source-over';
  // A hunting sentry tints the frame edges with warning red.
  if (game.sentries.some((s) => s.hunting) && game.screen === SCREEN_PLAYING) {
    const warn = ctx.createRadialGradient(px, py, LAYOUT.viewH * 0.42, px, py, LAYOUT.viewH * 0.95);
    warn.addColorStop(0, 'rgba(255,80,90,0)');
    warn.addColorStop(1, `rgba(255,80,90,${0.16 + Math.sin(game.time * 6) * 0.05})`);
    ctx.fillStyle = warn;
    ctx.fillRect(LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH);
  }
  ctx.restore();

  roundedRect(ctx, LAYOUT.viewX, LAYOUT.viewY, LAYOUT.viewW, LAYOUT.viewH, 18);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (ui.hoverCell && game.screen === SCREEN_PLAYING) {
    const hx = LAYOUT.viewX + (ui.hoverCell.x + 0.5) * CELL - camera.x;
    const hy = LAYOUT.viewY + (ui.hoverCell.y + 0.5) * CELL - camera.y;
    ctx.strokeStyle = 'rgba(255,198,92,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMinimap(ctx, game, x, y, w, h) {
  roundedRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#0b1529';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const pad = 12;
  const cellW = (w - pad * 2) / game.maze.cols;
  const cellH = (h - pad * 2) / game.maze.rows;
  const size = Math.min(cellW, cellH);
  const originX = x + (w - size * game.maze.cols) / 2;
  const originY = y + (h - size * game.maze.rows) / 2;
  for (let cy = 0; cy < game.maze.rows; cy += 1) {
    for (let cx = 0; cx < game.maze.cols; cx += 1) {
      if (!game.explored.has(cellIndex(game.maze, cx, cy))) continue;
      ctx.fillStyle = '#2a4470';
      ctx.fillRect(originX + cx * size + 0.6, originY + cy * size + 0.6, size - 1.2, size - 1.2);
    }
  }
  ctx.strokeStyle = '#7fa6d9';
  ctx.lineWidth = Math.max(1.2, size * 0.16);
  ctx.lineCap = 'round';
  for (let cy = 0; cy < game.maze.rows; cy += 1) {
    for (let cx = 0; cx < game.maze.cols; cx += 1) {
      if (!game.explored.has(cellIndex(game.maze, cx, cy))) continue;
      const left = originX + cx * size;
      const top = originY + cy * size;
      ctx.beginPath();
      if (hasWall(game.maze, cx, cy, DIR_N)) { ctx.moveTo(left, top); ctx.lineTo(left + size, top); }
      if (hasWall(game.maze, cx, cy, DIR_W)) { ctx.moveTo(left, top); ctx.lineTo(left, top + size); }
      if (cy === game.maze.rows - 1 && hasWall(game.maze, cx, cy, DIR_S)) { ctx.moveTo(left, top + size); ctx.lineTo(left + size, top + size); }
      if (cx === game.maze.cols - 1 && hasWall(game.maze, cx, cy, DIR_E)) { ctx.moveTo(left + size, top); ctx.lineTo(left + size, top + size); }
      ctx.stroke();
    }
  }
  const dot = (cellX, cellY, colour, radius) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(originX + (cellX + 0.5) * size, originY + (cellY + 0.5) * size, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const pickup of game.pickups) {
    if (pickup.taken) continue;
    if (!game.explored.has(cellIndex(game.maze, pickup.cellX, pickup.cellY))) continue;
    if (pickup.kind === 'key') dot(pickup.cellX, pickup.cellY, PALETTE.key, 3.6);
    else if (pickup.kind === 'flask') dot(pickup.cellX, pickup.cellY, PALETTE.oil, 2.6);
    else if (pickup.kind === 'heart') dot(pickup.cellX, pickup.cellY, PALETTE.heart, 3);
  }
  // The moon gate's light is always sensed; keys must be found to be mapped.
  const exitX = originX + (game.exitCell.x + 0.5) * size;
  const exitY = originY + (game.exitCell.y + 0.5) * size;
  ctx.save();
  ctx.translate(exitX, exitY);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = PALETTE.portal;
  const diamond = 5 + Math.sin(game.time * 4) * 1.1;
  ctx.fillRect(-diamond / 2, -diamond / 2, diamond, diamond);
  ctx.restore();
  const playerCellX = Math.floor(game.player.x / CELL);
  const playerCellY = Math.floor(game.player.y / CELL);
  ctx.strokeStyle = 'rgba(255,198,92,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(originX + (playerCellX + 0.5) * size, originY + (playerCellY + 0.5) * size, 6 + Math.sin(game.time * 5) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  dot(playerCellX, playerCellY, PALETTE.lantern, 3.8);
}

function checkLine(ctx, x, y, done, label) {
  ctx.save();
  roundedRect(ctx, x, y - 10, 20, 20, 6);
  ctx.fillStyle = done ? 'rgba(127,224,168,0.2)' : 'rgba(10,18,38,0.7)';
  ctx.fill();
  ctx.strokeStyle = done ? PALETTE.good : PALETTE.faint;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (done) {
    ctx.strokeStyle = PALETTE.good;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 4.5, y);
    ctx.lineTo(x + 8.5, y + 4.5);
    ctx.lineTo(x + 15.5, y - 5);
    ctx.stroke();
  }
  ctx.restore();
  text(ctx, label, x + 30, y, { size: 16, colour: done ? PALETTE.good : PALETTE.ink, weight: done ? 700 : 600 });
}

function drawSidebar(ctx, game) {
  const x = LAYOUT.sideX;
  const y = LAYOUT.sideY;
  const w = LAYOUT.sideW;
  roundedRect(ctx, x, y, w, LAYOUT.sideH, 18);
  ctx.fillStyle = 'rgba(19,31,56,0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  text(ctx, 'EXPLORED MAP', x + 22, y + 30, { size: 14, colour: PALETTE.muted, spacing: 2, weight: 800 });
  text(ctx, `${game.exploredPercent}% charted`, x + w - 22, y + 30, { size: 15, colour: PALETTE.portal, align: 'right', weight: 800 });
  drawMinimap(ctx, game, x + 18, y + 50, w - 36, 238);

  let cursor = y + 322;
  text(ctx, 'THE WAY OUT', x + 22, cursor, { size: 14, colour: PALETTE.muted, spacing: 2, weight: 800 });
  cursor += 34;
  checkLine(ctx, x + 22, cursor, game.gateOpen, `Brass keys  ${game.keysHeld} / ${game.keysTotal}`);
  cursor += 34;
  checkLine(ctx, x + 22, cursor, false, game.gateOpen ? 'Reach the open moon gate' : 'Unlock the moon gate');
  cursor += 34;
  checkLine(ctx, x + 22, cursor, game.embersGot >= game.embersTotal, `Embers gathered  ${game.embersGot} / ${game.embersTotal}`);
  cursor += 46;

  text(ctx, 'IN THE DARK', x + 22, cursor, { size: 14, colour: PALETTE.muted, spacing: 2, weight: 800 });
  cursor += 30;
  const legend = [
    ['key', 'Brass key — opens the gate'],
    ['ember', 'Ember — 50 pts, chains pay more'],
    ['flask', 'Oil flask — +22 seconds of light'],
    ['ghost', 'Gloom sentry — avoid its touch'],
    ['bramble', 'Bramble — slows you, drinks oil'],
  ];
  for (const [kind, label] of legend) {
    const iconX = x + 34;
    if (kind === 'key') drawKeyIcon(ctx, iconX, cursor, 22, true);
    else if (kind === 'ember') {
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.arc(iconX, cursor, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'flask') drawFlame(ctx, iconX, cursor, 10, game.time);
    else if (kind === 'ghost') {
      ctx.fillStyle = PALETTE.ghost;
      ctx.beginPath();
      ctx.arc(iconX, cursor - 2, 9, Math.PI, 0);
      ctx.lineTo(iconX + 9, cursor + 9);
      ctx.lineTo(iconX - 9, cursor + 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#241a4d';
      ctx.beginPath();
      ctx.arc(iconX - 3, cursor - 3, 1.8, 0, Math.PI * 2);
      ctx.arc(iconX + 3, cursor - 3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = PALETTE.bramble;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(iconX + i * 7, cursor + 8);
        ctx.quadraticCurveTo(iconX + i * 4, cursor - 2, iconX + i * 8, cursor - 9);
        ctx.stroke();
      }
    }
    text(ctx, label, x + 58, cursor, { size: 15, colour: PALETTE.ink });
    cursor += 29;
  }
  cursor += 12;
  text(ctx, 'WASD / arrows — walk    Click — pathfind', x + 22, cursor, { size: 14.5, colour: PALETTE.muted });
  cursor += 24;
  text(ctx, 'P pause · R restart · M sound · H help · F full', x + 22, cursor, { size: 14.5, colour: PALETTE.muted });
}

function drawToast(ctx, game) {
  if (game.toast.t <= 0 || game.screen !== SCREEN_PLAYING) return;
  const alpha = Math.min(1, game.toast.t / 0.6);
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = 560;
  const x = LAYOUT.viewX + (LAYOUT.viewW - w) / 2;
  // Keep clear of the bearer: toast at the far end of the viewport from her.
  const camera = cameraFor(game);
  const playerScreenY = game.player.y - camera.y;
  const y = playerScreenY > LAYOUT.viewH / 2
    ? LAYOUT.viewY + 18
    : LAYOUT.viewY + LAYOUT.viewH - 86;
  roundedRect(ctx, x, y, w, 66, 14);
  ctx.fillStyle = 'rgba(13,24,46,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,198,92,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, game.toast.title, x + w / 2, y + 22, { size: 20, weight: 800, align: 'center', colour: PALETTE.lantern });
  text(ctx, game.toast.sub, x + w / 2, y + 47, { size: 15, align: 'center', colour: PALETTE.muted });
  ctx.restore();
}

function drawButtons(ctx, game, ui) {
  for (const button of buttonsFor(game)) {
    const hovered = ui.mouse.x >= button.x && ui.mouse.x <= button.x + button.w
      && ui.mouse.y >= button.y && ui.mouse.y <= button.y + button.h;
    roundedRect(ctx, button.x, button.y, button.w, button.h, 14);
    if (button.primary) {
      const gradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
      gradient.addColorStop(0, hovered ? '#ffd76a' : '#ffc65c');
      gradient.addColorStop(1, hovered ? '#ffab3c' : '#f59a2e');
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = '#ffe1a0';
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 - (button.sub ? 8 : 0), {
        size: 21, weight: 900, align: 'center', colour: '#3a2708',
      });
      if (button.sub) {
        text(ctx, button.sub, button.x + button.w / 2, button.y + button.h / 2 + 17, {
          size: 13, weight: 700, align: 'center', colour: 'rgba(58,39,8,0.72)',
        });
      }
    } else {
      ctx.fillStyle = button.selected ? 'rgba(255,198,92,0.18)' : hovered ? 'rgba(53,100,140,0.5)' : 'rgba(19,31,56,0.9)';
      ctx.fill();
      ctx.strokeStyle = button.selected ? PALETTE.lantern : PALETTE.panelEdge;
      ctx.lineWidth = button.selected ? 2.4 : 1.6;
      ctx.stroke();
      text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 - (button.sub ? 10 : 0), {
        size: 19, weight: 800, align: 'center', colour: button.selected ? PALETTE.lantern : PALETTE.ink,
      });
      if (button.sub) {
        text(ctx, button.sub, button.x + button.w / 2, button.y + button.h / 2 + 15, {
          size: 13.5, align: 'center', colour: PALETTE.muted,
        });
      }
    }
  }
}

function dimStage(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(5,9,20,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, game, ui) {
  dimStage(ctx, 0.52);
  const centre = VIEW.width / 2;
  drawFlame(ctx, centre, 128, 34, game.time);
  text(ctx, 'LABYRINTH', centre, 196, { size: 76, weight: 700, align: 'center', font: FONT_TITLE, spacing: 6 });
  text(ctx, 'of Lanterns', centre, 256, { size: 44, weight: 400, align: 'center', font: FONT_TITLE, colour: PALETTE.lantern });
  text(ctx, 'Five moonlit mazes. Brass keys, gloom sentries, and one lantern burning down.', centre, 308, {
    size: 19, align: 'center', colour: PALETTE.muted,
  });
  text(ctx, 'Walk with WASD or arrows — or click a corridor and let the lantern pathfind.', centre, 338, {
    size: 17, align: 'center', colour: PALETTE.muted,
  });
  if (ui.best > 0) {
    text(ctx, `Best score  ${ui.best}`, centre, 380, { size: 17, weight: 800, align: 'center', colour: PALETTE.ember });
  }
  text(ctx, 'CHOOSE YOUR NIGHT', centre, 440, { size: 14, weight: 800, align: 'center', colour: PALETTE.muted, spacing: 2.4 });
  drawButtons(ctx, game, ui);
  text(ctx, 'P pause · R restart · M sound · H help', centre, 726, { size: 15, align: 'center', colour: PALETTE.faint });
}

function drawHelp(ctx, game, ui) {
  dimStage(ctx, 0.78);
  const centre = VIEW.width / 2;
  const panelX = centre - 430;
  roundedRect(ctx, panelX, 92, 860, 556, 20);
  ctx.fillStyle = 'rgba(19,31,56,0.97)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'How to play', centre, 142, { size: 40, weight: 700, align: 'center', font: FONT_TITLE, colour: PALETTE.lantern });
  const lines = [
    ['The goal', 'Find every brass key in the maze, then step through the moon gate.'],
    ['The lantern', 'Oil burns down every second. Flasks refill it; at zero you lose a heart'],
    ['', 'and relight at the entrance, keeping your keys.'],
    ['Walking', 'WASD or arrow keys walk freely. Click any corridor and the bearer'],
    ['', 'pathfinds there along the dotted lantern trail.'],
    ['The map', 'The panel charts every corridor your light has touched. The teal'],
    ['', 'diamond is the moon gate; keys appear once your light finds them.'],
    ['Sentries', 'Gloom sentries patrol, then hunt when you are near. A touch costs'],
    ['', 'a heart and six seconds of oil. Bramble slows you and drinks oil.'],
    ['Scoring', 'Embers chain for more, keys pay 200, and clearing a level banks'],
    ['', 'the oil and map you have left. Five levels deep is victory.'],
    ['Keys', 'P pause · R restart level · M sound · H help · 1/2/3 difficulty'],
  ];
  let y = 196;
  for (const [label, line] of lines) {
    if (label) text(ctx, label, panelX + 52, y, { size: 17, weight: 800, colour: PALETTE.portal });
    text(ctx, line, panelX + 196, y, { size: 17, colour: PALETTE.ink });
    y += 34;
  }
  drawButtons(ctx, game, ui);
}

function statRows(ctx, rows, centre, startY) {
  let y = startY;
  for (const [label, value] of rows) {
    text(ctx, label, centre - 190, y, { size: 17, colour: PALETTE.muted });
    text(ctx, value, centre + 190, y, { size: 18, weight: 800, align: 'right', colour: PALETTE.ink });
    y += 34;
  }
  return y;
}

function drawComplete(ctx, game, ui) {
  dimStage(ctx, 0.6);
  const centre = VIEW.width / 2;
  const clear = game.lastClear;
  drawFlame(ctx, centre, 150, 28, game.time);
  text(ctx, clear ? `${clear.name} cleared` : 'Level cleared', centre, 212, {
    size: 48, weight: 700, align: 'center', font: FONT_TITLE, colour: PALETTE.portal,
  });
  text(ctx, `Level ${game.level} of ${LEVELS.length} — the labyrinth deepens`, centre, 256, {
    size: 18, align: 'center', colour: PALETTE.muted,
  });
  if (clear) {
    statRows(ctx, [
      ['Time in the maze', formatTime(clear.time)],
      ['Embers gathered', `${clear.embers} / ${clear.embersTotal}`],
      ['Map charted', `${clear.explored}%  (+${clear.mapPoints})`],
      ['Oil to spare', `${clear.oilLeft}s  (+${clear.oilPoints})`],
      ['Gate bonus', `+${clear.clearPoints}`],
      ['Score so far', String(clear.score)],
    ], centre, 312);
  }
  drawButtons(ctx, game, ui);
}

function drawEnd(ctx, game, ui, victory) {
  dimStage(ctx, 0.66);
  const centre = VIEW.width / 2;
  drawFlame(ctx, centre, 138, victory ? 36 : 24, game.time);
  text(ctx, victory ? 'Dawn over the labyrinth' : 'The lantern goes out', centre, 208, {
    size: 52, weight: 700, align: 'center', font: FONT_TITLE, colour: victory ? PALETTE.lantern : PALETTE.heart,
  });
  text(ctx, victory
    ? 'Every gate opened, every sentry outwalked. The way home is lit.'
    : (game.overReason ?? 'The maze keeps its secret tonight.'), centre, 254, {
    size: 19, align: 'center', colour: PALETTE.muted,
  });
  statRows(ctx, [
    ['Final score', String(game.score)],
    ['Best score', String(Math.max(ui.best, game.score))],
    ['Levels cleared', `${game.levelsCleared} / ${LEVELS.length}`],
    ['Time walking', formatTime(game.elapsed)],
    ['Brass keys found', String(game.totalKeys)],
    ['Difficulty', game.difficulty.label],
  ], centre, 318);
  drawButtons(ctx, game, ui);
}

function drawPaused(ctx, game, ui) {
  dimStage(ctx, 0.66);
  const centre = VIEW.width / 2;
  text(ctx, 'Paused', centre, 300, { size: 54, weight: 700, align: 'center', font: FONT_TITLE, colour: PALETTE.lantern });
  text(ctx, 'The lantern waits. The oil does not burn.', centre, 348, { size: 18, align: 'center', colour: PALETTE.muted });
  drawButtons(ctx, game, ui);
}

/** Draw one whole frame: backdrop, HUD, maze, map panel, and any overlay. */
export function drawGame(ctx, game, ui) {
  drawBackdrop(ctx, game);
  drawHud(ctx, game, ui);
  drawMazeView(ctx, game, ui);
  drawSidebar(ctx, game);
  drawToast(ctx, game);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game, ui);
  else if (game.screen === SCREEN_HELP) drawHelp(ctx, game, ui);
  else if (game.screen === SCREEN_PAUSED) drawPaused(ctx, game, ui);
  else if (game.screen === SCREEN_COMPLETE) drawComplete(ctx, game, ui);
  else if (game.screen === SCREEN_OVER) drawEnd(ctx, game, ui, false);
  else if (game.screen === SCREEN_VICTORY) drawEnd(ctx, game, ui, true);
}
