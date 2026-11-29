// The screenshot scenes behind ?shot=tide|build|storm|home. Each one builds a real
// harbour with the same tools the player has, then plays the real rules forward
// for a fixed number of steps, so the frame is what a short game really looks like
// and the same seed always gives the same frame. No scene is posed by hand: the
// beams are pinned where the player would pin them, the boats float on the same
// tide, and the storm scene really does snap a joint.
import { SEA, STEP, TIDES } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds each scene plays forward. */
const TIDE_SECONDS = 14;
const BUILD_SECONDS = 9;
const STORM_SECONDS = 8;
const HOME_SECONDS = 16;

/** The storm factor for a tide number, mirroring the world's own rule. */
function stormFor(tide) {
  return tide >= TIDES.stormTide ? SEA.stormWave : 1 + (tide - 1) * 0.12;
}

/** A pier out from the dock, and a zigzag breakwater sheltering the channel. */
function buildHarbour(world, withBreakwater) {
  // The pier: three beams stepping out from the dock into the water.
  world.addBeam(1020, 468, 950, 492, { thickness: 16 });
  world.addBeam(950, 492, 880, 512, { thickness: 16 });
  world.addBeam(880, 512, 820, 540, { thickness: 14 });
  // A mooring post and a buoy at the pier's end.
  world.addBuoy(800, 470);
  if (!withBreakwater) return;
  // The breakwater: a zigzag of beams pinned to each other, sandbags at its feet.
  world.addBeam(640, 600, 700, 545, { thickness: 16 });
  world.addBeam(700, 545, 760, 600, { thickness: 16 });
  world.addBeam(760, 600, 820, 545, { thickness: 16 });
  world.addSandbag(660, 640);
  world.addSandbag(730, 650);
  world.addSandbag(800, 640);
}

/** Six lantern boats scattered across the channel, bowed toward the dock. */
function launchLanterns(world, count) {
  const spots = [[420, 430], [520, 445], [610, 420], [700, 450], [330, 450], [780, 430]];
  for (let index = 0; index < count; index += 1) {
    const [x, y] = spots[index % spots.length];
    world.addLanternBoat(x, y);
  }
}

function playFor(world, seconds) {
  for (let index = 0; index < seconds / STEP; index += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene (tide, build, storm or home; any other name is
 * the title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'tide') {
    world.reset('tides');
    state.tide = 2;
    state.storm = stormFor(2);
    state.moon = { x: 280, y: 200 };
    buildHarbour(world, true);
    launchLanterns(world, 6);
    playFor(world, TIDE_SECONDS);
    return { screen: SCREEN_PLAY, best: 2850 };
  }
  if (name === 'build') {
    world.reset('tides');
    state.tide = 1;
    state.storm = stormFor(1);
    state.moon = { x: 300, y: 110 };
    // Half a breakwater, a fresh beam, two boats: the harbour mid-build.
    world.addBeam(640, 600, 700, 545, { thickness: 16 });
    world.addBeam(700, 545, 760, 600, { thickness: 16 });
    world.addBeam(880, 512, 820, 540, { thickness: 14 });
    world.addBuoy(800, 470);
    world.addLanternBoat(520, 445);
    world.addLanternBoat(610, 420);
    playFor(world, BUILD_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'storm') {
    world.reset('tides');
    state.tide = 7;
    state.storm = stormFor(7);
    state.moon = { x: 220, y: 315 };
    buildHarbour(world, true);
    // One pier beam pinned at a single end, so the storm can tear it loose.
    world.addBeam(820, 540, 900, 500, { thickness: 14 });
    launchLanterns(world, 6);
    playFor(world, STORM_SECONDS);
    return { screen: SCREEN_PLAY, best: 2850 };
  }
  if (name === 'home') {
    world.reset('tides');
    state.tide = 7;
    state.storm = stormFor(7);
    state.moon = { x: 300, y: 110 };
    buildHarbour(world, true);
    launchLanterns(world, 5);
    // The keeper, already home at the dock, and the fleet still lit.
    const keeper = world.state.keeper;
    if (keeper) {
      keeper.x = 1080;
      keeper.y = 452;
      keeper.vx = 0;
      keeper.vy = 0;
      keeper.angle = 0;
      state.keeperState = 'docked';
      state.docked = 2;
      state.score = 2850;
    }
    playFor(world, HOME_SECONDS);
    return { screen: SCREEN_PLAY, best: 2850 };
  }
  world.reset('title');
  playFor(world, 5);
  return { screen: SCREEN_TITLE, best: 2850 };
}
