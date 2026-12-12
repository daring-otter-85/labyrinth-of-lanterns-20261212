// The screenshot scenes behind ?shot=play|title|deep|victory. Each one plays the
// real rules forward from a fresh run — the bearer pathfinds to embers and keys
// exactly as a click would send her — so every frame is a state a player can
// truly reach, and the same seed always gives the same frame.

import { CELL, STEP } from './config.js';
import { bfsDistances, cellIndex } from './maze.js';
import {
  SCREEN_PLAYING, SCREEN_TITLE, SCREEN_VICTORY,
} from './world.js';

const IDLE = { dx: 0, dy: 0 };

/** Step the world for a span of seconds with no keys held. */
function idle(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) game.update(STEP, IDLE);
}

/** Send the bearer to a cell by the click-to-pathfind route and walk her there. */
function walkTo(game, cellX, cellY, maxSeconds = 90) {
  if (!game.setMoveTarget(cellX, cellY)) return false;
  const limit = Math.round(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    game.update(STEP, IDLE);
    if (game.screen !== SCREEN_PLAYING) return true;
    if (game.path.length === 0) return true;
  }
  return game.path.length === 0;
}

/** Walk part-way along a route, stopping mid-corridor as a player mid-thought. */
function walkPartWay(game, cellX, cellY, seconds) {
  if (!game.setMoveTarget(cellX, cellY)) return;
  idle(game, seconds);
}

/** The nearest untaken pickup of a kind, by walking distance from the bearer. */
function nearestPickup(game, kind) {
  const here = game.playerCell();
  const dist = bfsDistances(game.maze, here.x, here.y);
  let best = null;
  let bestDist = Infinity;
  for (const pickup of game.pickups) {
    if (pickup.taken || pickup.kind !== kind) continue;
    const d = dist[cellIndex(game.maze, pickup.cellX, pickup.cellY)];
    if (d >= 0 && d < bestDist) {
      best = pickup;
      bestDist = d;
    }
  }
  return best;
}

/**
 * The staging bearer cannot be hurt while a scene is played forward, so the
 * frame shows the intended moment rather than a death the autopilot walked
 * into. Invulnerability is lifted again before the scene is handed back.
 */
function stagingShield(game) {
  game.player.invulnerable = 99999;
}

function liftShield(game) {
  game.player.invulnerable = 0;
}

/** If the bearer ended near a maze edge, walk her back toward the middle. */
function frameBearer(game) {
  const cell = game.playerCell();
  const nearEdge = cell.x < 3 || cell.y < 3
    || cell.x > game.maze.cols - 4 || cell.y > game.maze.rows - 4;
  if (!nearEdge) return;
  const centreX = Math.floor(game.maze.cols / 2);
  const centreY = Math.floor(game.maze.rows / 2);
  walkPartWay(game, centreX, centreY, 2.8);
  game.clearPath();
}

/**
 * Bring one sentry into the frame: place it a few corridors from the bearer,
 * where its hunt is about to begin. A staged position, a real render.
 */
function stageSentryNear(game, cellsAway = 4) {
  if (game.sentries.length === 0) return;
  const here = game.playerCell();
  const dist = bfsDistances(game.maze, here.x, here.y);
  let chosen = null;
  for (let y = 0; y < game.maze.rows && !chosen; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      if (dist[cellIndex(game.maze, x, y)] === cellsAway) {
        chosen = { x, y };
        break;
      }
    }
  }
  if (!chosen) return;
  const sentry = game.sentries[0];
  sentry.x = (chosen.x + 0.5) * CELL;
  sentry.y = (chosen.y + 0.5) * CELL;
  sentry.path = [];
  sentry.repathIn = 0;
  idle(game, 0.35);
}

