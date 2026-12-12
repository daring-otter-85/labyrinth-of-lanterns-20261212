// Maze growing and maze reading: a recursive-backtracker labyrinth with a few
// braided loops knocked through, plus the breadth-first tools the game plays with
// (distances, shortest paths, far corners worth hiding keys in).
//
// A maze is { cols, rows, walls } where walls is a Uint8Array, one byte per cell,
// bits N=1 E=2 S=4 W=8 marking a standing wall on that side. Cell (0,0) is the
// top-left; world pixels put a cell's centre at ((x+0.5)*cell, (y+0.5)*cell).

import { shuffle } from './random.js';

export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

export const DIRECTIONS = [
  { bit: DIR_N, dx: 0, dy: -1, opposite: DIR_S, name: 'north' },
  { bit: DIR_E, dx: 1, dy: 0, opposite: DIR_W, name: 'east' },
  { bit: DIR_S, dx: 0, dy: 1, opposite: DIR_N, name: 'south' },
  { bit: DIR_W, dx: -1, dy: 0, opposite: DIR_E, name: 'west' },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inMaze(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function cellCenter(x, y, cell) {
  return { x: (x + 0.5) * cell, y: (y + 0.5) * cell };
}

export function cellAtPoint(px, py, cell) {
  return { x: Math.floor(px / cell), y: Math.floor(py / cell) };
}

/**
 * Grow a maze. The backtracker carves a perfect maze (exactly one route between
 * any two cells); braiding then removes a share of dead-end walls, opening loops
 * that make chases fair and shortcuts worth hunting for.
 */
export function generateMaze(cols, rows, random, braid = 0.12) {
  const walls = new Uint8Array(cols * rows).fill(DIR_N | DIR_E | DIR_S | DIR_W);
  const visited = new Uint8Array(cols * rows);
  const maze = { cols, rows, walls };
  const stack = [{ x: 0, y: rows - 1 }];
  visited[cellIndex(maze, 0, rows - 1)] = 1;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (inMaze(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    walls[cellIndex(maze, current.x, current.y)] &= ~dir.bit;
    walls[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  // Braid: knock through some dead ends so the labyrinth has loops, not only traps.
  const deadEnds = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const open = openDirections(maze, x, y).length;
      if (open === 1) deadEnds.push({ x, y });
    }
  }
  shuffle(random, deadEnds);
  const toBraid = Math.floor(deadEnds.length * braid);
  for (let i = 0; i < toBraid; i += 1) {
    const { x, y } = deadEnds[i];
    const closed = DIRECTIONS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return inMaze(maze, nx, ny) && (walls[cellIndex(maze, x, y)] & dir.bit) !== 0;
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(random() * closed.length)];
    walls[cellIndex(maze, x, y)] &= ~dir.bit;
    walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
  }

  // A few extra loops through ordinary walls, so a hunted bearer can always
  // break line of sight instead of being herded down one long corridor.
  const extraLoops = Math.floor(cols * rows * braid * 0.3);
  for (let i = 0; i < extraLoops; i += 1) {
    const x = Math.floor(random() * cols);
    const y = Math.floor(random() * rows);
    const closed = DIRECTIONS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return inMaze(maze, nx, ny) && (walls[cellIndex(maze, x, y)] & dir.bit) !== 0;
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(random() * closed.length)];
    walls[cellIndex(maze, x, y)] &= ~dir.bit;
    walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
  }
  return maze;
}

/** The directions with no wall: where a walker may step from this cell. */
export function openDirections(maze, x, y) {
  const byte = maze.walls[cellIndex(maze, x, y)];
  return DIRECTIONS.filter((dir) => (byte & dir.bit) === 0);
}

export function hasWall(maze, x, y, bit) {
  return (maze.walls[cellIndex(maze, x, y)] & bit) !== 0;
}

/** Breadth-first distance (in cells) from a start cell to every cell; -1 if sealed. */
export function bfsDistances(maze, startX, startY) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  dist[cellIndex(maze, startX, startY)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    const here = dist[cellIndex(maze, x, y)];
    for (const dir of openDirections(maze, x, y)) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!inMaze(maze, nx, ny)) continue;
      const at = cellIndex(maze, nx, ny);
      if (dist[at] !== -1) continue;
      dist[at] = here + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** The shortest cell-by-cell route from one cell to another, both ends included. */
export function findPath(maze, startX, startY, goalX, goalY) {
  if (!inMaze(maze, startX, startY) || !inMaze(maze, goalX, goalY)) return [];
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: startX, y: startY }];
  cameFrom[cellIndex(maze, startX, startY)] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const { x, y } = queue[head];
    if (x === goalX && y === goalY) break;
    for (const dir of openDirections(maze, x, y)) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!inMaze(maze, nx, ny)) continue;
      const at = cellIndex(maze, nx, ny);
      if (cameFrom[at] !== -2) continue;
      cameFrom[at] = cellIndex(maze, x, y);
      queue.push({ x: nx, y: ny });
    }
  }
  const goalAt = cellIndex(maze, goalX, goalY);
  if (cameFrom[goalAt] === -2) return [];
  const path = [];
  let at = goalAt;
  while (at !== -1) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
    at = cameFrom[at];
  }
  path.reverse();
  return path;
}

/** The reachable cell farthest (by walking distance) from a start cell. */
export function farthestCell(maze, startX, startY) {
  const dist = bfsDistances(maze, startX, startY);
  let best = { x: startX, y: startY, distance: 0 };
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > best.distance) best = { x, y, distance: d };
    }
  }
  return best;
}

/**
 * Every standing wall as a segment in world pixels, each listed once: the north
 * and west walls of every cell, plus the outer south and east rims. The renderer
 * strokes these; the collision code fattens them into rectangles.
 */
export function wallSegments(maze, cell) {
  const segments = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const left = x * cell;
      const top = y * cell;
      if (hasWall(maze, x, y, DIR_N)) segments.push({ x1: left, y1: top, x2: left + cell, y2: top, cx: x, cy: y });
      if (hasWall(maze, x, y, DIR_W)) segments.push({ x1: left, y1: top, x2: left, y2: top + cell, cx: x, cy: y });
      if (y === maze.rows - 1 && hasWall(maze, x, y, DIR_S)) {
        segments.push({ x1: left, y1: top + cell, x2: left + cell, y2: top + cell, cx: x, cy: y });
      }
      if (x === maze.cols - 1 && hasWall(maze, x, y, DIR_E)) {
        segments.push({ x1: left + cell, y1: top, x2: left + cell, y2: top + cell, cx: x, cy: y });
      }
    }
  }
  return segments;
}

/** Wall segments fattened into solid rectangles of the given thickness. */
export function wallRects(maze, cell, thickness) {
  const half = thickness / 2;
  return wallSegments(maze, cell).map((seg) => ({
    x: Math.min(seg.x1, seg.x2) - half,
    y: Math.min(seg.y1, seg.y2) - half,
    w: Math.abs(seg.x2 - seg.x1) + thickness,
    h: Math.abs(seg.y2 - seg.y1) + thickness,
  }));
}
