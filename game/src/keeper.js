// The keeper, his rowboat, the lantern boats and the seven tides.
// The keeper rows home through one tide at a time; the structures the
// player built stay up between tides, so a good harbour keeps paying.
import { addLink, addPoint, DOCK, seabedY, standingBeams } from './world.js';
import { surfaceY } from './sea.js';
import { range } from './rng.js';

export const TIDES = [
  { name: 'Tide 1 · First Light', target: 0.35, storm: 0.0, seconds: 90 },
  { name: 'Tide 2 · Rising Water', target: 0.55, storm: 0.1, seconds: 90 },
  { name: 'Tide 3 · Moon Pull', target: 0.7, storm: 0.15, seconds: 90 },
  { name: 'Tide 4 · Cross Wind', target: 0.45, storm: 0.25, seconds: 100 },
  { name: 'Tide 5 · High Water', target: 0.85, storm: 0.35, seconds: 100 },
  { name: 'Tide 6 · The Swell', target: 0.6, storm: 0.55, seconds: 110 },
  { name: 'Tide 7 · The Storm Tide', target: 0.9, storm: 1.0, seconds: 120 },
];

export function makeBoat(world, x, y, scale = 1) {
  const bow = addPoint(world, x + 26 * scale, y - 4, { r: 7 * scale, mass: 1.2, kind: 'boat', buoy: 1.0 });
  const stern = addPoint(world, x - 26 * scale, y - 4, { r: 7 * scale, mass: 1.2, kind: 'boat', buoy: 1.0 });
  const keel = addPoint(world, x, y + 8 * scale, { r: 6 * scale, mass: 1.0, kind: 'boat', buoy: 1.0 });
  addLink(world, bow, stern, 'beam');
  addLink(world, bow, keel, 'beam');
  addLink(world, stern, keel, 'beam');
  return { bow, stern, keel, lit: true, sunk: 0 };
}

export function makeLanternBoat(world, x, y) {
  const a = addPoint(world, x - 16, y, { r: 6, mass: 0.8, kind: 'buoy', buoy: 1.4 });
  const b = addPoint(world, x + 16, y, { r: 6, mass: 0.8, kind: 'buoy', buoy: 1.4 });
  addLink(world, a, b, 'beam');
  return { a, b, lit: true, deep: 0 };
}

export function makeKeeper(world, sea, rng) {
  const keeper = {
    tideIndex: 0,
    timeLeft: TIDES[0].seconds,
    score: 0,
    status: 'title', // title | playing | tideDone | failed | won
    statusTime: 0,
    rowing: 0, // -1 rowing left, +1 rowing right
    boat: null,
    lanterns: [],
    message: '',
  };
  resetBoat(world, sea, keeper);
  keeper.lanterns = [
    makeLanternBoat(world, range(rng, 480, 560), surfaceY(sea, 520) - 4),
    makeLanternBoat(world, range(rng, 700, 800), surfaceY(sea, 750) - 4),
  ];
  applyTide(keeper, sea);
  return keeper;
}

function dropPoint(world, p) {
  const i = world.points.indexOf(p);
  if (i >= 0) world.points.splice(i, 1);
}

function dropLink(world, l) {
  const i = world.links.indexOf(l);
  if (i >= 0) world.links.splice(i, 1);
}

function resetBoat(world, sea, keeper) {
  if (keeper.boat) {
    for (const p of [keeper.boat.bow, keeper.boat.stern, keeper.boat.keel]) {
      for (const l of world.links.filter((x) => x.a === p || x.b === p)) dropLink(world, l);
      dropPoint(world, p);
    }
  }
  const y = surfaceY(sea, 280) - 6;
  keeper.boat = makeBoat(world, 280, y, 1);
}

