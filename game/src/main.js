// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// help and game over.
//
// ?seed=N fixes the stars, the splashes and the waves. ?shot=tide|build|storm|home
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DOCKED, EVENT_KEEPER_LOST, EVENT_OVER, EVENT_TIDE_END } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_NEXT_TIDE, ACTION_PAUSE, ACTION_RESTART, ACTION_SANDBOX, createInput,
} from './input.js';
import {
  SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best, {
      tool: 'beam', drag: null, ropeFirst: null, moonHeld: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startTides() {
    world.reset('tides');
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Seven tides. Bring the keeper home.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`The seven tides are done. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_HELP) {
      screen = screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      return;
    }
    if (actions & ACTION_RESTART) {
      startTides();
      return;
    }
    if (actions & ACTION_SANDBOX) {
      world.reset('sandbox');
      screen = SCREEN_PLAY;
      announce('Sandbox. No tides, just build.');
      return;
    }
    if (actions & ACTION_NEXT_TIDE && screen === SCREEN_PLAY && world.state.mode === 'tides') {
      world.state.tideTime = 45;
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startTides();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const events = world.step(STEP);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_DOCKED) announce(`The keeper is home. Score ${world.state.score}.`);
    else if (events & EVENT_KEEPER_LOST) announce('The keeper capsized. He will try again next tide.');
    else if (events & EVENT_TIDE_END) announce(`Tide ${world.state.tide}. Score ${world.state.score}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, world, screen, best, input);
  }

  // Leaving the tab pauses a running game rather than letting the tide rise unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Moonharbour. Drag the moon, build the harbour, bring the keeper home. Press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
