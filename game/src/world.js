// The game's rules and state, with no drawing and no browser in it: the moon, the
// seven tides, the keeper's rowboat, the lantern fleet, the structures the player
// builds, and the score. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens.
import {
  DOCK, FIELD, LIMITS, MOON, SCORE, SEA, STEP, TIDES,
} from './config.js';
import {
  makeBeam, makeCircle, makeJoint, samplePoints, stepPhysics, worldPoint,
} from './physics.js';
import {
  createGust, moonHeight, waterLevelAt,
} from './water.js';
import { range } from './random.js';

export const EVENT_DOCKED = 1;
export const EVENT_TIDE_END = 2;
export const EVENT_OVER = 4;
export const EVENT_BREAK = 8;
export const EVENT_KEEPER_LOST = 16;

/** How close a beam end must be to something to pin to it. */
const PIN_RADIUS = 46;
/** How long a capsized keeper may lie upside down before the tide calls him lost. */
const CAPSIZE_LIMIT = 2.0;

export function createWorld(random) {
  const state = {
    mode: 'title',
    moon: { x: MOON.x, y: MOON.y },
    tide: 1,
    tideTime: 0,
    time: 0,
    storm: 1,
    score: 0,
    docked: 0,
    lanternsLit: 0,
    structuresKept: 0,
    broken: 0,
    keeper: null,
    keeperState: 'waiting',
    keeperUpsideDown: 0,
    bodies: [],
    joints: [],
    particles: [],
    gusts: [],
    stars: [],
    message: '',
    messageTime: 0,
  };

  /** The storm factor for the current tide: calm early, wild at tide 7. */
  function stormFor(tide) {
    return tide >= TIDES.stormTide ? SEA.stormWave : 1 + (tide - 1) * 0.12;
  }

  function waterAt(x, time) {
    return waterLevelAt(x, time, moonHeight(state.moon), state.tide, state.storm);
  }

  function windAt(x, y) {
    let wx = 0;
    let wy = 0;
    for (const gust of state.gusts) {
      if (gust.life <= 0) continue;
      const fade = gust.life / gust.maxLife;
      const dist = Math.abs((x - gust.x0) * gust.ny - (y - gust.y0) * gust.nx);
      const reach = Math.max(0, 1 - dist / 260);
      wx += gust.nx * gust.strength * fade * reach;
      wy += gust.ny * gust.strength * fade * reach * 0.4;
    }
    return { x: wx, y: wy };
  }

  function splash(x, y, count, speed) {
    for (let index = 0; index < count; index += 1) {
      if (state.particles.length >= LIMITS.particles) return;
      const angle = -Math.PI / 2 + range(random, -0.9, 0.9);
      const power = range(random, speed * 0.4, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: range(random, 0.4, 0.9),
        maxLife: 0.9,
        size: range(random, 1.5, 3.5),
      });
    }
  }

  function say(message) {
    state.message = message;
    state.messageTime = 3;
  }

  /** Find something a beam end can pin to: another beam's end, a buoy, or the seabed.
   *  `exclude` is the beam being placed: without it, a beam end finds its own sample
   *  point at distance zero and pins to itself. */
  function findAnchor(x, y, exclude) {
    let best = null;
    let bestDist = PIN_RADIUS;
    for (const body of state.bodies) {
      if (body === exclude) continue;
      for (const point of samplePoints(body)) {
        const dist = Math.hypot(point.x - x, point.y - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = { body, x: point.x, y: point.y };
        }
      }
    }
    if (best) return best;
    // The dock posts and the seabed hold a pin too.
    if (Math.abs(x - DOCK.x0) < PIN_RADIUS && Math.abs(y - DOCK.y) < PIN_RADIUS) {
      return { body: null, x: DOCK.x0, y: DOCK.y };
    }
    if (Math.abs(x - DOCK.x1) < PIN_RADIUS && Math.abs(y - DOCK.y) < PIN_RADIUS) {
      return { body: null, x: DOCK.x1, y: DOCK.y };
    }
    return null;
  }

  function localOffset(body, x, y) {
    const cos = Math.cos(-body.angle);
    const sin = Math.sin(-body.angle);
    const dx = x - body.x;
    const dy = y - body.y;
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
  }

  function pinBeam(beam, x, y, endX, endY) {
    const anchor = findAnchor(x, y, beam);
    if (!anchor) return false;
    const local = localOffset(beam, endX, endY);
    if (anchor.body) {
      const other = localOffset(anchor.body, anchor.x, anchor.y);
      state.joints.push(makeJoint(beam, anchor.body, local.x, local.y, other.x, other.y));
    } else {
      state.joints.push(makeJoint(beam, null, local.x, local.y, anchor.x, anchor.y));
    }
    return true;
  }

  function countKind(kind) {
    let count = 0;
    for (const body of state.bodies) if (body.kind === kind) count += 1;
    return count;
  }

  function addBeam(x0, y0, x1, y1, options) {
    if (state.bodies.length >= LIMITS.bodies) {
      say('The harbour is full — erase something first.');
      return null;
    }
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (length < 26) return null;
    const beam = makeBeam((x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0),
      Math.min(320, length), options);
    state.bodies.push(beam);
    const half = beam.w / 2;
    const cos = Math.cos(beam.angle);
    const sin = Math.sin(beam.angle);
    const pinnedA = pinBeam(beam, x0, y0, beam.x - half * cos, beam.y - half * sin);
    const pinnedB = pinBeam(beam, x1, y1, beam.x + half * cos, beam.y + half * sin);
    beam.data.pinned = (pinnedA ? 1 : 0) + (pinnedB ? 1 : 0);
    return beam;
  }

  function addBuoy(x, y) {
    if (countKind('circle') >= LIMITS.buoys + LIMITS.sandbags) return null;
    const buoy = makeCircle(x, y, 16, {
      buoyancy: 1.6, mass: 30, data: { kind: 'buoy' },
    });
    state.bodies.push(buoy);
    return buoy;
  }

  function addLanternBoat(x, y) {
    if (countKind('boat') >= LIMITS.lanternBoats) {
      say('Twelve lantern boats is the whole fleet.');
      return null;
    }
    const boat = makeCircle(x, y, 20, {
      boat: true, buoyancy: 1.7, mass: 60, data: { kind: 'lantern', lit: true },
    });
    state.bodies.push(boat);
    splash(x, y + 10, 8, 120);
    return boat;
  }

  function addSandbag(x, y) {
    if (state.bodies.length >= LIMITS.bodies) return null;
    const bag = makeCircle(x, y, 15, {
      buoyancy: 0.25, mass: 220, data: { kind: 'sandbag' },
    });
    state.bodies.push(bag);
    return bag;
  }

  function addRope(bodyA, bodyB) {
    const pa = { x: bodyA.x, y: bodyA.y };
    const pb = { x: bodyB.x, y: bodyB.y };
    const la = localOffset(bodyA, pa.x, pa.y);
    const lb = localOffset(bodyB, pb.x, pb.y);
    const joint = makeJoint(bodyA, bodyB, la.x, la.y, lb.x, lb.y, { slack: true });
    state.joints.push(joint);
    return joint;
  }

  function removeBody(body) {
    if (body.data.kind === 'keeper') return false;
    state.bodies = state.bodies.filter((item) => item !== body);
    state.joints = state.joints.filter((joint) => joint.a !== body && joint.b !== body);
    return true;
  }

  function bodyAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const body of state.bodies) {
      for (const point of samplePoints(body)) {
        const dist = Math.hypot(point.x - x, point.y - y) - point.r;
        if (dist < bestDist) {
          bestDist = dist;
          best = body;
        }
      }
    }
    return bestDist < 12 ? best : null;
  }

  function spawnKeeper() {
    if (state.keeper) return;
    const y = waterAt(110, state.time) - 14;
    const keeper = makeCircle(110, y, 22, {
      boat: true, buoyancy: 1.8, mass: 90, data: { kind: 'keeper', lit: true },
    });
    keeper.data.name = 'keeper';
    state.bodies.push(keeper);
    state.keeper = keeper;
    state.keeperState = 'rowing';
    state.keeperUpsideDown = 0;
    say('The keeper sets out — bring him home to the dock.');
  }

  function clearKeeper() {
    if (!state.keeper) return;
    removeBody(state.keeper);
    state.keeper = null;
    state.keeperState = 'waiting';
  }

  function endTide() {
    let lit = 0;
    let standing = 0;
    for (const body of state.bodies) {
      if (body.data.kind === 'lantern' && Math.abs(body.angle) < 1.2 && body.y < waterAt(body.x, state.time) + 60) {
        lit += 1;
      }
      if (body.kind === 'beam') {
        const intact = state.joints.filter((joint) => !joint.broken && (joint.a === body || joint.b === body)).length;
        if (intact > 0) standing += 1;
      }
    }
    state.lanternsLit = lit;
    state.structuresKept = standing;
    let gained = lit * SCORE.lanternLit + standing * SCORE.structureStanding + SCORE.tideSurvived;
    if (state.keeperState === 'docked') gained += 0; // docking already paid when it happened
    state.score += gained;
    clearKeeper();
    if (state.tide >= TIDES.count) {
      state.mode = 'over';
      return EVENT_TIDE_END | EVENT_OVER;
    }
    state.tide += 1;
    state.storm = stormFor(state.tide);
    state.tideTime = 0;
    spawnKeeper();
    say(`Tide ${state.tide} — the water rises. ${lit} lanterns lit, ${standing} structures held. +${gained}`);
    return EVENT_TIDE_END;
  }

  function reset(mode) {
    state.mode = mode;
    state.moon = { x: MOON.x, y: MOON.y };
    state.tide = 1;
    state.tideTime = 0;
    state.time = 0;
    state.storm = stormFor(1);
    state.score = 0;
    state.docked = 0;
    state.lanternsLit = 0;
    state.structuresKept = 0;
    state.broken = 0;
    state.keeper = null;
    state.keeperState = 'waiting';
    state.keeperUpsideDown = 0;
    state.bodies = [];
    state.joints = [];
    state.particles = [];
    state.gusts = [];
    state.stars = [];
    for (let index = 0; index < 130; index += 1) {
      state.stars.push({
        x: range(random, 0, FIELD.width),
        y: range(random, 0, 330),
        size: range(random, 0.6, 2.2),
        twinkle: range(random, 0, Math.PI * 2),
      });
    }
    state.message = '';
    state.messageTime = 0;
    if (mode === 'tides') spawnKeeper();
  }

  /**
   * One fixed step. `pointer` carries what the player is doing with the mouse this
   * step (tool, drag state), already resolved by the input layer into world actions.
   */
  function step(dt) {
    let events = 0;
    state.time += dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    if (state.mode === 'tides') {
      state.tideTime += dt;
      if (state.tideTime >= TIDES.seconds) events |= endTide();
    }

    // The keeper rows for the dock: a steady pull toward it, with a tired wobble.
    const keeper = state.keeper;
    if (keeper && state.keeperState === 'docked') {
      // Moored: a soft spring holds him at the dock so the waves do not carry
      // him off again after he has come home.
      const dockX = (DOCK.x0 + DOCK.x1) / 2;
      const dockWater = waterAt(dockX, state.time);
      keeper.vx += (dockX - keeper.x) * 1.2 * dt;
      keeper.vy += (dockWater - keeper.y) * 1.2 * dt;
      keeper.vx *= 0.92;
      keeper.vy *= 0.92;
      keeper.av *= 0.9;
    } else if (keeper && state.keeperState === 'rowing') {
      const dockX = (DOCK.x0 + DOCK.x1) / 2;
      const dx = dockX - keeper.x;
      // Row hard in open water, gentle near the dock, so the keeper does not
      // slam the pier at full speed on his way home.
      const approach = Math.min(1, Math.abs(dx) / 300);
      keeper.vx += Math.max(-1, Math.min(1, dx / 120)) * 260 * approach * dt;
      if (keeper.vx > 110) keeper.vx = 110;
      if (keeper.vx < -110) keeper.vx = -110;
      keeper.vy += Math.sin(state.time * 1.4) * 30 * dt;
      keeper.av += -Math.sin(keeper.angle) * 0.8 * dt;
      // Home is the dock at the water's own level: at high tide the planks are
      // awash, so the keeper docks by reaching the dock's x at the waterline.
      const dockWater = waterAt(dockX, state.time);
      if (Math.abs(keeper.x - dockX) < 70 && Math.abs(keeper.y - dockWater) < 70) {
        state.keeperState = 'docked';
        state.docked += 1;
        state.score += SCORE.keeperDocked;
        keeper.vx *= 0.2;
        keeper.vy *= 0.2;
        say(`The keeper is home! +${SCORE.keeperDocked}`);
        events |= EVENT_DOCKED;
      } else if (Math.abs(keeper.angle) > 1.9) {
        state.keeperUpsideDown += dt;
        if (state.keeperUpsideDown > CAPSIZE_LIMIT) {
          state.keeperState = 'lost';
          say('The keeper capsized — he will try again next tide.');
          events |= EVENT_KEEPER_LOST;
          clearKeeper();
        }
      } else {
        state.keeperUpsideDown = 0;
      }
    }

    // Gusts fade.
    for (const gust of state.gusts) gust.life -= dt;
    state.gusts = state.gusts.filter((gust) => gust.life > 0);

    // The sea and the wind move everything; joints that snap are reported.
    const broken = stepPhysics(state.bodies, state.joints, dt, state.time, waterAt, windAt, state.storm);
    if (broken.length > 0) {
      state.broken += broken.length;
      for (const joint of broken) {
        const pa = worldPoint(joint.a, joint.ax, joint.ay);
        splash(pa.x, pa.y, 10, 200);
      }
      say('A joint snapped — the harbour groans.');
      events |= EVENT_BREAK;
    }
    state.joints = state.joints.filter((joint) => !joint.broken);

    // The storm tears at the joints: in rough water every pin wears, staggered
    // by its place in the list, so the storm takes the harbour apart piece by
    // piece instead of all at once. Calm tides never wear a joint — tide 7 is
    // the one that tests what was built.
    if (state.storm > 1.5) {
      const worn = [];
      state.joints.forEach((joint, index) => {
        if (joint.slack) return;
        joint.stormWear = (joint.stormWear ?? 0) + (state.storm - 1) * dt;
        if (joint.stormWear > 4 + ((index * 1.7) % 5)) {
          joint.broken = true;
          worn.push(joint);
        }
      });
      if (worn.length > 0) {
        state.broken += worn.length;
        for (const joint of worn) {
          const pa = worldPoint(joint.a, joint.ax, joint.ay);
          splash(pa.x, pa.y, 10, 200);
        }
        say('The storm tears a joint apart!');
        events |= EVENT_BREAK;
        state.joints = state.joints.filter((joint) => !joint.broken);
      }
    }

    // Splashes when a body slams into the water, and droplets falling back.
    for (const body of state.bodies) {
      const surface = waterAt(body.x, state.time);
      if (!body.data.wasAbove && body.y - body.r < surface && body.vy > 260) {
        splash(body.x, surface, 6, 160);
      }
      body.data.wasAbove = body.y - body.r < surface;
    }
    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.vy += 900 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
      if (particle.life <= 0) state.particles.splice(index, 1);
    }

    return events;
  }

  function addGust(x0, y0, x1, y1) {
    const strength = Math.hypot(x1 - x0, y1 - y0);
    if (strength < 30) return;
    state.gusts.push(createGust(x0, y0, x1, y1, strength));
  }

  reset('title');
  return {
    state, reset, step,
    addBeam, addBuoy, addLanternBoat, addSandbag, addRope, removeBody, bodyAt,
    addGust, spawnKeeper, waterAt, say,
  };
}
