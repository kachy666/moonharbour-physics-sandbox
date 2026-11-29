// The physics engine: circles and beams, pin joints that can snap, buoyancy in
// the tide, and the seabed. Nothing here draws or knows about tides or scores —
// the world hands it bodies and joints, and it advances one fixed step.
//
// A beam is a stiff bar: it collides as a row of sample circles along its length,
// so a beam can rest on the seabed, float, and be pinned at its ends. A boat is a
// circle with a strong buoyancy factor and a mast that can capsize it.
import { FIELD, PHYSICS, SEABED } from './config.js';

export const KIND_CIRCLE = 'circle';
export const KIND_BEAM = 'beam';
export const KIND_BOAT = 'boat';

let nextId = 1;

/** A round body: a buoy, a sandbag, a lantern boat's hull. */
export function makeCircle(x, y, radius, options = {}) {
  const mass = options.mass ?? radius * radius * 0.02;
  return {
    id: nextId++,
    kind: options.boat ? KIND_BOAT : KIND_CIRCLE,
    x, y, vx: 0, vy: 0, angle: 0, av: 0,
    r: radius, w: radius * 2, h: radius * 2,
    mass, invMass: options.fixed ? 0 : 1 / mass,
    fixed: !!options.fixed,
    bounce: options.bounce ?? PHYSICS.bounce,
    buoyancy: options.buoyancy ?? 1.0,
    drag: options.drag ?? 1.0,
    data: options.data ?? {},
  };
}

/** A stiff bar: a beam or a plank, pinned at its ends by joints. */
export function makeBeam(x, y, angle, length, options = {}) {
  const mass = options.mass ?? length * 0.06;
  return {
    id: nextId++,
    kind: KIND_BEAM,
    x, y, vx: 0, vy: 0, angle, av: 0,
    r: 0, w: length, h: options.thickness ?? 14,
    mass, invMass: options.fixed ? 0 : 1 / mass,
    fixed: !!options.fixed,
    bounce: options.bounce ?? PHYSICS.bounce,
    buoyancy: options.buoyancy ?? 1.15,
    drag: options.drag ?? 1.0,
    data: options.data ?? {},
  };
}

/** The sample circles a body collides with, in world space. */
export function samplePoints(body) {
  if (body.kind !== KIND_BEAM) return [{ x: body.x, y: body.y, r: body.r }];
  const count = Math.max(2, Math.ceil(body.w / 30));
  const radius = body.h / 2;
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const along = -body.w / 2 + (body.w * index) / (count - 1);
    points.push({
      x: body.x + along * cos,
      y: body.y + along * sin,
      r: radius,
    });
  }
  return points;
}

/** A pin joint between two bodies at local anchor offsets, or one body pinned to the world. */
export function makeJoint(a, b, ax, ay, bx, by, options = {}) {
  const pa = worldPoint(a, ax, ay);
  const pb = b ? worldPoint(b, bx, by) : { x: bx, y: by };
  const rest = options.rest ?? Math.hypot(pb.x - pa.x, pb.y - pa.y);
  return {
    a, b, ax, ay, bx, by,
    rest,
    slack: !!options.slack,
    broken: false,
    strain: 0,
    /** Seconds spent strained: a joint battered by waves weakens and then snaps. */
    fatigue: 0,
  };
}

/** A local offset on a body, rotated into world space. */
export function worldPoint(body, lx, ly) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return { x: body.x + lx * cos - ly * sin, y: body.y + lx * sin + ly * cos };
}

/** Move a body by a world-space delta, dragging its angle a little with the push. */
function moveBody(body, dx, dy) {
  if (body.invMass === 0) return;
  body.x += dx;
  body.y += dy;
}

function collideCircles(pa, pb, bodyA, bodyB) {
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const minDist = pa.r + pb.r;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;
  const totalInv = bodyA.invMass + bodyB.invMass;
  if (totalInv === 0) return;
  const pushA = (overlap * bodyA.invMass) / totalInv;
  const pushB = (overlap * bodyB.invMass) / totalInv;
  moveBody(bodyA, -nx * pushA, -ny * pushA);
  moveBody(bodyB, nx * pushB, ny * pushB);
  // Bounce the approach speed apart, damped.
  const relVx = (bodyB.vx - bodyA.vx) * nx + (bodyB.vy - bodyA.vy) * ny;
  if (relVx < 0) {
    const bounce = Math.min(bodyA.bounce, bodyB.bounce);
    const impulse = (-(1 + bounce) * relVx) / totalInv;
    bodyA.vx -= impulse * bodyA.invMass * nx;
    bodyA.vy -= impulse * bodyA.invMass * ny;
    bodyB.vx += impulse * bodyB.invMass * nx;
    bodyB.vy += impulse * bodyB.invMass * ny;
  }
}

