// The living labyrinth: one LanternGame holds a whole run — the maze, the bearer
// and her lantern, the keys and embers, the gloom sentries that patrol it, the oil
// that is always burning down, and the score that counts it all. It knows nothing
// about canvas or keys; the renderer draws it and the input layer steers it.

import { CELL, DIFFICULTIES, LEVELS, MAX_LIVES, PLAYER, SCORE, START_LIVES } from './config.js';
import {
  bfsDistances, cellAtPoint, cellCenter, cellIndex, farthestCell, findPath,
  generateMaze, inMaze, wallRects, wallSegments,
} from './maze.js';
import { clamp, createRandom, hashSeed, pick, rangeFloat, shuffle } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAYING = 'playing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';
export const SCREEN_VICTORY = 'victory';

const WALL_THICKNESS = 12;
const SENTRY_RADIUS = 16;
const SENTRY_SIGHT_CELLS = 6;
const TRAP_OIL_DRAIN = 2.6;
const TRAP_SLOW = 0.52;

export class LanternGame {
  constructor(seed = 20261212) {
    this.baseSeed = hashSeed(seed);
    this.difficultyIndex = 1;
    this.screen = SCREEN_TITLE;
    this.helpReturn = SCREEN_TITLE;
    this.best = 0;
    this.time = 0;
    this.events = [];
    this.resetRun();
    this.screen = SCREEN_TITLE;
  }

  get difficulty() {
    return DIFFICULTIES[this.difficultyIndex];
  }

  get levelSpec() {
    return LEVELS[this.level - 1];
  }

  get gateOpen() {
    return this.keysHeld >= this.keysTotal;
  }

  get exploredPercent() {
    const total = this.maze.cols * this.maze.rows;
    return total === 0 ? 0 : Math.round((this.explored.size / total) * 100);
  }

  /** A fresh run from level 1: score, lives and clocks all zeroed. */
  resetRun() {
    this.level = 1;
    this.score = 0;
    this.lives = START_LIVES;
    this.elapsed = 0;
    this.totalEmbers = 0;
    this.totalKeys = 0;
    this.levelsCleared = 0;
    this.startLevel(1);
  }

  /** Begin (or restart) one depth, keeping the run's score and lives. */
  startLevel(level) {
    this.level = Math.min(Math.max(level, 1), LEVELS.length);
    this.levelStartScore = this.score;
    const spec = this.levelSpec;
    const random = createRandom(this.baseSeed ^ Math.imul(this.level, 2654435761));
    this.random = random;
    this.maze = generateMaze(spec.cols, spec.rows, random, spec.braid);
    this.segments = wallSegments(this.maze, CELL);
    this.rects = wallRects(this.maze, CELL, WALL_THICKNESS);
    this.startCell = { x: 0, y: spec.rows - 1 };
    const far = farthestCell(this.maze, this.startCell.x, this.startCell.y);
    this.exitCell = { x: far.x, y: far.y };
    const exitCentre = cellCenter(far.x, far.y, CELL);
    this.exit = { x: exitCentre.x, y: exitCentre.y, cellX: far.x, cellY: far.y };

    const startCentre = cellCenter(this.startCell.x, this.startCell.y, CELL);
    this.player = {
      x: startCentre.x, y: startCentre.y, vx: 0, vy: 0,
      faceX: 1, faceY: 0, walkPhase: 0, moving: false, invulnerable: 0, inBramble: false,
    };
    this.path = [];
    this.pathTarget = null;
    this.explored = new Set();
    this.markExplored();
    this.keysHeld = 0;
    this.keysTotal = spec.keys;
    this.embersGot = 0;
    this.embersTotal = spec.embers;
    this.oilMax = Math.round(spec.oil * this.difficulty.oilScale);
    this.oil = this.oilMax;
    this.levelTime = 0;
    this.lockedToastAt = -10;
    this.shake = 0;
    this.combo = 0;
    this.comboAt = -10;
    this.particles = [];
    this.floaters = [];
    this.toast = { title: `Level ${this.level} — ${spec.name}`, sub: this.objectiveLine(), t: 3.4 };
    this.lastClear = null;
    this.placePickups(spec, random);
    this.placeTraps(spec, random);
    this.placeSentries(spec, random);
    this.placeFireflies(random);
    this.screen = SCREEN_PLAYING;
  }