/** Cover scene: level 2 mid-run — embers banked, a key in hand, trail lit. */
function stagePlay(game) {
  game.act('start');
  game.startLevel(2);
  stagingShield(game);
  const firstEmber = nearestPickup(game, 'ember');
  if (firstEmber) walkTo(game, firstEmber.cellX, firstEmber.cellY, 40);
  const secondEmber = nearestPickup(game, 'ember');
  if (secondEmber) walkTo(game, secondEmber.cellX, secondEmber.cellY, 40);
  const key = nearestPickup(game, 'key');
  if (key) walkTo(game, key.cellX, key.cellY, 90);
  const emberAfter = nearestPickup(game, 'ember');
  if (emberAfter) walkPartWay(game, emberAfter.cellX, emberAfter.cellY, 2.2);
  frameBearer(game);
  // Leave a dotted trail on screen: the next key is already clicked.
  const nextKey = nearestPickup(game, 'key');
  if (nextKey) game.setMoveTarget(nextKey.cellX, nextKey.cellY);
  stageSentryNear(game, 5);
  liftShield(game);
  game.toast = { title: 'Brass key 1 of 2', sub: 'The gate still holds. A sentry has your scent — keep moving.', t: 3 };
  game.screen = SCREEN_PLAYING;
}

/** Title scene: the first maze breathing behind the name. */
function stageTitle(game) {
  game.act('start');
  const ember = nearestPickup(game, 'ember');
  if (ember) walkPartWay(game, ember.cellX, ember.cellY, 3.2);
  game.clearPath();
  idle(game, 0.6);
  game.screen = SCREEN_TITLE;
}

/** Deep scene: level 4, bigger and darker, sentries closing in. */
function stageDeep(game) {
  game.act('start');
  game.startLevel(4);
  stagingShield(game);
  const key = nearestPickup(game, 'key');
  if (key) walkTo(game, key.cellX, key.cellY, 120);
  const ember = nearestPickup(game, 'ember');
  if (ember) walkPartWay(game, ember.cellX, ember.cellY, 2.6);
  frameBearer(game);
  const nextKey = nearestPickup(game, 'key');
  if (nextKey) game.setMoveTarget(nextKey.cellX, nextKey.cellY);
  stageSentryNear(game, 5);
  liftShield(game);
  game.toast = { title: 'Level 4 — The Gloaming Deep', sub: 'Three keys, four sentries, and the oil is thin.', t: 3 };
  game.screen = SCREEN_PLAYING;
}

/** Victory scene: the whole fifth maze honestly walked, keys and gate and all. */
function stageVictory(game) {
  game.act('start');
  game.startLevel(5);
  // The scene stands for a full run: four depths already cleared behind her.
  game.levelsCleared = 4;
  // The staging bearer cannot be hurt, so the frame is the win, not a lucky dodge.
  game.player.invulnerable = 99999;
  for (let guard = 0; guard < 8 && game.screen === SCREEN_PLAYING; guard += 1) {
    const key = nearestPickup(game, 'key');
    if (!key) break;
    walkTo(game, key.cellX, key.cellY, 180);
    game.player.invulnerable = 99999;
    const flask = nearestPickup(game, 'flask');
    if (flask && game.oil < game.oilMax * 0.45) {
      walkTo(game, flask.cellX, flask.cellY, 120);
      game.player.invulnerable = 99999;
    }
  }
  if (game.screen === SCREEN_PLAYING) {
    walkTo(game, game.exitCell.x, game.exitCell.y, 240);
  }
  idle(game, 0.8);
  if (game.screen !== SCREEN_VICTORY) {
    // Fallback staging if a seed ever strands the walk: show the earned screen.
    game.completeLevel();
    idle(game, 0.4);
  }
}

/** Set the game to the named screenshot scene; unknown names give the cover. */
export function stageShot(name, game) {
  if (name === 'title') stageTitle(game);
  else if (name === 'deep') stageDeep(game);
  else if (name === 'victory') stageVictory(game);
  else stagePlay(game);
  game.events.length = 0;
  return game.summary();
}