function collideWithSeabed(body) {
  for (const point of samplePoints(body)) {
    for (let index = 0; index < SEABED.length - 1; index += 1) {
      const ax = SEABED[index][0];
      const ay = SEABED[index][1];
      const bx = SEABED[index + 1][0];
      const by = SEABED[index + 1][1];
      const abx = bx - ax;
      const aby = by - ay;
      const lenSq = abx * abx + aby * aby;
      let t = ((point.x - ax) * abx + (point.y - ay) * aby) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = point.x - cx;
      const dy = point.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq >= point.r * point.r || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = point.r - dist;
      moveBody(body, nx * overlap, ny * overlap);
      const into = body.vx * nx + body.vy * ny;
      if (into < 0) {
        body.vx -= (1 + body.bounce) * into * nx;
        body.vy -= (1 + body.bounce) * into * ny;
        // Sand and rock slow a body sliding along them.
        body.vx *= 0.92;
        body.av *= 0.9;
      }
    }
  }
  // The left and right walls of the world keep things in.
  for (const point of samplePoints(body)) {
    if (point.x - point.r < 0) moveBody(body, -(point.x - point.r), 0);
    if (point.x + point.r > FIELD.width) moveBody(body, FIELD.width - (point.x + point.r), 0);
  }
}

/**
 * One fixed step. `waterAt(x, time)` returns the waterline y at that x; `windAt(x, y)`
 * returns the wind's push at that point; `rough` is the storm factor (1 in calm
 * water, up to 2.4 in the storm tide): only rough water fatigues joints, so a pier
 * stands through calm tides and the storm tide is what tears it apart.
 * Returns the joints that snapped this step.
 */
