// Boot: wire the harbour together and run the loop.
// ?seed=N fixes the night. ?shot=tide|build|storm|home stages a scene.
import { hashSeed, mulberry32 } from './rng.js';
import { makeSea, stepSea } from './sea.js';
import { makeWorld, stepWorld } from './world.js';
import { applyTide, makeKeeper, retryTide, rowKeeper, updateKeeper } from './keeper.js';
import { bindKeys, bindPointer, makeTools } from './tools.js';
import { makeRender, renderGame } from './render.js';
import { stageShot } from './stage.js';

const params = new URLSearchParams(location.search);
const seedText = params.get('seed') ?? '7';
const rng = mulberry32(hashSeed(seedText));
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const sea = makeSea(rng);
const world = makeWorld();
const keeper = makeKeeper(world, sea, rng);
const render = makeRender(rng);

const game = {
  canvas, ctx, sea, world, keeper, render, rng,
  tools: null,
  keys: { left: false, right: false },
  paused: false,
  frames: 0,
};

game.tools = makeTools(game);
bindPointer(game);
bindKeys(game);

game.start = () => {
  if (keeper.status === 'title') {
    keeper.status = 'playing';
    keeper.statusTime = 0;
    applyTide(keeper, sea);
  }
};
game.resetTide = () => retryTide(world, sea, keeper);

canvas.addEventListener('pointerdown', () => {
  if (keeper.status === 'title') game.start();
});
document.getElementById('pauseBtn').addEventListener('click', () => {
  game.paused = !game.paused;
});
document.getElementById('resetBtn').addEventListener('click', () => game.resetTide());
document.getElementById('clearBtn').addEventListener('click', () => {
  for (const p of [...world.points]) {
    if (!p.fixed && p.kind !== 'boat' && p.kind !== 'buoy') {
      const links = world.links.filter((l) => l.a === p || l.b === p);
      for (const l of links) world.links.splice(world.links.indexOf(l), 1);
      world.points.splice(world.points.indexOf(p), 1);
    }
  }
  for (const l of [...world.links]) {
    if (l.kind !== 'beam' || l.a.kind === 'boat' || l.b.kind === 'boat') continue;
    world.links.splice(world.links.indexOf(l), 1);
  }
});

// One fixed physics step: sea, world, keeper.
game.step = () => {
  stepSea(sea);
  stepWorld(world, sea);
  if (game.keys.left) rowKeeper(world, keeper, -1);
  if (game.keys.right) rowKeeper(world, keeper, 1);
  // A staged screenshot holds its banner: the tide never advances mid-shot.
  if (!game.bannerHold) updateKeeper(world, sea, keeper, 1 / 60);
};

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.paused) {
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 5) {
      game.step();
      acc -= 1 / 60;
      n++;
    }
  }
  renderGame(ctx, game, dt);
  game.frames++;
  if (game.frames === 3) {
    document.title = 'MOONHARBOUR ready';
    window.__moonharbour = { game, ready: true };
  }
}

if (shot) {
  stageShot(game, shot);
  keeper.status = keeper.status === 'title' ? 'playing' : keeper.status;
}
requestAnimationFrame(frame);
