// MOONHARBOUR — every tuning number and colour in one place.
// The playfield is a fixed 1280x800 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. Night harbour: the sky
// holds the draggable moon, the sea rises and falls with it, the shore and the
// lighthouse stand on the right, and the keeper's rowboat must reach the dock.

export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Sea and shore geometry. The seabed slopes from deep water on the left up to the shore. */
export const SEA = {
  /** Waterline height (y) at the lowest tide, moon at its highest: just under the dock planks. */
  baseLevel: 482,
  /** How far the moon drags the waterline down/up, in pixels, from top to bottom of the sky. */
  moonPull: 55,
  /** Extra rise per tide number (tide 1 adds 0, tide 7 adds 6 * rise). */
  tideRise: 8,
  /** Wave amplitudes: calm swell and chop, scaled by storm. */
  swell: 9,
  chop: 6,
  /** Storm multiplier on wave height at tide 7. */
  stormWave: 2.4,
};

/** The seabed as a polyline of (x, y) points, left to right. */
export const SEABED = [
  [0, 780],
  [420, 760],
  [760, 700],
  [980, 640],
  [1100, 560],
  [1180, 520],
  [1280, 500],
];

/** The lighthouse and its dock on the right shore. */
export const LIGHTHOUSE = { x: 1185, baseY: 500, height: 210, beamLength: 560 };
export const DOCK = { x0: 1020, x1: 1140, y: 468 };

/** The moon: where it starts, how big it is, how far it can be dragged. */
export const MOON = {
  x: 300,
  y: 130,
  radius: 46,
  /** Draggable sky box. */
  minX: 60,
  maxX: 900,
  minY: 60,
  maxY: 330,
  grabRadius: 70,
};

/** Physics tuning. Units are pixels, seconds, and (for mass) arbitrary units. */
export const PHYSICS = {
  gravity: 900,
  airDrag: 0.12,
  waterDrag: 2.6,
  /** Restitution of a body bouncing off the seabed or another body. */
  bounce: 0.25,
  /** How hard a joint may be stretched before it snaps (fraction over its rest length). */
  jointBreak: 0.45,
  /** Solver passes per step for the pin joints. */
  iterations: 6,
};

/** The seven tides: the challenge arc. Each tide lasts this long. */
export const TIDES = {
  count: 7,
  /** Seconds per tide. */
  seconds: 45,
  /** Storm tide (the last one) multiplies wave height and wind. */
  stormTide: 7,
};

/** Scoring. */
export const SCORE = {
  keeperDocked: 500,
  lanternLit: 50,
  structureStanding: 10,
  tideSurvived: 100,
};

/** Build limits: the sandbox stays fair when it gets chaotic. */
export const LIMITS = {
  bodies: 90,
  lanternBoats: 12,
  beams: 40,
  sandbags: 30,
  buoys: 20,
  particles: 400,
};

/** The build toolbar, bottom of the screen, in order. */
export const TOOLS = [
  { id: 'beam', name: 'Beam', key: '1', hint: 'drag to span' },
  { id: 'plank', name: 'Plank', key: '2', hint: 'drag to span' },
  { id: 'buoy', name: 'Buoy', key: '3', hint: 'click to drop' },
  { id: 'boat', name: 'Boat', key: '4', hint: 'click to launch' },
  { id: 'sandbag', name: 'Sandbag', key: '5', hint: 'click to drop' },
  { id: 'rope', name: 'Rope', key: '6', hint: 'click two parts' },
  { id: 'moon', name: 'Moon', key: '7', hint: 'drag the moon' },
  { id: 'wind', name: 'Wind', key: '8', hint: 'drag the sky' },
  { id: 'eraser', name: 'Eraser', key: '9', hint: 'click to remove' },
];

export const PALETTE = {
  backdrop: '#070b1a',
  skyTop: '#0a1030',
  skyBottom: '#1b2a52',
  star: '#dfe8ff',
  moon: '#fdf6d8',
  moonGlow: 'rgba(253, 246, 216, 0.28)',
  seaDeep: '#0a1f3d',
  seaMid: '#123a5e',
  seaTop: '#1d5a86',
  foam: '#bfe6f2',
  sand: '#c9a86a',
  sandDark: '#8a6f3f',
  rock: '#4a4f5e',
  wood: '#8a5a2b',
  woodDark: '#5e3c1a',
  woodLight: '#b07a3e',
  rope: '#d8c49a',
  lantern: '#ffb52e',
  lanternGlow: 'rgba(255, 181, 46, 0.35)',
  lighthouse: '#e8e2d0',
  lighthouseRed: '#b03a2e',
  beamLight: 'rgba(255, 236, 170, 0.20)',
  keeper: '#e8e2d0',
  text: '#eef1f5',
  muted: '#9aa7c2',
  panel: 'rgba(10, 16, 36, 0.88)',
  panelEdge: '#2c3d63',
  toolbar: 'rgba(8, 12, 28, 0.92)',
  toolActive: '#ffb52e',
  danger: '#e5534b',
  good: '#7dd87d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'moonharbour.best';