export function stepPhysics(bodies, joints, dt, time, waterAt, windAt, rough = 1) {
  const broken = [];

  // How many intact pins hold each body: a beam pinned at both ends is a strut —
  // its angle is held, not swung — while a beam on one pin swings gently and a
  // free beam tumbles. Without this, the translation-only joint solver lets a
  // pinned beam slowly rotate its anchors apart until the joint snaps in calm water.
  const pins = new Map();
  for (const joint of joints) {
    if (joint.broken) continue;
    pins.set(joint.a, (pins.get(joint.a) ?? 0) + 1);
    if (joint.b) pins.set(joint.b, (pins.get(joint.b) ?? 0) + 1);
  }

  // Gravity, water, wind, then integrate.
  for (const body of bodies) {
    if (body.fixed) continue;
    body.vy += PHYSICS.gravity * dt;
    const points = samplePoints(body);
    let submerged = 0;
    for (const point of points) {
      const surface = waterAt(point.x, time);
      if (point.y + point.r > surface) {
        const depth = Math.min(1, (point.y + point.r - surface) / (point.r * 2 + 1));
        submerged += depth;
        // Buoyancy: push up in proportion to how deep the point sits.
        body.vy -= PHYSICS.gravity * body.buoyancy * depth * dt * (2 / points.length);
        // Water drag and the wave's sideways shove: gentle in calm water, so a
        // boat bobs where it was launched — and rough in a storm, so the storm
        // tide really does shove structures around (rough scales the push). The
        // slope is read over a wide stencil (±150 px): the short chop cancels
        // out over it, so only the long swell carries a boat — the chop alone
        // would surf the whole fleet sideways.
        const slope = (waterAt(point.x + 150, time) - waterAt(point.x - 150, time)) / 300;
        body.vx += slope * 60 * rough * depth * dt * (2 / points.length);
        // A storm tide also surges: a slow rhythmic current that rocks everything.
        body.vx += Math.sin(time * 0.9 + point.x * 0.004) * 130 * (rough - 1) * depth * dt;
        body.vx *= 1 - PHYSICS.waterDrag * depth * dt * 0.5;
        body.vy *= 1 - PHYSICS.waterDrag * depth * dt * 0.35;
      }
    }
    const wind = windAt(body.x, body.y);
    body.vx += wind.x * dt;
    body.vy += wind.y * dt;
    body.vx *= 1 - PHYSICS.airDrag * dt;
    body.av *= 1 - PHYSICS.airDrag * dt * 2;
    // A beam in the water rights itself slowly; a boat that heels far over stays heeled.
    if (body.kind === KIND_BEAM && submerged > 0.3) {
      body.av += -Math.sin(body.angle) * 1.4 * dt;
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    const held = pins.get(body) ?? 0;
    if (held >= 2) {
      // Bolted at both ends: it may slide, but it does not swing.
      body.av = 0;
    } else {
      if (held === 1) body.av *= 0.96;
      body.angle += body.av * dt;
    }
    if (body.y > FIELD.height + 120) {
      // Fell out of the world somehow: park it back on the surface instead of losing it.
      body.y = FIELD.height - 60;
      body.vy = -Math.abs(body.vy) * 0.3;
    }
  }

  // Pin joints: pull the two anchor points back to their rest distance.
  for (let pass = 0; pass < PHYSICS.iterations; pass += 1) {
    for (const joint of joints) {
      if (joint.broken) continue;
      const pa = worldPoint(joint.a, joint.ax, joint.ay);
      const pb = joint.b ? worldPoint(joint.b, joint.bx, joint.by) : { x: joint.bx, y: joint.by };
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      const stretch = dist - joint.rest;
      if (joint.slack && stretch <= 0) continue;
      // Strain is the stretch over the joint's length — but a joint pinned where
      // two beam ends meet has a rest length of a few pixels, so a couple of pixels
      // of solver jitter would read as a huge strain. Measure against at least
      // 60 px: a joint snaps only after a real pull, not a rounding wobble.
      joint.strain = Math.abs(stretch) / Math.max(joint.rest, 60);
      if (pass === 0) {
        // Fatigue: a joint held past a gentle strain for seconds weakens, so a
        // storm that only rattles a structure still tears it apart in the end,
        // while a calm tide never does. Counted once per step, on the first pass,
        // and only in rough water: rough is 1 in a calm tide, up to 2.4 in the storm.
        if (joint.strain > 0.25) joint.fatigue += dt * Math.max(0, rough - 1) * 2;
        else joint.fatigue = Math.max(0, joint.fatigue - dt * 2);
        if (joint.fatigue > 5) {
          joint.broken = true;
          broken.push(joint);
          continue;
        }
      }
      if (joint.strain > PHYSICS.jointBreak) {
        joint.broken = true;
        broken.push(joint);
        continue;
      }
      const nx = dx / dist;
      const ny = dy / dist;
      const totalInv = joint.a.invMass + (joint.b ? joint.b.invMass : 0);
      if (totalInv === 0) continue;
      const correction = stretch * 0.5;
      moveBody(joint.a, (nx * correction * joint.a.invMass) / totalInv, (ny * correction * joint.a.invMass) / totalInv);
      if (joint.b) {
        moveBody(joint.b, (-nx * correction * joint.b.invMass) / totalInv, (-ny * correction * joint.b.invMass) / totalInv);
      }
    }
  }

  // Collisions: every body against every other, then against the seabed. A cheap
  // broad phase first: skip any pair whose centres are further apart than the two
  // bodies' bounding radii, so a busy harbour still steps at 60 a second.
  // Bodies fastened by an intact joint never collide with each other: their ends
  // overlap at the pin, and the overlap would shove them apart every step while
  // the joint pulled them back — the fight alone snaps joints in calm water.
  const boundRadius = (body) => (body.kind === KIND_BEAM ? body.w / 2 + body.h : body.r);
  const fastened = new Set();
  for (const joint of joints) {
    if (joint.broken || !joint.b) continue;
    const key = joint.a.id < joint.b.id
      ? `${joint.a.id}:${joint.b.id}`
      : `${joint.b.id}:${joint.a.id}`;
    fastened.add(key);
  }
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (fastened.has(a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`)) continue;
      // The keeper rows between the lantern boats and the buoys, not through
      // them: he would otherwise bulldoze the whole fleet to the dock like a
      // snowplough.
      const keeperSoft = (a.data.kind === 'keeper' && (b.data.kind === 'lantern' || b.data.kind === 'buoy'))
        || (b.data.kind === 'keeper' && (a.data.kind === 'lantern' || a.data.kind === 'buoy'));
      if (keeperSoft) continue;
      const reach = boundRadius(a) + boundRadius(b) + 4;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy > reach * reach) continue;
      for (const pa of samplePoints(a)) {
        for (const pb of samplePoints(b)) {
          collideCircles(pa, pb, a, b);
        }
      }
    }
  }
  for (const body of bodies) {
    if (!body.fixed) collideWithSeabed(body);
  }

  return broken;
}
