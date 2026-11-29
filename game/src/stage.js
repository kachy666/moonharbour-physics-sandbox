// Screenshot staging: ?shot=tide|build|storm|home&seed=7 builds a fixed,
// lively scene and runs it forward, so every screenshot is a real render
// of the game mid-play, never a posed mock-up.
import { addLink, addPoint, DOCK } from './world.js';
import { makeLanternBoat, placeBoat } from './keeper.js';
import { setMoon, surfaceY } from './sea.js';
import { range } from './rng.js';

function pier(game, x0, x1, deckY) {
  const { world } = game;
  const posts = [];
  for (let x = x0; x <= x1; x += 70) {
    posts.push(addPoint(world, x, deckY, { r: 6, fixed: true, kind: 'anchor' }));
  }
  const joints = [];
  for (let x = x0 + 35; x < x1; x += 70) {
    joints.push(addPoint(world, x, deckY + 6, { r: 7, mass: 1, kind: 'wood', buoy: 0.9 }));
  }
  const links = [];
  for (let i = 0; i < posts.length - 1; i++) {
    links.push(addLink(world, posts[i], joints[i], 'beam'));
    links.push(addLink(world, joints[i], posts[i + 1], 'beam'));
  }
  return { posts, joints, links };
}

function ropeLine(game, x0, y0, x1, y1, n) {
  const { world } = game;
  let prev = addPoint(world, x0, y0, { r: 6, fixed: true, kind: 'anchor' });
  for (let i = 1; i <= n; i++) {
    const p = addPoint(world, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + 8, { r: 5, mass: 0.7, kind: 'wood', buoy: 0.9 });
    addLink(world, prev, p, 'rope');
    prev = p;
  }
  return prev;
}

function runSteps(game, n) {
  for (let i = 0; i < n; i++) game.step();
}

export function stageShot(game, shot) {
  const { world, sea, keeper, rng } = game;
  // A clean harbour, then the scene. The keeper's boat is rebuilt with
  // placeBoat so it is a live, simulated boat again, not a leftover
  // pointing at points the clear just removed.
  world.points.length = 0;
  world.links.length = 0;
  // Hold the tide clock for every staged scene: the live loop must never
  // complete a tide or time one out before the screenshot is taken, or
  // the banner covers the scene. The physics still runs; only the rules
  // are paused.
  game.bannerHold = true;
  keeper.lanterns = [
    makeLanternBoat(world, range(rng, 480, 560), surfaceY(sea, 520) - 4),
    makeLanternBoat(world, range(rng, 700, 800), surfaceY(sea, 750) - 4),
  ];
  keeper.status = 'playing';
  keeper.statusTime = 0;
  keeper.timeLeft = 90;
  game.paused = false;

  if (shot === 'tide') {
    setMoon(sea, 420, 250); // low moon: the water is high
    sea.storm = 0.05;
    pier(game, 880, 1100, 430);
    placeBoat(world, sea, keeper, 620);
    runSteps(game, 260);
  } else if (shot === 'build') {
    setMoon(sea, 900, 110);
    sea.storm = 0.1;
    pier(game, 860, 1120, 426);
    ropeLine(game, 900, 430, 1060, 470, 4);
    // Sandbags piled against the swell.
    for (let i = 0; i < 5; i++) {
      addPoint(world, 980 + (i % 3) * 22 - 22, 600 - Math.floor(i / 3) * 20, { r: 12, mass: 2.4, kind: 'sand', buoy: 0.15 });
    }
    for (let i = 0; i < 3; i++) {
      addPoint(world, 760 + i * 30, surfaceY(sea, 760) - 6, { r: 11, mass: 0.8, kind: 'buoy', buoy: 1.4 });
    }
    placeBoat(world, sea, keeper, 950);
    runSteps(game, 200);
  } else if (shot === 'storm') {
    setMoon(sea, 500, 270); // moon on the horizon: storm surge
    sea.storm = 1.0;
    const { links } = pier(game, 840, 1120, 424);
    // One beam in the middle of the pier is already failing: break it
    // mid-flight so the pier sags and the harbour really collapses.
    const weak = links[Math.floor(links.length / 2)];
    placeBoat(world, sea, keeper, 700);
    runSteps(game, 300);
    if (weak) {
      weak.broken = true;
      world.events.push({ type: 'snap', x: (weak.a.x + weak.b.x) / 2, y: (weak.a.y + weak.b.y) / 2, t: world.time });
      world.links = world.links.filter((l) => l !== weak);
    }
    runSteps(game, 120);
  } else if (shot === 'home') {
    setMoon(sea, 1000, 100);
    sea.storm = 0;
    pier(game, 900, 1120, 426);
    placeBoat(world, sea, keeper, DOCK.x0 + 40);
    runSteps(game, 150);
    keeper.status = 'tideDone';
    keeper.statusTime = 0.5;
    keeper.message = '+150 — the keeper is home';
    keeper.score = 150;
    // Lantern sparkles over the dock. Life 99 keeps them glowing through
    // the seconds of live play before the screenshot.
    for (let i = 0; i < 12; i++) {
      game.render.parts.push({
        x: DOCK.x0 + range(rng, 0, 140), y: DOCK.y - range(rng, 20, 120),
        vx: (rng() - 0.5) * 0.6, vy: -0.4 - rng() * 0.6, life: 99, kind: 'spark',
      });
    }
  } else {
    runSteps(game, 120);
  }
}