  objectiveLine() {
    const keyWord = this.keysTotal === 1 ? 'Find the brass key' : `Find ${this.keysTotal} brass keys`;
    return `${keyWord}, then reach the moon gate before the oil runs out.`;
  }

  /** Cells sorted into distance bands from the start, for fair placement. */
  placementBands() {
    const dist = bfsDistances(this.maze, this.startCell.x, this.startCell.y);
    const cells = [];
    let maxDist = 0;
    for (let y = 0; y < this.maze.rows; y += 1) {
      for (let x = 0; x < this.maze.cols; x += 1) {
        const d = dist[cellIndex(this.maze, x, y)];
        if (d > maxDist) maxDist = d;
        cells.push({ x, y, d });
      }
    }
    return { cells, maxDist, dist };
  }

  placePickups(spec, random) {
    const { cells, maxDist } = this.placementBands();
    const taken = new Set([
      cellIndex(this.maze, this.startCell.x, this.startCell.y),
      cellIndex(this.maze, this.exitCell.x, this.exitCell.y),
    ]);
    const claim = (cell) => taken.add(cellIndex(this.maze, cell.x, cell.y));
    const free = (cell) => !taken.has(cellIndex(this.maze, cell.x, cell.y));
    this.pickups = [];

    // Keys hide deep: far from the start, spread from each other, never at the gate.
    const deep = shuffle(random, cells.filter((c) => c.d >= maxDist * 0.45 && free(c)));
    const keyCells = [];
    for (const candidate of deep) {
      if (keyCells.length >= spec.keys) break;
      const spread = keyCells.every((k) => Math.abs(k.x - candidate.x) + Math.abs(k.y - candidate.y) >= 6);
      if (!spread) continue;
      keyCells.push(candidate);
      claim(candidate);
    }
    for (const candidate of deep) {
      if (keyCells.length >= spec.keys) break;
      if (!free(candidate)) continue;
      keyCells.push(candidate);
      claim(candidate);
    }
    for (const cell of keyCells) this.addPickup('key', cell, random);

    // Embers reward wandering: anywhere a few steps in, denser off the direct route.
    const emberPool = shuffle(random, cells.filter((c) => c.d >= 3 && free(c)));
    for (let i = 0; i < Math.min(spec.embers, emberPool.length); i += 1) {
      claim(emberPool[i]);
      this.addPickup('ember', emberPool[i], random);
    }
    this.embersTotal = this.pickups.filter((p) => p.kind === 'ember').length;

    const flaskPool = shuffle(random, cells.filter((c) => c.d >= maxDist * 0.3 && free(c)));
    for (let i = 0; i < Math.min(spec.flasks, flaskPool.length); i += 1) {
      claim(flaskPool[i]);
      this.addPickup('flask', flaskPool[i], random);
    }
    const heartPool = shuffle(random, cells.filter((c) => c.d >= maxDist * 0.55 && free(c)));
    for (let i = 0; i < Math.min(spec.hearts, heartPool.length); i += 1) {
      claim(heartPool[i]);
      this.addPickup('heart', heartPool[i], random);
    }
    this.pickupCells = taken;
  }

  addPickup(kind, cell, random) {
    const centre = cellCenter(cell.x, cell.y, CELL);
    this.pickups.push({
      kind,
      cellX: cell.x,
      cellY: cell.y,
      x: centre.x + rangeFloat(random, -7, 7),
      y: centre.y + rangeFloat(random, -7, 7),
      taken: false,
      phase: random() * Math.PI * 2,
    });
  }

