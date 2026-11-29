// Verlet physics for the harbour: points, beams, ropes, buoyancy and
// collisions. Nothing here knows about the game rules; it only moves
// things, breaks what is pulled too hard, and reports what happened.
import { surfaceY, windAt } from './sea.js';
import { clamp } from './rng.js';

export const GRAVITY = 0.22;
export const DOCK = { x0: 1120, x1: 1265, y: 428 };

// The seabed: a sandy slope with a rock shelf under the lighthouse.
export function seabedY(x) {
  if (x < 200) return 520 + (x / 200) * 60;
  return 640 + 26 * Math.sin(x * 0.004 + 1.7) + 10 * Math.sin(x * 0.013);
}

export function makeWorld() {
  return { points: [], links: [], events: [], time: 0, idSeq: 1 };
}

export function addPoint(world, x, y, opts = {}) {
  const p = {
    id: world.idSeq++,
    x, y, px: x, py: y,
    r: opts.r ?? 7,
    mass: opts.mass ?? 1,
    fixed: !!opts.fixed,
    kind: opts.kind ?? 'wood',
    buoy: opts.buoy ?? 0.9,
    dead: false,
  };
  world.points.push(p);
  return p;
}

export function addLink(world, a, b, kind = 'beam') {
  const rest = Math.hypot(a.x - b.x, a.y - b.y);
  const link = { a, b, rest, kind, broken: false, strain: 0 };
  world.links.push(link);
  return link;
}

export function removePoint(world, p) {
  world.links = world.links.filter((l) => l.a !== p && l.b !== p);
  world.points = world.points.filter((q) => q !== p);
}

export function removeLink(world, link) {
  world.links = world.links.filter((l) => l !== link);
}

export function standingBeams(world) {
  return world.links.filter((l) => l.kind === 'beam' && !l.broken).length;
}

function integrate(world, sea) {
  const wind = windAt(sea);
  for (const p of world.points) {
    if (p.fixed) continue;
    let vx = (p.x - p.px) * 0.995;
    let vy = (p.y - p.py) * 0.995;
    let ax = 0;
    let ay = GRAVITY;
    const sy = surfaceY(sea, p.x);
    if (p.y < sy) {
      // Above the water: the wind shoves it sideways.
      ax += wind * 0.03;
    } else {
      // Underwater: drag, then buoyancy by how deep it sits.
      vx *= 0.985;
      const sub = clamp((p.y + p.r - sy) / (2 * p.r), 0, 1);
      ay -= sub * 0.55 * p.buoy;
    }
    p.px = p.x;
    p.py = p.y;
    p.x += vx + ax;
    p.y += vy + ay;
    // A fast fall through the surface throws up a splash.
    if (vy > 2.2 && p.py < sy && p.y >= sy) {
      world.events.push({ type: 'splash', x: p.x, y: sy, t: world.time });
    }
  }
}

function solveLinks(world) {
  for (let iter = 0; iter < 3; iter++) {
    for (const l of world.links) {
      if (l.broken) continue;
      const { a, b } = l;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - l.rest) / d;
      if (l.kind === 'rope' && d <= l.rest) continue; // ropes only pull, never push
      if (iter === 0) {
        l.strain = Math.abs(d - l.rest) / l.rest;
        if (l.kind === 'beam' && l.strain > 0.22) {
          l.broken = true;
          world.events.push({ type: 'snap', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: world.time });
          continue;
        }
      }
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / b.mass;
      const sum = wa + wb;
      if (sum === 0) continue;
      const ox = dx * diff;
      const oy = dy * diff;
      a.x += ox * (wa / sum);
      a.y += oy * (wa / sum);
      b.x -= ox * (wb / sum);
      b.y -= oy * (wb / sum);
    }
  }
  world.links = world.links.filter((l) => !l.broken);
}

function collide(world) {
  const pts = world.points;
  for (const p of pts) {
    if (p.fixed) continue;
    // Seabed.
    const sy = seabedY(p.x);
    if (p.y + p.r > sy) {
      const vy = p.y - p.py;
      p.y = sy - p.r;
      p.py = p.y + vy * 0.3; // a soft bounce back up
      p.px = p.x + (p.x - p.px) * 0.5; // sand drag
    }
    // The dock deck: things can rest on it.
    if (p.x > DOCK.x0 && p.x < DOCK.x1 && p.y + p.r > DOCK.y && p.y < DOCK.y + 26 && p.y - p.py > 0) {
      const vy = p.y - p.py;
      p.y = DOCK.y - p.r;
      p.py = p.y + vy * 0.2;
    }
    // The harbour walls.
    if (p.x - p.r < 0) p.x = p.r;
    if (p.x + p.r > 1280) p.x = 1280 - p.r;
    if (p.y - p.r < 0) p.y = p.r;
  }
  // Circle against circle, mass-weighted.
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i];
      const b = pts[j];
      if (a.fixed && b.fixed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / b.mass;
      const sum = wa + wb;
      if (sum === 0) continue;
      a.x -= dx * push * (wa / sum);
      a.y -= dy * push * (wa / sum);
      b.x += dx * push * (wb / sum);
      b.y += dy * push * (wb / sum);
    }
  }
}

export function stepWorld(world, sea) {
  world.time += 1 / 60;
  world.events.length = 0;
  integrate(world, sea);
  solveLinks(world);
  collide(world);
}

// The nearest point to (x, y) within maxDist, or null.
export function nearestPoint(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.points) {
    if (p.fixed && p.kind === 'anchor') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// The nearest link to (x, y) within maxDist, or null.
export function nearestLink(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const l of world.links) {
    const mx = (l.a.x + l.b.x) / 2;
    const my = (l.a.y + l.b.y) / 2;
    const d = Math.hypot(mx - x, my - y);
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  return best;
}
