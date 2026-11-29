// Tools: the build toolbar, the moon drag, and every pointer gesture.
// The toolbar is plain DOM buttons; the canvas takes the mouse.
import { addLink, addPoint, nearestLink, nearestPoint, removeLink, removePoint, seabedY, DOCK } from './world.js';
import { anchorAt } from './keeper.js';
import { setMoon } from './sea.js';
import { clamp } from './rng.js';

export const TOOLS = [
  { id: 'hand', label: 'Hand', key: '1', hint: 'Drag parts and the keeper' },
  { id: 'beam', label: 'Beam', key: '2', hint: 'Drag between two points to pin a beam' },
  { id: 'rope', label: 'Rope', key: '3', hint: 'Drag between two points to tie a rope' },
  { id: 'buoy', label: 'Buoy', key: '4', hint: 'Click to float a buoy' },
  { id: 'sandbag', label: 'Sandbag', key: '5', hint: 'Click to drop a sandbag' },
  { id: 'erase', label: 'Erase', key: '6', hint: 'Click a part to remove it' },
];

export function makeTools(game) {
  const tools = {
    selected: 'hand',
    drag: null, // { kind, from, x, y }
    moonDrag: false,
    handPoint: null,
    preview: null, // { x0, y0, x1, y1, kind } while aiming a beam/rope
  };
  // Point the game at the tools before anything calls selectTool on them.
  game.tools = tools;
  const bar = document.getElementById('toolbar');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.textContent = `${t.key} ${t.label}`;
    b.title = t.hint;
    b.dataset.tool = t.id;
    b.addEventListener('click', () => selectTool(game, t.id));
    bar.appendChild(b);
  }
  selectTool(game, 'hand');
  return tools;
}

export function selectTool(game, id) {
  game.tools.selected = id;
  game.tools.drag = null;
  game.tools.preview = null;
  document.querySelectorAll('#toolbar button').forEach((b) => {
    b.classList.toggle('on', b.dataset.tool === id);
  });
  const t = TOOLS.find((x) => x.id === id);
  document.getElementById('hint').textContent = t ? t.hint : '';
}

function canvasPos(canvas, e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * 1280,
    y: ((e.clientY - r.top) / r.height) * 720,
  };
}

function pickAnchor(game, x, y) {
  const { world } = game;
  const near = nearestPoint(world, x, y, 30);
  if (near) return near;
  return anchorAt(world, x, y);
}

export function bindPointer(game) {
  const canvas = game.canvas;
  const tools = game.tools;

  canvas.addEventListener('pointerdown', (e) => {
    const { x, y } = canvasPos(canvas, e);
    const { sea } = game;
    // The moon is always draggable, whatever the tool.
    if (Math.hypot(x - sea.moon.x, y - sea.moon.y) < 52) {
      tools.moonDrag = true;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (game.keeper.status === 'title') return;
    canvas.setPointerCapture(e.pointerId);
    if (tools.selected === 'hand') {
      const p = nearestPoint(game.world, x, y, 42);
      if (p && !p.fixed) tools.handPoint = p;
      return;
    }
    if (tools.selected === 'beam' || tools.selected === 'rope') {
      const from = pickAnchor(game, x, y);
      if (from) {
        tools.drag = { kind: tools.selected, from, x, y };
        tools.preview = { x0: from.x, y0: from.y, x1: x, y1: y, kind: tools.selected };
      }
      return;
    }
    if (tools.selected === 'buoy') {
      addPoint(game.world, x, y, { r: 11, mass: 0.8, kind: 'buoy', buoy: 1.4 });
      return;
    }
    if (tools.selected === 'sandbag') {
      addPoint(game.world, x, y, { r: 12, mass: 2.4, kind: 'sand', buoy: 0.15 });
      return;
    }
    if (tools.selected === 'erase') {
      const p = nearestPoint(game.world, x, y, 26);
      if (p && !p.fixed && p.kind !== 'boat') removePoint(game.world, p);
      else {
        const l = nearestLink(game.world, x, y, 22);
        if (l) removeLink(game.world, l);
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const { x, y } = canvasPos(canvas, e);
    if (tools.moonDrag) {
      setMoon(game.sea, x, y);
      return;
    }
    if (tools.handPoint) {
      const p = tools.handPoint;
      p.x += (x - p.x) * 0.45;
      p.y += (y - p.y) * 0.45;
      p.px = p.x - (x - p.px) * 0.2;
      p.py = p.y - (y - p.py) * 0.2;
      return;
    }
    if (tools.drag) {
      tools.drag.x = x;
      tools.drag.y = y;
      tools.preview = { x0: tools.drag.from.x, y0: tools.drag.from.y, x1: x, y1: y, kind: tools.drag.kind };
    }
  });

  const endDrag = (e) => {
    if (tools.moonDrag) {
      tools.moonDrag = false;
      return;
    }
    if (tools.handPoint) {
      tools.handPoint = null;
      return;
    }
    if (tools.drag) {
      const { x, y } = canvasPos(canvas, e);
      const to = pickAnchor(game, x, y);
      const from = tools.drag.from;
      if (to && to !== from) {
        const d = Math.hypot(to.x - from.x, to.y - from.y);
        if (d > 18 && d < 420) addLink(game.world, from, to, tools.drag.kind);
      }
      tools.drag = null;
      tools.preview = null;
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
}

export function bindKeys(game) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const t = TOOLS.find((x) => x.key === e.key);
    if (t) selectTool(game, t.id);
    if (e.key === ' ') {
      e.preventDefault();
      game.paused = !game.paused;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a') game.keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') game.keys.right = true;
    if (e.key === 'r' || e.key === 'R') game.resetTide();
    if (e.key === 'Enter' && game.keeper.status === 'title') game.start();
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') game.keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') game.keys.right = false;
  });
}