  placeTraps(spec, random) {
    const { cells, maxDist } = this.placementBands();
    const pool = shuffle(random, cells.filter((c) => (
      c.d >= 5 && c.d <= maxDist * 0.9
      && !this.pickupCells.has(cellIndex(this.maze, c.x, c.y))
    )));
    this.traps = pool.slice(0, spec.traps).map((cell) => {
      const centre = cellCenter(cell.x, cell.y, CELL);
      return { cellX: cell.x, cellY: cell.y, x: centre.x, y: centre.y, phase: random() * Math.PI * 2 };
    });
    this.trapCells = new Set(this.traps.map((t) => cellIndex(this.maze, t.cellX, t.cellY)));
  }

  placeSentries(spec, random) {
    const { cells, maxDist } = this.placementBands();
    const pool = shuffle(random, cells.filter((c) => c.d >= maxDist * 0.5));
    this.sentries = [];
    for (let i = 0; i < spec.sentries && i < pool.length; i += 1) {
      const cell = pool[i * 3] ?? pool[i];
      const centre = cellCenter(cell.x, cell.y, CELL);
      this.sentries.push({
        x: centre.x, y: centre.y,
        cellX: cell.x, cellY: cell.y,
        path: [], pathAt: 0, repathIn: random() * 0.5,
        speed: spec.sentrySpeed * this.difficulty.sentryScale * rangeFloat(random, 0.92, 1.08),
        phase: random() * Math.PI * 2,
        hunting: false, faceX: -1,
      });
    }
  }

  placeFireflies(random) {
    this.fireflies = [];
    const count = Math.round(this.maze.cols * this.maze.rows * 0.3);
    for (let i = 0; i < count; i += 1) {
      this.fireflies.push({
        x: random() * this.maze.cols * CELL,
        y: random() * this.maze.rows * CELL,
        phase: random() * Math.PI * 2,
        drift: rangeFloat(random, 4, 11),
      });
    }
  }

  /** The map fills as you go: cells near the lantern become explored for good. */
  markExplored() {
    const here = cellAtPoint(this.player.x, this.player.y, CELL);
    const reach = Math.ceil(PLAYER.exploreRadiusCells);
    for (let y = here.y - reach; y <= here.y + reach; y += 1) {
      for (let x = here.x - reach; x <= here.x + reach; x += 1) {
        if (!inMaze(this.maze, x, y)) continue;
        const dx = x - here.x;
        const dy = y - here.y;
        if (dx * dx + dy * dy <= PLAYER.exploreRadiusCells * PLAYER.exploreRadiusCells) {
          this.explored.add(cellIndex(this.maze, x, y));
        }
      }
    }
  }

  playerCell() {
    const cell = cellAtPoint(this.player.x, this.player.y, CELL);
    return {
      x: Math.min(Math.max(cell.x, 0), this.maze.cols - 1),
      y: Math.min(Math.max(cell.y, 0), this.maze.rows - 1),
    };
  }

  /** Mouse steering: walk the shortest route to a clicked cell. */
  setMoveTarget(cellX, cellY) {
    if (!inMaze(this.maze, cellX, cellY)) return false;
    const here = this.playerCell();
    const route = findPath(this.maze, here.x, here.y, cellX, cellY);
    if (route.length <= 1) return false;
    this.path = route.slice(1);
    this.pathTarget = { x: cellX, y: cellY };
    this.emit('path', this.player.x, this.player.y);
    return true;
  }

  clearPath() {
    this.path = [];
    this.pathTarget = null;
  }

  emit(type, x = 0, y = 0, text = '') {
    this.events.push({ type, x, y, text });
  }

  addScore(base, x, y, label) {
    const points = Math.round(base * this.difficulty.scoreScale);
    this.score += points;
    if (label) this.floaters.push({ x, y: y - 18, text: `+${points}`, t: 0, life: 1.1 });
    return points;
  }

