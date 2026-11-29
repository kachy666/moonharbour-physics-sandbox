// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x800 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Everything is canvas-drawn — no images, no fonts to
// fetch — so the game plays offline from its own files.
import {
  DOCK, FIELD, FONT, LIGHTHOUSE, MOON, PALETTE, SEABED, TIDES,
} from './config.js';
import { TOOLBAR } from './input.js';
import { TOOLS } from './config.js';
import { moonPhase, seaFloorY } from './water.js';
import { samplePoints, worldPoint } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

const PANEL = { width: 640, top: 150, line: 32, bottom: 64 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const tideLabel = cachedLabel('Tide ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  /** Draw text at (x, y) with the caller's current textBaseline: drawHud and the
   *  toolbar use 'top' (so a line at y never clips above the frame), panels use
   *  'alphabetic'. This helper never sets the baseline itself. */
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawSky(state, view) {
    const gradient = context.createLinearGradient(0, 0, 0, 460);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, 480);
    // Stars, twinkling with the world's clock.
    for (const star of state.stars) {
      const alpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(state.time * 1.5 + star.twinkle));
      context.globalAlpha = alpha;
      context.fillStyle = PALETTE.star;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    // The moon, big and low, with its glow: the thing the player drags.
    const moon = state.moon;
    const glow = context.createRadialGradient(moon.x, moon.y, MOON.radius * 0.5, moon.x, moon.y, MOON.radius * 3.2);
    glow.addColorStop(0, PALETTE.moonGlow);
    glow.addColorStop(1, 'rgba(253, 246, 216, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(moon.x, moon.y, MOON.radius * 3.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(moon.x, moon.y, MOON.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(180, 170, 130, 0.5)';
    context.beginPath();
    context.arc(moon.x - 16, moon.y - 12, 8, 0, Math.PI * 2);
    context.arc(moon.x + 14, moon.y + 16, 5, 0, Math.PI * 2);
    context.arc(moon.x + 20, moon.y - 14, 4, 0, Math.PI * 2);
    context.arc(moon.x - 2, moon.y + 6, 3, 0, Math.PI * 2);
    context.fill();
    // The moon's drag box: shown only while the player holds the moon or has
    // the Moon tool picked, so it never clutters a screenshot of the harbour.
    if (view.moonHeld || view.tool === 'moon') {
      context.strokeStyle = 'rgba(238, 241, 245, 0.5)';
      context.lineWidth = 2;
      context.setLineDash([6, 8]);
      context.strokeRect(MOON.minX - 8, MOON.minY - 8, MOON.maxX - MOON.minX + 16, MOON.maxY - MOON.minY + 16);
      context.setLineDash([]);
    }
  }

  function drawSea(state, world) {
    // The deep fill, following the wave surface.
    context.beginPath();
    context.moveTo(0, FIELD.height);
    for (let x = 0; x <= FIELD.width; x += 16) {
      context.lineTo(x, world.waterAt(x, state.time));
    }
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    const gradient = context.createLinearGradient(0, 380, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.seaTop);
    gradient.addColorStop(0.35, PALETTE.seaMid);
    gradient.addColorStop(1, PALETTE.seaDeep);
    context.fillStyle = gradient;
    context.fill();
    // A lighter band just under the surface, and foam on the crest.
    context.beginPath();
    context.moveTo(0, FIELD.height);
    for (let x = 0; x <= FIELD.width; x += 16) {
      context.lineTo(x, world.waterAt(x, state.time) + 7);
    }
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fillStyle = 'rgba(29, 90, 134, 0.55)';
    context.fill();
    context.strokeStyle = PALETTE.foam;
    context.lineWidth = 2;
    context.globalAlpha = 0.75;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 16) {
      const y = world.waterAt(x, state.time);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    // A second, fainter swell line just below the crest, for depth.
    context.globalAlpha = 0.22;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 16) {
      const y = world.waterAt(x, state.time) + 14;
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawShore() {
    // The seabed across the whole width, so a sandbag resting on it never looks
    // as if it floats in open water: dark sand under the sea, pale where it dries.
    context.beginPath();
    context.moveTo(SEABED[0][0], SEABED[0][1]);
    for (const [x, y] of SEABED.slice(1)) {
      context.lineTo(x, y);
    }
    context.lineTo(1280, FIELD.height);
    context.lineTo(0, FIELD.height);
    context.closePath();
    context.fillStyle = '#232c44';
    context.fill();
    // Sand: the seabed from the waterline to the bottom, on the right.
    context.beginPath();
    context.moveTo(980, 640);
    context.lineTo(1100, 560);
    context.lineTo(1180, 520);
    context.lineTo(1280, 500);
    context.lineTo(1280, FIELD.height);
    context.lineTo(980, FIELD.height);
    context.closePath();
    context.fillStyle = PALETTE.sand;
    context.fill();
    context.fillStyle = PALETTE.sandDark;
    context.beginPath();
    context.moveTo(1100, 560);
    context.lineTo(1180, 520);
    context.lineTo(1280, 500);
    context.lineTo(1280, 530);
    context.lineTo(1180, 552);
    context.lineTo(1100, 592);
    context.closePath();
    context.fill();
    // Rocks at the water's edge.
    context.fillStyle = PALETTE.rock;
    for (const [x, y, r] of [[1050, 600, 22], [1090, 585, 16], [1130, 560, 19], [1000, 640, 14]]) {
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawDockAndLighthouse(state) {
    // The dock: planks on posts reaching into the water, each post down to the seabed.
    context.fillStyle = PALETTE.woodDark;
    for (const x of [DOCK.x0 + 8, (DOCK.x0 + DOCK.x1) / 2, DOCK.x1 - 8]) {
      const bottom = seaFloorY(x);
      context.fillRect(x - 4, DOCK.y, 8, bottom - DOCK.y);
    }
    context.fillStyle = PALETTE.wood;
    context.fillRect(DOCK.x0, DOCK.y - 8, DOCK.x1 - DOCK.x0, 12);
    context.fillStyle = PALETTE.woodLight;
    context.fillRect(DOCK.x0, DOCK.y - 8, DOCK.x1 - DOCK.x0, 3);
    // The lighthouse: striped tower on the shore, lamp on top.
    const top = LIGHTHOUSE.baseY - LIGHTHOUSE.height;
    context.fillStyle = PALETTE.lighthouse;
    context.beginPath();
    context.moveTo(LIGHTHOUSE.x - 26, LIGHTHOUSE.baseY);
    context.lineTo(LIGHTHOUSE.x - 16, top + 26);
    context.lineTo(LIGHTHOUSE.x + 16, top + 26);
    context.lineTo(LIGHTHOUSE.x + 26, LIGHTHOUSE.baseY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.lighthouseRed;
    context.beginPath();
    context.moveTo(LIGHTHOUSE.x - 22, LIGHTHOUSE.baseY - 70);
    context.lineTo(LIGHTHOUSE.x - 19, LIGHTHOUSE.baseY - 104);
    context.lineTo(LIGHTHOUSE.x + 19, LIGHTHOUSE.baseY - 104);
    context.lineTo(LIGHTHOUSE.x + 22, LIGHTHOUSE.baseY - 70);
    context.closePath();
    context.fill();
    context.fillStyle = '#2a2f3a';
    context.fillRect(LIGHTHOUSE.x - 20, top + 6, 40, 20);
    // The sweeping beam: it turns with the world's clock.
    const angle = state.time * 0.5;
    const lampX = LIGHTHOUSE.x;
    const lampY = top + 16;
    const beamGrad = context.createLinearGradient(lampX, lampY, lampX + Math.cos(angle) * LIGHTHOUSE.beamLength, lampY + Math.sin(angle) * LIGHTHOUSE.beamLength);
    beamGrad.addColorStop(0, PALETTE.beamLight);
    beamGrad.addColorStop(1, 'rgba(255, 236, 170, 0)');
    context.fillStyle = beamGrad;
    context.beginPath();
    context.moveTo(lampX, lampY);
    const spread = 0.16;
    context.lineTo(lampX + Math.cos(angle - spread) * LIGHTHOUSE.beamLength, lampY + Math.sin(angle - spread) * LIGHTHOUSE.beamLength);
    context.lineTo(lampX + Math.cos(angle + spread) * LIGHTHOUSE.beamLength, lampY + Math.sin(angle + spread) * LIGHTHOUSE.beamLength);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.lantern;
    context.beginPath();
    context.arc(lampX, lampY, 7, 0, Math.PI * 2);
    context.fill();
  }

  function drawBeam(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.fillStyle = PALETTE.wood;
    context.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
    context.fillStyle = PALETTE.woodLight;
    context.fillRect(-body.w / 2, -body.h / 2, body.w, 3);
    context.fillStyle = PALETTE.woodDark;
    context.fillRect(-body.w / 2, body.h / 2 - 3, body.w, 3);
    // Nails at the pinned ends.
    context.fillStyle = '#2a2f3a';
    context.beginPath();
    context.arc(-body.w / 2 + 8, 0, 2.5, 0, Math.PI * 2);
    context.arc(body.w / 2 - 8, 0, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawBoat(body, keeper) {
    const lit = body.data.lit !== false && Math.abs(body.angle) < 1.2;
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    // Hull: a little curved boat.
    context.fillStyle = keeper ? PALETTE.keeper : '#7a4a22';
    context.beginPath();
    context.moveTo(-22, -4);
    context.lineTo(22, -4);
    context.lineTo(16, 10);
    context.quadraticCurveTo(0, 16, -16, 10);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0, 0, 0, 0.25)';
    context.fillRect(-22, -4, 44, 3);
    // Mast and lantern: the warm light that says "someone is aboard".
    context.strokeStyle = PALETTE.woodDark;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(0, -4);
    context.lineTo(0, -26);
    context.stroke();
    if (lit) {
      const glow = context.createRadialGradient(0, -30, 2, 0, -30, 26);
      glow.addColorStop(0, PALETTE.lanternGlow);
      glow.addColorStop(1, 'rgba(255, 181, 46, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(0, -30, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.lantern;
      context.beginPath();
      context.arc(0, -30, 5, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = '#3a3f4a';
      context.beginPath();
      context.arc(0, -30, 5, 0, Math.PI * 2);
      context.fill();
    }
    if (keeper) {
      // The keeper: a small figure with a hat, rowing.
      context.fillStyle = '#c94f43';
      context.beginPath();
      context.arc(-6, -12, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#e8c96a';
      context.fillRect(-11, -19, 10, 3);
    }
    context.restore();
  }

  function drawCircleBody(body) {
    if (body.data.kind === 'buoy') {
      context.fillStyle = '#d23b2e';
      context.beginPath();
      context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#eef1f5';
      context.fillRect(body.x - body.r, body.y - 4, body.r * 2, 8);
      context.strokeStyle = '#8a2a20';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
      context.stroke();
      return;
    }
    // Sandbag: a heavy brown sack.
    context.fillStyle = '#9a7b4f';
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#6b5330';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(body.x, body.y, body.r * 0.7, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#6b5330';
    context.fillRect(body.x - 3, body.y - body.r - 4, 6, 6);
  }

  function drawRopes(state) {
    context.strokeStyle = PALETTE.rope;
    context.lineWidth = 2;
    for (const joint of state.joints) {
      if (!joint.slack) continue;
      const pa = worldPoint(joint.a, joint.ax, joint.ay);
      const pb = joint.b ? worldPoint(joint.b, joint.bx, joint.by) : { x: joint.bx, y: joint.by };
      const sag = Math.max(0, (Math.hypot(pb.x - pa.x, pb.y - pa.y) - joint.rest) * 0 + 12);
      context.beginPath();
      context.moveTo(pa.x, pa.y);
      context.quadraticCurveTo((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + sag, pb.x, pb.y);
      context.stroke();
    }
    // Pin joints: a small bolt where a beam is pinned.
    context.fillStyle = '#2a2f3a';
    for (const joint of state.joints) {
      if (joint.slack) continue;
      const pa = worldPoint(joint.a, joint.ax, joint.ay);
      context.beginPath();
      context.arc(pa.x, pa.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    context.fillStyle = PALETTE.foam;
    for (const particle of state.particles) {
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  function drawGusts(state) {
    context.strokeStyle = 'rgba(223, 232, 255, 0.6)';
    context.lineWidth = 2;
    for (const gust of state.gusts) {
      const fade = gust.life / gust.maxLife;
      context.globalAlpha = fade * 0.8;
      context.beginPath();
      context.moveTo(gust.x0, gust.y0);
      context.lineTo(gust.x0 + gust.nx * 90, gust.y0 + gust.ny * 90);
      context.stroke();
      context.beginPath();
      context.moveTo(gust.x0 + 20, gust.y0 + 26);
      context.lineTo(gust.x0 + 20 + gust.nx * 70, gust.y0 + 26 + gust.ny * 70);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawDragGhost(view) {
    const drag = view.drag;
    if (!drag) return;
    if (drag.tool === 'wind') {
      context.strokeStyle = 'rgba(223, 232, 255, 0.9)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(drag.x0, drag.y0);
      context.lineTo(drag.x1, drag.y1);
      context.stroke();
      return;
    }
    context.save();
    context.translate((drag.x0 + drag.x1) / 2, (drag.y0 + drag.y1) / 2);
    context.rotate(Math.atan2(drag.y1 - drag.y0, drag.x1 - drag.x0));
    context.globalAlpha = 0.65;
    context.fillStyle = PALETTE.woodLight;
    const length = Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0);
    context.fillRect(-length / 2, -7, length, 14);
    context.restore();
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(`${tideLabel(state.tide)} / ${TIDES.count} · ${moonPhase(state.tide)}`, 24, 18, 26, PALETTE.text, 'left');
    text(scoreLabel(state.score), FIELD.width / 2, 18, 26, PALETTE.text, 'center');
    text(`Boats home ${state.docked} · Broken ${state.broken}`, FIELD.width - 24, 18, 26, PALETTE.text, 'right');
    if (state.mode === 'tides') {
      const left = Math.max(0, Math.ceil(TIDES.seconds - state.tideTime));
      text(`Next tide in ${left}s — build, then hold on`, FIELD.width / 2, 52, 20, PALETTE.muted, 'center');
    } else if (state.mode === 'sandbox') {
      text('Sandbox — no tides, just build', FIELD.width / 2, 52, 20, PALETTE.muted, 'center');
    }
    if (state.messageTime > 0 && state.message) {
      text(state.message, FIELD.width / 2, 84, 22, PALETTE.lantern, 'center');
    }
  }

  function drawToolIcon(toolId, x, y) {
    context.save();
    context.translate(x, y);
    if (toolId === 'beam' || toolId === 'plank') {
      context.rotate(-0.4);
      context.fillStyle = PALETTE.woodLight;
      context.fillRect(-22, -5, 44, 10);
    } else if (toolId === 'buoy') {
      context.fillStyle = '#d23b2e';
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#eef1f5';
      context.fillRect(-12, -3, 24, 6);
    } else if (toolId === 'boat') {
      context.fillStyle = '#7a4a22';
      context.beginPath();
      context.moveTo(-16, -2);
      context.lineTo(16, -2);
      context.lineTo(11, 8);
      context.quadraticCurveTo(0, 12, -11, 8);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.lantern;
      context.beginPath();
      context.arc(0, -12, 4, 0, Math.PI * 2);
      context.fill();
    } else if (toolId === 'sandbag') {
      context.fillStyle = '#9a7b4f';
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
    } else if (toolId === 'rope') {
      context.strokeStyle = PALETTE.rope;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-16, 8);
      context.quadraticCurveTo(0, -14, 16, 8);
      context.stroke();
    } else if (toolId === 'moon') {
      context.fillStyle = PALETTE.moon;
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
    } else if (toolId === 'wind') {
      context.strokeStyle = '#dfe8ff';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-16, -4);
      context.lineTo(12, -4);
      context.moveTo(4, -10);
      context.lineTo(14, -4);
      context.lineTo(4, 2);
      context.moveTo(-10, 8);
      context.lineTo(14, 8);
      context.stroke();
    } else if (toolId === 'eraser') {
      context.strokeStyle = '#e5534b';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-10, -10);
      context.lineTo(10, 10);
      context.moveTo(10, -10);
      context.lineTo(-10, 10);
      context.stroke();
    }
    context.restore();
  }

  function drawToolbar(view) {
    context.fillStyle = PALETTE.toolbar;
    context.fillRect(0, TOOLBAR.y, FIELD.width, TOOLBAR.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, TOOLBAR.y, FIELD.width, 2);
    for (let index = 0; index < TOOLS.length; index += 1) {
      const tool = TOOLS[index];
      const x = TOOLBAR.x0 + index * (TOOLBAR.slot + TOOLBAR.gap);
      const active = view.tool === tool.id;
      if (active) {
        context.fillStyle = 'rgba(255, 181, 46, 0.16)';
        context.fillRect(x, TOOLBAR.y + 4, TOOLBAR.slot, TOOLBAR.height - 8);
        context.strokeStyle = PALETTE.toolActive;
        context.lineWidth = 2;
        context.strokeRect(x, TOOLBAR.y + 4, TOOLBAR.slot, TOOLBAR.height - 8);
      }
      drawToolIcon(tool.id, x + 22, TOOLBAR.y + 32);
      text(`${tool.key} ${tool.name}`, x + 46, TOOLBAR.y + 12, 19, active ? PALETTE.toolActive : PALETTE.text, 'left');
      text(tool.hint, x + 46, TOOLBAR.y + 36, 15, PALETTE.muted, 'left');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.lantern, 'center');
  }

  const TITLE_LINES = [
    'Drag the moon. Raise the tide. Bring the keeper home.',
    'Build piers and breakwaters from beams, buoys and sandbags,',
    'float lantern boats, and shelter the channel through 7 tides.',
    'Storm tide 7 will test everything you built.',
    '',
  ];
  const HELP_LINES = [
    '1–9 pick a tool · drag to place beams · click to spawn boats',
    'Drag the moon to raise or lower the tide · drag the sky for wind',
    'Rope ties two parts together · Eraser removes a part',
    'Space starts / pauses · N next tide · B sandbox · R restart',
  ];

  /** Paint one frame: the harbour, then the HUD, toolbar, or a panel for the screen. */
  function draw(state, world, screen, best, view) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, view);
    drawSea(state, world);
    drawShore();
    drawDockAndLighthouse(state);
    drawRopes(state);
    for (const body of state.bodies) {
      if (body.kind === 'beam') drawBeam(body);
      else if (body.kind === 'boat') drawBoat(body, body.data.kind === 'keeper');
      else drawCircleBody(body);
    }
    drawParticles(state);
    drawGusts(state);
    drawDragGhost(view);
    drawHud(state);
    drawToolbar(view);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = best > 0 ? bestLabel(best) : 'Seven tides. One keeper. One moon.';
      drawPanel('MOONHARBOUR', TITLE_LINES, 'Press Space to begin the seven tides');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The tide waits for no one — except right now.'], 'Press P to keep playing');
    } else if (screen === SCREEN_HELP) {
      drawPanel('How to play', HELP_LINES, 'Press H to go back');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `Final score ${state.score} · Boats home ${state.docked} · Joints broken ${state.broken}`,
        state.docked >= 4 ? 'The keeper sings your name in the tavern tonight.' : 'The keeper will try again when the moon is kinder.',
        '',
      ];
      lines[2] = bestLabel(best);
      drawPanel('The seven tides are done', lines, 'Press R to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}
