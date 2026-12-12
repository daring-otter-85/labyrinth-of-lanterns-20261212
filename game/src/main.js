// Boot and heartbeat: fit the 1280x800 stage to the window, run the world at a
// fixed 60 steps a second, route clicks to buttons or corridors, turn world
// events into sound, and keep the best score between visits.

import { SoundBank } from './audio.js';
import { BEST_KEY, CELL, LAYOUT, STEP, VIEW } from './config.js';
import { Input } from './input.js';
import { buttonsFor, cameraFor, drawGame } from './render.js';
import { stageShot } from './shots.js';
import {
  LanternGame, SCREEN_COMPLETE, SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED,
  SCREEN_PLAYING, SCREEN_TITLE, SCREEN_VICTORY,
} from './world.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const game = new LanternGame(seedParam === null ? 20261212 : Number(seedParam) || seedParam);
const sound = new SoundBank();

const ui = {
  mouse: { x: -100, y: -100 },
  hoverCell: null,
  muted: false,
  best: 0,
};
try {
  ui.best = Number(window.localStorage.getItem(BEST_KEY)) || 0;
} catch {
  ui.best = 0;
}
game.best = ui.best;

// --- Stage fitting: letterbox the logical stage into whatever window we get. ---
let scale = 1;
let offsetX = 0;
let offsetY = 0;
function fitStage() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  offsetX = (canvas.width - VIEW.width * scale) / 2;
  offsetY = (canvas.height - VIEW.height * scale) / 2;
}
window.addEventListener('resize', fitStage);
fitStage();

function toStage(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070d1d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  drawGame(ctx, game, ui);
}

function rememberBest() {
  if (game.score <= ui.best) return;
  ui.best = game.score;
  game.best = ui.best;
  try {
    window.localStorage.setItem(BEST_KEY, String(ui.best));
  } catch {
    // Private browsing may refuse storage; the run still counts on screen.
  }
}

function drainEvents() {
  for (const event of game.events) sound.play(event.type);
  game.events.length = 0;
}

function handleAction(action) {
  sound.ensure();
  if (action === 'mute') {
    ui.muted = sound.toggleMute();
    return;
  }
  if (action === 'fullscreen') {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
    return;
  }
  if (action === 'confirm') {
    if (game.screen === SCREEN_TITLE || game.screen === SCREEN_OVER || game.screen === SCREEN_VICTORY) game.act('start');
    else if (game.screen === SCREEN_COMPLETE) game.act('next');
    else if (game.screen === SCREEN_PAUSED) game.act('resume');
    else if (game.screen === SCREEN_HELP) game.act('close-help');
  } else if (action === 'escape') {
    if (game.screen === SCREEN_HELP) game.act('close-help');
    else if (game.screen === SCREEN_PLAYING || game.screen === SCREEN_PAUSED) game.act('toggle-pause');
  } else if (action === 'restart') {
    if (game.screen === SCREEN_PLAYING || game.screen === SCREEN_PAUSED) game.act('restart-level');
  } else if (action === 'help') {
    if (game.screen !== SCREEN_HELP) game.act('help');
  } else if (action.startsWith('difficulty-')) {
    if (game.screen === SCREEN_TITLE) game.act(action);
  } else {
    game.act(action);
  }
  drainEvents();
}

function stageToCell(x, y) {
  if (x < LAYOUT.viewX || x > LAYOUT.viewX + LAYOUT.viewW) return null;
  if (y < LAYOUT.viewY || y > LAYOUT.viewY + LAYOUT.viewH) return null;
  const camera = cameraFor(game);
  const cellX = Math.floor((x - LAYOUT.viewX + camera.x) / CELL);
  const cellY = Math.floor((y - LAYOUT.viewY + camera.y) / CELL);
  if (cellX < 0 || cellY < 0 || cellX >= game.maze.cols || cellY >= game.maze.rows) return null;
  return { x: cellX, y: cellY };
}

const input = new Input(canvas, {
  toStage,
  onAction: handleAction,
  onMove(x, y) {
    ui.mouse.x = x;
    ui.mouse.y = y;
    ui.hoverCell = game.screen === SCREEN_PLAYING ? stageToCell(x, y) : null;
  },
  onClick(x, y) {
    sound.ensure();
    ui.mouse.x = x;
    ui.mouse.y = y;
    for (const button of buttonsFor(game)) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        handleAction(button.id);
        return;
      }
    }
    if (game.screen === SCREEN_PLAYING) {
      const cell = stageToCell(x, y);
      if (cell) {
        game.setMoveTarget(cell.x, cell.y);
        drainEvents();
      }
    }
  },
});

// --- Screenshot mode: stage a deterministic scene and paint it synchronously,
// so a headless browser captures the real frame even without animation ticks. ---
const shotName = params.get('shot');
if (shotName) {
  const summary = stageShot(shotName, game);
  draw();
  window.__shotSummary = summary;
  window.__shotReady = true;
}

// A small handle for play-tests: read state, start runs, click cells by number.
window.__game = {
  game,
  summary: () => game.summary(),
  act: (action) => handleAction(action),
  clickCell: (x, y) => game.setMoveTarget(x, y),
  stageShot: (name) => stageShot(name, game),
};

let lastStamp = performance.now();
let accumulator = 0;
let statusAt = 0;
function frame(stamp) {
  const elapsed = Math.min(0.25, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!shotName) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      game.update(STEP, input.direction());
      accumulator -= STEP;
    }
    drainEvents();
    if (game.screen === SCREEN_OVER || game.screen === SCREEN_VICTORY || game.screen === SCREEN_COMPLETE) {
      rememberBest();
    }
    if (stamp - statusAt > 900) {
      statusAt = stamp;
      const s = game.summary();
      statusLine.textContent = `Level ${s.level}, score ${s.score}, oil ${s.oil} seconds, keys ${s.keys}, map ${s.explored} percent charted.`;
    }
  }
  draw();
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