// Put the keeper's boat at (x, y) on the water, replacing any old one.
export function placeBoat(world, sea, keeper, x) {
  if (keeper.boat) {
    for (const p of [keeper.boat.bow, keeper.boat.stern, keeper.boat.keel]) {
      for (const l of world.links.filter((link) => link.a === p || link.b === p)) dropLink(world, l);
      dropPoint(world, p);
    }
  }
  const y = surfaceY(sea, x) - 6;
  keeper.boat = makeBoat(world, x, y, 1);
}

export function applyTide(keeper, sea) {
  const tide = TIDES[keeper.tideIndex];
  sea.storm = tide.storm;
  sea.target = tide.target;
  keeper.timeLeft = tide.seconds;
}

// Row: the keeper pulls his oars. Only while playing.
export function rowKeeper(world, keeper, dir) {
  if (keeper.status !== 'playing') return;
  keeper.rowing = dir;
  const { bow, stern, keel } = keeper.boat;
  for (const p of [bow, stern, keel]) {
    p.x += dir * 0.55;
    p.px += dir * 0.35;
  }
}

function boatHome(keeper) {
  const { bow, stern } = keeper.boat;
  return bow.x > DOCK.x0 - 10 && stern.x > DOCK.x0 - 40 && bow.y < DOCK.y + 30;
}

export function updateKeeper(world, sea, keeper, dt) {
  keeper.statusTime += dt;
  if (keeper.status === 'tideDone' && keeper.statusTime > 2.6) {
    if (keeper.tideIndex >= TIDES.length - 1) {
      keeper.status = 'won';
      keeper.statusTime = 0;
    } else {
      keeper.tideIndex++;
      keeper.status = 'playing';
      keeper.statusTime = 0;
      applyTide(keeper, sea);
      resetBoat(world, sea, keeper);
      for (const l of keeper.lanterns) l.lit = true;
      keeper.message = '';
    }
    return;
  }
  if (keeper.status !== 'playing') return;

  keeper.timeLeft -= dt;
  // Lanterns drown when their boat stays deep too long.
  for (const l of keeper.lanterns) {
    const deep = l.a.y > surfaceY(sea, l.a.x) + 14 && l.b.y > surfaceY(sea, l.b.x) + 14;
    l.deep = deep ? l.deep + dt : 0;
    if (l.deep > 4) l.lit = false;
  }
  if (boatHome(keeper)) {
    const lit = keeper.lanterns.filter((l) => l.lit).length;
    const beams = standingBeams(world);
    const gained = 100 + lit * 25 + Math.min(beams, 40) * 2;
    keeper.score += gained;
    keeper.status = 'tideDone';
    keeper.statusTime = 0;
    keeper.message = `+${gained} — the keeper is home`;
    return;
  }
  if (keeper.timeLeft <= 0) {
    keeper.status = 'failed';
    keeper.statusTime = 0;
    keeper.message = 'The tide turned — try this tide again';
  }
}

export function retryTide(world, sea, keeper) {
  keeper.status = 'playing';
  keeper.statusTime = 0;
  applyTide(keeper, sea);
  resetBoat(world, sea, keeper);
  for (const l of keeper.lanterns) l.lit = true;
  keeper.message = '';
}

export function tideName(keeper) {
  return TIDES[keeper.tideIndex].name;
}

export function litLanterns(keeper) {
  return keeper.lanterns.filter((l) => l.lit).length;
}

// A fixed anchor where a beam can pin: dock posts, the rock, the seabed.
export function anchorAt(world, x, y) {
  if (x > DOCK.x0 - 30 && x < DOCK.x1 + 10 && y < DOCK.y + 40) {
    return addPoint(world, Math.max(DOCK.x0, Math.min(DOCK.x1, x)), DOCK.y, { r: 6, fixed: true, kind: 'anchor' });
  }
  if (x < 210 && y > seabedY(x) - 30) {
    return addPoint(world, x, seabedY(x), { r: 6, fixed: true, kind: 'anchor' });
  }
  if (y > seabedY(x) - 12) {
    return addPoint(world, x, seabedY(x), { r: 6, fixed: true, kind: 'anchor' });
  }
  return null;
}
