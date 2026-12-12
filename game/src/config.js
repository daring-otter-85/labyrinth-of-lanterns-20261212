// Labyrinth of Lanterns — every tuning number, layout box and colour in one place.
// The playfield is a fixed 1280x800 logical stage; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 800 };

/** Screen layout: a HUD strip on top, the maze viewport left, a map panel right. */
export const LAYOUT = {
  hudY: 14,
  hudH: 54,
  viewX: 22,
  viewY: 84,
  viewW: 886,
  viewH: 692,
  sideX: 926,
  sideY: 84,
  sideW: 332,
  sideH: 692,
};

/** One maze cell, in world pixels. Corridors are one cell wide. */
export const CELL = 52;

/** The simulation's fixed step, in seconds: 60 updates a second at any refresh rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  speed: 232,
  invulnerableSeconds: 1.6,
  pickupRadius: 31,
  exitRadius: 30,
  exploreRadiusCells: 2.0,
};

export const START_LIVES = 3;
export const MAX_LIVES = 5;

/**
 * Five hand-tuned depths. Mazes grow, keys multiply, sentries quicken and the
 * lantern oil allowance tightens relative to the distance that must be walked.
 */
export const LEVELS = [
  { name: 'Moonlit Hedge', cols: 15, rows: 11, keys: 1, embers: 14, flasks: 2, hearts: 0, sentries: 1, traps: 3, oil: 115, sentrySpeed: 88, braid: 0.10 },
  { name: 'Sunken Stones', cols: 19, rows: 13, keys: 2, embers: 20, flasks: 3, hearts: 0, sentries: 2, traps: 6, oil: 150, sentrySpeed: 98, braid: 0.12 },
  { name: 'Firefly Hollow', cols: 23, rows: 15, keys: 2, embers: 26, flasks: 3, hearts: 1, sentries: 3, traps: 9, oil: 186, sentrySpeed: 108, braid: 0.14 },
  { name: 'The Gloaming Deep', cols: 27, rows: 17, keys: 3, embers: 32, flasks: 4, hearts: 1, sentries: 4, traps: 13, oil: 226, sentrySpeed: 118, braid: 0.15 },
  { name: 'Heart of the Labyrinth', cols: 31, rows: 19, keys: 3, embers: 38, flasks: 5, hearts: 1, sentries: 5, traps: 17, oil: 270, sentrySpeed: 128, braid: 0.16 },
];

/** Difficulty trades lantern oil and sentry pace against the score multiplier. */
export const DIFFICULTIES = [
  { id: 'cozy', label: 'Cozy', blurb: 'More oil, slower sentries', oilScale: 1.4, sentryScale: 0.78, scoreScale: 1 },
  { id: 'normal', label: 'Normal', blurb: 'The intended night walk', oilScale: 1, sentryScale: 1, scoreScale: 1.5 },
  { id: 'daring', label: 'Daring', blurb: 'Thin oil, bold sentries', oilScale: 0.78, sentryScale: 1.2, scoreScale: 2.25 },
];

export const SCORE = {
  ember: 50,
  key: 200,
  flask: 40,
  heart: 100,
  levelClear: 600,
  oilBonusPerSecond: 8,
  exploredBonusPerPercent: 4,
};

export const PALETTE = {
  nightTop: '#0a1226',
  nightBottom: '#101d38',
  panel: '#131f38',
  panelEdge: '#2b4066',
  panelSoft: '#1a2a49',
  floorA: '#182a47',
  floorB: '#15243e',
  floorExplored: '#1f3557',
  wallDark: '#0d1b30',
  wallStone: '#274a6b',
  wallStoneLight: '#35648c',
  moss: '#4c9a6d',
  mossLight: '#79c98f',
  ink: '#eef3ff',
  muted: '#9db2d4',
  faint: '#6d82a8',
  lantern: '#ffc65c',
  lanternDeep: '#ff9a3c',
  ember: '#ffd76a',
  key: '#ffcf4d',
  portal: '#5ee6c8',
  portalDeep: '#1d9e8a',
  ghost: '#b9a7ff',
  ghostDeep: '#7a63d8',
  bramble: '#c65b8f',
  heart: '#ff6b7a',
  oil: '#ffb84d',
  good: '#7fe0a8',
  bad: '#ff7a7a',
};

export const FONT_UI = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'labyrinth-of-lanterns.best';
