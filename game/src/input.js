// Input only: the mouse, the keyboard, and the toolbar. It turns clicks and drags
// into calls on the world — it never simulates or draws anything itself. The canvas
// reports pointer positions in its own pixels; this layer converts them to the
// 1280x800 playfield.
import { FIELD, MOON, TOOLS } from './config.js';
import { clampMoon } from './water.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_NEXT_TIDE = 4;
export const ACTION_RESTART = 8;
export const ACTION_HELP = 16;
export const ACTION_SANDBOX = 32;

/** The toolbar strip at the bottom of the playfield. */
export const TOOLBAR = { y: 736, height: 64, slot: 134, gap: 5, x0: 8 };

export function toolbarSlotAt(x, y) {
  if (y < TOOLBAR.y || y >= TOOLBAR.y + TOOLBAR.height) return -1;
  const slot = Math.floor((x - TOOLBAR.x0) / (TOOLBAR.slot + TOOLBAR.gap));
  if (slot < 0 || slot >= TOOLS.length) return -1;
  return slot;
}

export function createInput(canvas, world) {
  let tool = 'beam';
  let actions = 0;
  let dragging = null;
  let ropeFirst = null;
  let moonHeld = false;

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = FIELD.width / rect.width;
    const scaleY = FIELD.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function nearMoon(point) {
    const moon = world.state.moon;
    return Math.hypot(point.x - moon.x, point.y - moon.y) < MOON.grabRadius;
  }

  function onPointerDown(event) {
    const point = toField(event);
    const slot = toolbarSlotAt(point.x, point.y);
    if (slot >= 0) {
      tool = TOOLS[slot].id;
      ropeFirst = null;
      dragging = null;
      return;
    }
    if (tool === 'moon' || (tool !== 'eraser' && nearMoon(point))) {
      moonHeld = true;
      world.state.moon = clampMoon(point.x, point.y);
      return;
    }
    if (tool === 'eraser') {
      const body = world.bodyAt(point.x, point.y);
      if (body && world.removeBody(body)) world.say('Erased.');
      return;
    }
    if (tool === 'buoy') {
      world.addBuoy(point.x, point.y);
      return;
    }
    if (tool === 'boat') {
      world.addLanternBoat(point.x, point.y);
      return;
    }
    if (tool === 'sandbag') {
      world.addSandbag(point.x, point.y);
      return;
    }
    if (tool === 'rope') {
      const body = world.bodyAt(point.x, point.y);
      if (!body) return;
      if (!ropeFirst) {
        ropeFirst = body;
        world.say('Rope: now click a second part.');
      } else if (body !== ropeFirst) {
        world.addRope(ropeFirst, body);
        world.say('Roped together.');
        ropeFirst = null;
      }
      return;
    }
    if (tool === 'beam' || tool === 'plank' || tool === 'wind') {
      dragging = { tool, x0: point.x, y0: point.y, x1: point.x, y1: point.y };
    }
  }

  function onPointerMove(event) {
    const point = toField(event);
    if (moonHeld) {
      world.state.moon = clampMoon(point.x, point.y);
      return;
    }
    if (dragging) {
      dragging.x1 = point.x;
      dragging.y1 = point.y;
    }
  }

  function onPointerUp(event) {
    const point = toField(event);
    if (moonHeld) {
      moonHeld = false;
      return;
    }
    if (!dragging) return;
    const drag = dragging;
    dragging = null;
    if (drag.tool === 'wind') {
      world.addGust(drag.x0, drag.y0, drag.x1, drag.y1);
      return;
    }
    const length = Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0);
    if (length < 26) return;
    if (drag.tool === 'beam') {
      world.addBeam(drag.x0, drag.y0, drag.x1, drag.y1, { thickness: 16 });
    } else {
      world.addBeam(drag.x0, drag.y0, drag.x1, drag.y1, { thickness: 10, mass: length * 0.03 });
    }
  }

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (key === 'p') actions |= ACTION_PAUSE;
    else if (key === 'n') actions |= ACTION_NEXT_TIDE;
    else if (key === 'r') actions |= ACTION_RESTART;
    else if (key === 'h') actions |= ACTION_HELP;
    else if (key === 'b') actions |= ACTION_SANDBOX;
    else {
      const found = TOOLS.find((item) => item.key === key);
      if (found) {
        tool = found.id;
        ropeFirst = null;
      }
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  return {
    get tool() { return tool; },
    set tool(next) { tool = next; ropeFirst = null; },
    get drag() { return dragging; },
    get ropeFirst() { return ropeFirst; },
    get moonHeld() { return moonHeld; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