  burst(x, y, colour, count = 14, speed = 90) {
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2;
      const pace = speed * rangeFloat(this.random, 0.3, 1);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * pace,
        vy: Math.sin(angle) * pace - 26,
        t: 0,
        life: rangeFloat(this.random, 0.45, 0.95),
        size: rangeFloat(this.random, 1.6, 3.6),
        colour,
      });
    }
  }

  /** Advance the world one fixed step. input is { dx, dy } in [-1, 1]. */
  update(dt, input = { dx: 0, dy: 0 }) {
    this.time += dt;
    this.updateAmbient(dt);
    if (this.screen !== SCREEN_PLAYING) return;
    this.elapsed += dt;
    this.levelTime += dt;
    if (this.toast.t > 0) this.toast.t -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.player.invulnerable > 0) this.player.invulnerable -= dt;

    this.movePlayer(dt, input);
    this.markExplored();
    this.updateSentries(dt);
    this.collectPickups();
    this.checkExit();
    this.burnOil(dt);
  }

  updateAmbient(dt) {
    for (const particle of this.particles) {
      particle.t += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.92;
      particle.vy = particle.vy * 0.92 - 14 * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const floater of this.floaters) {
      floater.t += dt;
      floater.y -= 34 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.t < f.life);
  }

  movePlayer(dt, input) {
    const player = this.player;
    let dx = input.dx;
    let dy = input.dy;
    if (dx !== 0 || dy !== 0) {
      this.clearPath();
    } else if (this.path.length > 0) {
      const waypoint = cellCenter(this.path[0].x, this.path[0].y, CELL);
      const wx = waypoint.x - player.x;
      const wy = waypoint.y - player.y;
      const distance = Math.hypot(wx, wy);
      if (distance < 7) {
        this.path.shift();
        if (this.path.length === 0) this.pathTarget = null;
      } else {
        dx = wx / distance;
        dy = wy / distance;
      }
    }

    const here = this.playerCell();
    player.inBramble = this.trapCells.has(cellIndex(this.maze, here.x, here.y));
    const pace = PLAYER.speed * (player.inBramble ? TRAP_SLOW : 1);
    const length = Math.hypot(dx, dy);
    player.moving = length > 0.01;
    if (player.moving) {
      dx /= length;
      dy /= length;
      player.faceX = dx;
      player.faceY = dy;
      player.walkPhase += dt * 11;
      player.vx = dx * pace;
      player.vy = dy * pace;
      player.x += player.vx * dt;
      this.resolveWalls(player, PLAYER.radius);
      player.y += player.vy * dt;
      this.resolveWalls(player, PLAYER.radius);
    } else {
      player.vx = 0;
      player.vy = 0;
    }
  }

  /** Push a circle out of every wall rectangle it overlaps. */
  resolveWalls(body, radius) {
    for (const rect of this.rects) {
      if (body.x < rect.x - radius || body.x > rect.x + rect.w + radius) continue;
      if (body.y < rect.y - radius || body.y > rect.y + rect.h + radius) continue;
      const nearestX = Math.min(Math.max(body.x, rect.x), rect.x + rect.w);
      const nearestY = Math.min(Math.max(body.y, rect.y), rect.y + rect.h);
      const dx = body.x - nearestX;
      const dy = body.y - nearestY;
      const distSq = dx * dx + dy * dy;
      if (distSq >= radius * radius) continue;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        body.x = nearestX + (dx / dist) * radius;
        body.y = nearestY + (dy / dist) * radius;
      } else {
        // Centre inside the stone: leave by the shallowest side.
        const left = body.x - rect.x;
        const right = rect.x + rect.w - body.x;
        const top = body.y - rect.y;
        const bottom = rect.y + rect.h - body.y;
        const shallow = Math.min(left, right, top, bottom);
        if (shallow === left) body.x = rect.x - radius;
        else if (shallow === right) body.x = rect.x + rect.w + radius;
        else if (shallow === top) body.y = rect.y - radius;
        else body.y = rect.y + rect.h + radius;
      }
    }
    body.x = clamp(body.x, radius, this.maze.cols * CELL - radius);
    body.y = clamp(body.y, radius, this.maze.rows * CELL - radius);
  }

  updateSentries(dt) {
    const playerCell = this.playerCell();
    const distToPlayer = bfsDistances(this.maze, playerCell.x, playerCell.y);
    for (const sentry of this.sentries) {
      const sentryCell = cellAtPoint(sentry.x, sentry.y, CELL);
      sentry.cellX = Math.min(Math.max(sentryCell.x, 0), this.maze.cols - 1);
      sentry.cellY = Math.min(Math.max(sentryCell.y, 0), this.maze.rows - 1);
      const cellsAway = distToPlayer[cellIndex(this.maze, sentry.cellX, sentry.cellY)];
      sentry.hunting = cellsAway >= 0 && cellsAway <= SENTRY_SIGHT_CELLS;
      sentry.repathIn -= dt;

      const needsRoute = sentry.path.length === 0 || (sentry.hunting && sentry.repathIn <= 0);
      if (needsRoute) {
        sentry.repathIn = 0.55;
        let goal;
        if (sentry.hunting) {
          goal = playerCell;
        } else {
          // Patrol: drift to a cell a few corridors away, never camping the gate.
          const options = [];
          for (let y = 0; y < this.maze.rows; y += 1) {
            for (let x = 0; x < this.maze.cols; x += 1) {
              const d = Math.abs(x - sentry.cellX) + Math.abs(y - sentry.cellY);
              if (d >= 4 && d <= 9) options.push({ x, y });
            }
          }
          goal = options.length > 0 ? pick(this.random, options) : playerCell;
        }
        sentry.path = findPath(this.maze, sentry.cellX, sentry.cellY, goal.x, goal.y).slice(1);
      }

      if (sentry.path.length > 0) {
        const waypoint = cellCenter(sentry.path[0].x, sentry.path[0].y, CELL);
        const wx = waypoint.x - sentry.x;
        const wy = waypoint.y - sentry.y;
        const distance = Math.hypot(wx, wy);
        const pace = sentry.speed * (sentry.hunting ? 1.12 : 0.82);
        if (distance < 6) {
          sentry.path.shift();
        } else {
          sentry.x += (wx / distance) * pace * dt;
          sentry.y += (wy / distance) * pace * dt;
          sentry.faceX = wx >= 0 ? 1 : -1;
        }
      }

      const touch = Math.hypot(sentry.x - this.player.x, sentry.y - this.player.y);
      if (touch < SENTRY_RADIUS + PLAYER.radius - 4 && this.player.invulnerable <= 0) {
        this.hurtBySentry(sentry);
      }
    }
  }

  hurtBySentry(sentry) {
    this.lives -= 1;
    this.shake = 1;
    this.combo = 0;
    this.emit('hurt', this.player.x, this.player.y);
    this.burst(this.player.x, this.player.y, '#b9a7ff', 20, 130);
    if (this.lives <= 0) {
      this.gameOver('The gloom sentries snuffed the lantern.');
      return;
    }
    this.player.invulnerable = PLAYER.invulnerableSeconds;
    this.oil = Math.max(8, this.oil - 6);
    // Knocked clear of the sentry, so the escape starts with a step of room.
    const awayX = this.player.x - sentry.x;
    const awayY = this.player.y - sentry.y;
    const awayLength = Math.hypot(awayX, awayY) || 1;
    this.player.x += (awayX / awayLength) * 30;
    this.player.y += (awayY / awayLength) * 30;
    this.resolveWalls(this.player, PLAYER.radius);
    this.clearPath();
    // The sentry recoils to a far corridor, so one touch never chains into two.
    const { cells, maxDist } = this.placementBands();
    const far = cells.filter((c) => c.d >= maxDist * 0.6);
    const cell = far.length > 0 ? pick(this.random, far) : this.exitCell;
    const centre = cellCenter(cell.x, cell.y, CELL);
    sentry.x = centre.x;
    sentry.y = centre.y;
    sentry.path = [];
    this.toast = { title: 'A sentry found you!', sub: `${this.lives} ${this.lives === 1 ? 'heart' : 'hearts'} left — keep to the light.`, t: 2.4 };
  }

  collectPickups() {
    for (const pickup of this.pickups) {
      if (pickup.taken) continue;
      const distance = Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y);
      if (distance > PLAYER.pickupRadius) continue;
      pickup.taken = true;
      if (pickup.kind === 'ember') {
        this.embersGot += 1;
        this.combo = this.levelTime - this.comboAt < 4 ? this.combo + 1 : 1;
        this.comboAt = this.levelTime;
        this.addScore(SCORE.ember + Math.min(this.combo - 1, 8) * 5, pickup.x, pickup.y, true);
        this.burst(pickup.x, pickup.y, '#ffd76a', 12, 80);
        this.emit('ember', pickup.x, pickup.y);
      } else if (pickup.kind === 'key') {
        this.keysHeld += 1;
        this.totalKeys += 1;
        this.addScore(SCORE.key, pickup.x, pickup.y, true);
        this.burst(pickup.x, pickup.y, '#ffcf4d', 24, 120);
        this.emit('key', pickup.x, pickup.y);
        this.toast = this.gateOpen
          ? { title: 'The moon gate is open!', sub: 'Follow the teal light on your map to the way out.', t: 3 }
          : { title: `Brass key ${this.keysHeld} of ${this.keysTotal}`, sub: 'The gate still holds. Keep searching the deep corridors.', t: 2.6 };
        if (this.gateOpen) this.emit('gate', this.exit.x, this.exit.y);
      } else if (pickup.kind === 'flask') {
        this.oil = Math.min(this.oilMax, this.oil + 22);
        this.addScore(SCORE.flask, pickup.x, pickup.y, true);
        this.burst(pickup.x, pickup.y, '#ffb84d', 16, 90);
        this.emit('flask', pickup.x, pickup.y);
        this.floaters.push({ x: pickup.x, y: pickup.y - 36, text: '+22 oil', t: 0, life: 1.2 });
      } else if (pickup.kind === 'heart') {
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        this.addScore(SCORE.heart, pickup.x, pickup.y, true);
        this.burst(pickup.x, pickup.y, '#ff6b7a', 18, 100);
        this.emit('heart', pickup.x, pickup.y);
      }
    }
  }

  checkExit() {
    const distance = Math.hypot(this.exit.x - this.player.x, this.exit.y - this.player.y);
    if (distance > PLAYER.exitRadius) return;
    if (!this.gateOpen) {
      if (this.levelTime - this.lockedToastAt > 2.5) {
        this.lockedToastAt = this.levelTime;
        const missing = this.keysTotal - this.keysHeld;
        this.toast = {
          title: 'The moon gate is chained shut',
          sub: `${missing} more brass ${missing === 1 ? 'key' : 'keys'} will open it.`,
          t: 2.4,
        };
        this.emit('locked', this.exit.x, this.exit.y);
      }
      return;
    }
    this.completeLevel();
  }

  burnOil(dt) {
    const drain = dt * (this.player.inBramble ? TRAP_OIL_DRAIN : 1);
    const before = this.oil;
    this.oil -= drain;
    if (before > 15 && this.oil <= 15) {
      this.emit('low-oil', this.player.x, this.player.y);
      this.toast = { title: 'The flame is guttering', sub: 'Fifteen seconds of oil — find a flask or the gate.', t: 2.4 };
    }
    if (this.oil > 0) return;
    this.oil = 0;
    this.lives -= 1;
    this.shake = 1;
    this.emit('snuffed', this.player.x, this.player.y);
    if (this.lives <= 0) {
      this.gameOver('The lantern drank its last drop of oil.');
      return;
    }
    // Relight at the entrance with half a flask, keeping keys and embers.
    const centre = cellCenter(this.startCell.x, this.startCell.y, CELL);
    this.player.x = centre.x;
    this.player.y = centre.y;
    this.player.invulnerable = PLAYER.invulnerableSeconds;
    this.clearPath();
    this.oil = Math.round(this.oilMax * 0.5);
    this.toast = { title: 'The lantern went out!', sub: `Relit at the entrance. ${this.lives} ${this.lives === 1 ? 'heart' : 'hearts'} left.`, t: 2.8 };
  }

  completeLevel() {
    const oilBonus = Math.round(this.oil) * SCORE.oilBonusPerSecond;
    const mapBonus = this.exploredPercent * SCORE.exploredBonusPerPercent;
    const clearPoints = this.addScore(SCORE.levelClear, this.exit.x, this.exit.y, false);
    const oilPoints = this.addScore(oilBonus, this.exit.x, this.exit.y, false);
    const mapPoints = this.addScore(mapBonus, this.exit.x, this.exit.y, false);
    this.levelsCleared += 1;
    this.totalEmbers += this.embersGot;
    this.lastClear = {
      level: this.level,
      name: this.levelSpec.name,
      time: this.levelTime,
      embers: this.embersGot,
      embersTotal: this.embersTotal,
      explored: this.exploredPercent,
      oilLeft: Math.ceil(this.oil),
      clearPoints, oilPoints, mapPoints,
      score: this.score,
    };
    this.burst(this.exit.x, this.exit.y, '#5ee6c8', 42, 170);
    this.burst(this.exit.x, this.exit.y, '#ffd76a', 30, 130);
    this.clearPath();
    if (this.level >= LEVELS.length) {
      this.screen = SCREEN_VICTORY;
      this.emit('victory', this.exit.x, this.exit.y);
    } else {
      this.screen = SCREEN_COMPLETE;
      this.emit('complete', this.exit.x, this.exit.y);
    }
  }

  gameOver(reason) {
    this.screen = SCREEN_OVER;
    this.overReason = reason;
    this.clearPath();
    this.emit('over', this.player.x, this.player.y);
  }

  /** Buttons and keys funnel through here, so every screen change is one place. */
  act(action) {
    if (action === 'start') {
      this.resetRun();
      this.emit('start');
    } else if (action === 'next') {
      this.startLevel(this.level + 1);
      this.emit('start');
    } else if (action === 'restart-level') {
      // Restarting replays the depth, it does not farm it: score rewinds too.
      this.score = this.levelStartScore ?? this.score;
      this.startLevel(this.level);
      this.emit('start');
    } else if (action === 'pause' && this.screen === SCREEN_PLAYING) {
      this.screen = SCREEN_PAUSED;
    } else if (action === 'resume' && this.screen === SCREEN_PAUSED) {
      this.screen = SCREEN_PLAYING;
    } else if (action === 'toggle-pause') {
      if (this.screen === SCREEN_PLAYING) this.screen = SCREEN_PAUSED;
      else if (this.screen === SCREEN_PAUSED) this.screen = SCREEN_PLAYING;
    } else if (action === 'help') {
      this.helpReturn = this.screen;
      this.screen = SCREEN_HELP;
    } else if (action === 'close-help') {
      this.screen = this.helpReturn === SCREEN_HELP ? SCREEN_TITLE : this.helpReturn;
    } else if (action === 'title') {
      this.resetRun();
      this.screen = SCREEN_TITLE;
    } else if (action.startsWith('difficulty-')) {
      this.difficultyIndex = Number(action.slice('difficulty-'.length)) || 0;
      this.resetRun();
      this.screen = SCREEN_TITLE;
      this.emit('click');
    }
  }

  /** A compact state summary for play-tests and the screen-reader status line. */
  summary() {
    const cell = this.playerCell();
    return {
      screen: this.screen,
      level: this.level,
      levelName: this.levelSpec.name,
      score: this.score,
      lives: this.lives,
      oil: Math.ceil(this.oil),
      oilMax: this.oilMax,
      elapsed: Math.round(this.elapsed),
      levelTime: Math.round(this.levelTime),
      keys: `${this.keysHeld}/${this.keysTotal}`,
      embers: `${this.embersGot}/${this.embersTotal}`,
      explored: this.exploredPercent,
      playerCell: cell,
      exitCell: this.exitCell,
      sentries: this.sentries.length,
      hunting: this.sentries.filter((s) => s.hunting).length,
      pathLength: this.path.length,
    };
  }
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
