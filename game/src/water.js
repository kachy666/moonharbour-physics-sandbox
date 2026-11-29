// The tide and the wind: how high the sea stands, how it ripples, and what the
// moon does to it. The moon's height in the sky pulls the waterline up and down —
// drag the moon low and the tide floods the harbour; push it high and the water
// drops away, beaching boats that floated a moment ago.
import { FIELD, MOON, SEA } from './config.js';

/**
 * The waterline y at position x and time t, for a moon at height `moonHeight`
 * (0 = horizon, 1 = top of the sky), a tide number, and a storm factor.
 * Smaller y is higher water.
 */
export function waterLevelAt(x, time, moonHeight, tide, storm) {
  const moonLift = (1 - moonHeight) * SEA.moonPull;
  const tideLift = (tide - 1) * SEA.tideRise;
  const base = SEA.baseLevel - moonLift - tideLift;
  const swell = Math.sin(x * 0.008 + time * 1.25) * SEA.swell * storm;
  const chop = Math.sin(x * 0.021 - time * 2.1 + 1.7) * SEA.chop * storm;
  return base + swell + chop;
}

/** The moon's height in the sky, 0 at the horizon and 1 at the top of its box. */
export function moonHeight(moon) {
  return 1 - (moon.y - MOON.minY) / (MOON.maxY - MOON.minY);
}

/** The moon's phase name for the HUD, from the tide number (5 phases over 7 tides). */
export function moonPhase(tide) {
  const phases = ['New moon', 'Crescent', 'Half moon', 'Gibbous', 'Full moon'];
  return phases[Math.min(phases.length - 1, Math.floor(((tide - 1) / 7) * phases.length))];
}

/**
 * A gust of wind: a drag from (x0, y0) to (x1, y1) that keeps blowing for a few
 * seconds, fading out. Returns the push at a point, strongest near the drag line.
 */
export function createGust(x0, y0, x1, y1, strength) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy) || 1;
  return {
    x0, y0,
    nx: dx / length,
    ny: dy / length,
    strength: Math.min(900, strength * 2.2),
    life: 3.5,
    maxLife: 3.5,
  };
}

/** The wind's acceleration at a point, from all live gusts. */
export function windAtPoint(gusts, x, y) {
  let wx = 0;
  let wy = 0;
  for (const gust of gusts) {
    if (gust.life <= 0) continue;
    const fade = gust.life / gust.maxLife;
    // Close to the gust's line, full push; far away, nothing.
    const dist = Math.abs((x - gust.x0) * gust.ny - (y - gust.y0) * gust.nx);
    const reach = Math.max(0, 1 - dist / 260);
    wx += gust.nx * gust.strength * fade * reach;
    wy += gust.ny * gust.strength * fade * reach * 0.4;
  }
  return { x: wx, y: wy };
}

/** A point in the sky the moon can be dragged to, clamped to its box. */
export function clampMoon(x, y) {
  return {
    x: Math.max(MOON.minX, Math.min(MOON.maxX, x)),
    y: Math.max(MOON.minY, Math.min(MOON.maxY, y)),
  };
}

/** Where the sea meets the shore at the current waterline (for the sand's edge). */
export function shorelineX(level) {
  // The seabed rises to the right; find where it crosses the level.
  for (let index = 0; index < FIELD.width; index += 4) {
    if (seaFloorY(index) <= level) return index;
  }
  return FIELD.width;
}

/** The seabed's y at x, by linear interpolation of the polyline. (Duplicated small
 *  on purpose: water.js must not import the world, and the renderer needs it too.) */
export function seaFloorY(x) {
  const pts = [
    [0, 780], [420, 760], [760, 700], [980, 640], [1100, 560], [1180, 520], [1280, 500],
  ];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    if (x >= ax && x <= bx) {
      const t = (x - ax) / (bx - ax || 1);
      return ay + (by - ay) * t;
    }
  }
  return pts[pts.length - 1][1];
}
