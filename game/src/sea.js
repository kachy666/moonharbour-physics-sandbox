// The sea: a moon-driven tide, a wave heightfield and wind gusts.
// The moon is the tide's handle: drag it low and the water climbs the
// harbour walls; push it high and the sea drops away from the dock.
import { clamp } from './rng.js';

export function makeSea(rng) {
  return {
    level: 0.45, // current tide level, 0 low water .. 1 high water
    target: 0.45, // where the moon is pulling it
    storm: 0, // 0 calm .. 1 full storm
    time: 0,
    phases: [rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2],
    moon: { x: 980, y: 120 },
  };
}

// The still-water line for the current tide level.
export function waterlineY(sea) {
  return 440 - sea.level * 110; // 440 at low water, 330 at high water
}

// Wave height at a horizontal position: three seeded swells, louder in a storm.
export function waveHeightAt(sea, x) {
  const t = sea.time;
  const amp = 2 + sea.storm * 7;
  const [p1, p2, p3] = sea.phases;
  return (
    amp * 0.55 * Math.sin(x * 0.02 + t * 1.25 + p1) +
    amp * 0.35 * Math.sin(x * 0.043 - t * 0.9 + p2) +
    amp * 0.45 * Math.sin(x * 0.011 + t * 2.1 + p3)
  );
}

export function surfaceY(sea, x) {
  return waterlineY(sea) + waveHeightAt(sea, x);
}

// Horizontal wind: a slow swell plus sharp gusts that grow with the storm.
export function windAt(sea) {
  const t = sea.time;
  const base = Math.sin(t * 0.11) * 0.6 + Math.sin(t * 0.031 + 2.0) * 0.4;
  const gust = Math.max(0, Math.sin(t * 0.53 + 1.0)) ** 2 * Math.sin(t * 1.7);
  return (base * 0.5 + gust * 1.2) * (0.35 + sea.storm * 1.4);
}

export function setMoon(sea, x, y) {
  sea.moon.x = clamp(x, 60, 1220);
  sea.moon.y = clamp(y, 40, 300);
  // Low moon (near the horizon) pulls the water high; high moon lets it drop.
  sea.target = clamp((sea.moon.y - 40) / 260, 0, 1);
}

export function stepSea(sea) {
  sea.time += 1 / 60;
  // The water eases toward the moon's pull, a few seconds behind the drag.
  sea.level += (sea.target - sea.level) * 0.005;
}
