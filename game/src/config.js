// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, in pixels per second squared. */
export const GRAVITY = 1500;

/** How many times the constraint solver relaxes the beams each step. */
export const SOLVER_PASSES = 12;

/** Build grid cell size, in pixels. Parts snap to this grid in build mode. */
export const GRID = 40;

/** The rectangle the player may build inside: its bottom row is the ground line, so a leg
 *  built down to it anchors the structure to the world. */
export const BUILD_ZONE = { x: 40, y: 120, width: 960, height: 520 };

/** The launch ramp: high on the left, low on the right — a vehicle rolls down it, picks up
 *  speed, and launches across the gap onto the flag platform. */
export const RAMP = { x0: 780, y0: 536, x1: 1000, y1: 640 };
/** The kicker lip at the ramp's end: a short 45-degree rise that throws a rolling vehicle
 *  up and over the gap instead of off the edge and down. */
export const LIP = { x0: 1000, y0: 640, x1: 1032, y1: 608 };
export const FLAG = { x: 1150, y: 560, radius: 64 };
export const GAP = { x0: 1000, x1: 1080 };

/** The anvil dropped in the drop test: heavy, round, and unforgiving. */
export const ANVIL = { radius: 26, mass: 30 };

/** Seconds a wind storm lasts, and how long a launch may run before it times out. */
export const STORM_SECONDS = 8;
export const LAUNCH_TIMEOUT = 20;

export const PARTS = {
  wood: { name: 'Wood Beam', strength: 0.18, cost: 1, color: '#a9743f', edge: '#6e4520' },
  steel: { name: 'Steel Beam', strength: 0.3, cost: 3, color: '#8d9bb0', edge: '#4d5a6e' },
  wheel: { name: 'Wheel', radius: 20, cost: 2 },
  thruster: { name: 'Thruster', power: 2600, cost: 3 },
  balloon: { name: 'Balloon', lift: 1600, radius: 22, cost: 2 },
  cargo: { name: 'Cargo Pod', cost: 0 },
};

export const TESTS = {
  drop: { name: 'Drop Test', key: '1', hint: 'An anvil falls on your build' },
  storm: { name: 'Wind Storm', key: '2', hint: 'Gale-force gusts for 8 seconds' },
  launch: { name: 'Launch', key: '3', hint: 'Roll the ramp, fly the gap, reach the flag' },
};

/** Score shown for a test: 1000 for a perfect pass, less for damage and slow runs. */
export const SCORE = { passBase: 700, intactBonus: 300, perSecondPenalty: 15 };

export const PALETTE = {
  skyTop: '#2e3a68',
  skyMid: '#c65f4e',
  skyLow: '#ffc46b',
  sun: '#ffe9a8',
  cloud: 'rgba(255, 236, 200, 0.55)',
  ground: '#7c4f28',
  groundTop: '#d9a05b',
  groundDark: '#5d3a1d',
  grid: 'rgba(255, 255, 255, 0.10)',
  zone: 'rgba(242, 201, 76, 0.10)',
  zoneEdge: 'rgba(242, 201, 76, 0.45)',
  wood: '#a9743f',
  woodEdge: '#6e4520',
  steel: '#8d9bb0',
  steelEdge: '#4d5a6e',
  wheel: '#2f2a26',
  wheelHub: '#f2c94c',
  thruster: '#3a3f4a',
  flame: '#ff9a3c',
  flameCore: '#ffe066',
  balloon: '#e5534b',
  balloonHi: '#ff8a7a',
  cargo: '#4fc3f7',
  cargoEdge: '#1d6f9e',
  flag: '#37c978',
  flagPole: '#eef1f5',
  anvil: '#3c414d',
  anvilEdge: '#23262e',
  panel: '#232833',
  panelEdge: '#3a4152',
  button: '#2f3644',
  buttonHot: '#f2c94c',
  text: '#f4efe6',
  muted: '#b9b2a4',
  good: '#37c978',
  bad: '#e5534b',
  ghost: 'rgba(242, 201, 76, 0.85)',
  dust: 'rgba(217, 160, 91, 0.7)',
  splinter: '#c98f4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total score is kept between visits (this browser only). */
export const BEST_KEY = 'skyforge.best';
