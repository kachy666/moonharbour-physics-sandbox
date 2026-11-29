// Rendering: the night harbour on one canvas. Sky, moon, sea, sand,
// lighthouse, dock, every beam and boat, the spray and the HUD.
import { DOCK, seabedY } from './world.js';
import { surfaceY, waterlineY, windAt } from './sea.js';
import { tideName, litLanterns, TIDES } from './keeper.js';
import { clamp } from './rng.js';

export function makeRender(rng) {
  const stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({ x: rng() * 1280, y: rng() * 300, r: 0.6 + rng() * 1.5, tw: rng() * Math.PI * 2 });
  }
  return {
    stars,
    parts: [], // {x, y, vx, vy, life, kind, size}
    beamFlash: 0,
  };
}

function sky(ctx, render, sea, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 460);
  g.addColorStop(0, '#0a1030');
  g.addColorStop(0.55, '#1b2450');
  g.addColorStop(1, '#3a2b5e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 470);
  for (const s of render.stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#dfe8ff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // The moon: a glowing disc you can drag.
  const m = sea.moon;
  const glow = ctx.createRadialGradient(m.x, m.y, 8, m.x, m.y, 90);
  glow.addColorStop(0, 'rgba(255, 246, 200, 0.55)');
  glow.addColorStop(1, 'rgba(255, 246, 200, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(m.x - 90, m.y - 90, 180, 180);
  ctx.fillStyle = '#f7efc8';
  ctx.beginPath();
  ctx.arc(m.x, m.y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190, 175, 120, 0.55)';
  ctx.beginPath();
  ctx.arc(m.x - 10, m.y - 6, 7, 0, Math.PI * 2);
  ctx.arc(m.x + 12, m.y + 10, 5, 0, Math.PI * 2);
  ctx.arc(m.x + 6, m.y - 14, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 239, 200, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 40, 0, Math.PI * 2);
  ctx.stroke();
}

function seabed(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let x = 0; x <= 1280; x += 16) ctx.lineTo(x, seabedY(x));
  ctx.lineTo(1280, 720);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 500, 0, 720);
  g.addColorStop(0, '#8a6f4d');
  g.addColorStop(1, '#4a3823');
  ctx.fillStyle = g;
  ctx.fill();
  // Sand speckles.
  ctx.fillStyle = 'rgba(220, 190, 140, 0.25)';
  for (let x = 20; x < 1280; x += 47) {
    const y = seabedY(x) + 14 + ((x * 37) % 40);
    ctx.fillRect(x, y, 3, 2);
  }
}

function seaDraw(ctx, sea, t) {
  const wl = waterlineY(sea);
  // Deep water body.
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let x = 0; x <= 1280; x += 12) ctx.lineTo(x, surfaceY(sea, x));
  ctx.lineTo(1280, 720);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, wl - 20, 0, 720);
  g.addColorStop(0, '#274b73');
  g.addColorStop(0.4, '#16324f');
  g.addColorStop(1, '#0a1c30');
  ctx.fillStyle = g;
  ctx.fill();
  // Moonlight path on the water.
  ctx.fillStyle = 'rgba(247, 239, 200, 0.10)';
  const mx = sea.moon.x;
  ctx.beginPath();
  ctx.moveTo(mx - 130, 720);
  for (let x = mx - 130; x <= mx + 130; x += 12) ctx.lineTo(x, surfaceY(sea, x));
  ctx.lineTo(mx + 130, 720);
  ctx.closePath();
  ctx.fill();
  // Crest lines.
  ctx.strokeStyle = 'rgba(190, 220, 255, 0.35)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let x = 0; x <= 1280; x += 12) {
      const y = surfaceY(sea, x) + 14 + k * 26;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Foam on the crest.
  ctx.strokeStyle = 'rgba(230, 244, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= 1280; x += 12) {
    const y = surfaceY(sea, x);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function lighthouse(ctx, t) {
  // Rock.
  ctx.fillStyle = '#5d5a52';
  ctx.beginPath();
  ctx.moveTo(28, 660);
  ctx.lineTo(52, 528);
  ctx.lineTo(150, 520);
  ctx.lineTo(196, 660);
  ctx.closePath();
  ctx.fill();
  // Tower.
  ctx.fillStyle = '#e8e2d4';
  ctx.fillRect(88, 400, 52, 126);
  ctx.fillStyle = '#b8433a';
  ctx.fillRect(88, 428, 52, 18);
  ctx.fillRect(88, 468, 52, 18);
  ctx.fillRect(88, 508, 52, 18);
  ctx.fillStyle = '#2c2c34';
  ctx.fillRect(80, 382, 68, 20);
  // Lamp + sweeping beam.
  const ang = t * 0.5;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(114, 392, 9, 0, Math.PI * 2);
  ctx.fill();
  const bx = 114 + Math.cos(ang) * 420;
  const by = 392 + Math.sin(ang) * 150;
  const beam = ctx.createLinearGradient(114, 392, bx, by);
  beam.addColorStop(0, 'rgba(255, 233, 168, 0.35)');
  beam.addColorStop(1, 'rgba(255, 233, 168, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(114, 392);
  ctx.lineTo(bx + 26, by + 60);
  ctx.lineTo(bx - 26, by - 60);
  ctx.closePath();
  ctx.fill();
}

function dockDraw(ctx) {
  ctx.fillStyle = '#6d4c2f';
  ctx.fillRect(DOCK.x0, DOCK.y, DOCK.x1 - DOCK.x0, 12);
  ctx.fillStyle = '#7d5a38';
  for (let x = DOCK.x0; x < DOCK.x1; x += 18) ctx.fillRect(x, DOCK.y, 2, 12);
  ctx.fillStyle = '#54371f';
  for (const px of [DOCK.x0 + 8, DOCK.x0 + 70, DOCK.x1 - 16]) {
    ctx.fillRect(px, DOCK.y + 10, 10, 66);
  }
  // HOME flag.
  ctx.strokeStyle = '#d8d2c0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(DOCK.x1 - 12, DOCK.y);
  ctx.lineTo(DOCK.x1 - 12, DOCK.y - 44);
  ctx.stroke();
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.moveTo(DOCK.x1 - 12, DOCK.y - 44);
  ctx.lineTo(DOCK.x1 + 22, DOCK.y - 34);
  ctx.lineTo(DOCK.x1 - 12, DOCK.y - 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5efdd';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('HOME', DOCK.x0 + 8, DOCK.y - 8);
}

function drawParts(ctx, world, t) {
  // Ropes first (under beams), then beams, then points.
  for (const l of world.links) {
    if (l.kind !== 'rope') continue;
    const mx = (l.a.x + l.b.x) / 2;
    const my = (l.a.y + l.b.y) / 2 + 12;
    ctx.strokeStyle = '#c9b183';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.a.x, l.a.y);
    ctx.quadraticCurveTo(mx, my, l.b.x, l.b.y);
    ctx.stroke();
  }
  for (const l of world.links) {
    if (l.kind !== 'beam') continue;
    const dx = l.b.x - l.a.x;
    const dy = l.b.y - l.a.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(l.a.x, l.a.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#a97a45';
    ctx.fillRect(0, -4, len, 8);
    ctx.fillStyle = '#c1905a';
    ctx.fillRect(0, -4, len, 3);
    ctx.fillStyle = '#5d3f1e';
    ctx.fillRect(0, -4, 3, 8);
    ctx.fillRect(len - 3, -4, 3, 8);
    ctx.restore();
  }
  for (const p of world.points) {
    if (p.fixed) {
      if (p.kind === 'anchor') {
        ctx.fillStyle = '#d8cdb2';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6d5a38';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      continue;
    }
    if (p.kind === 'buoy') {
      ctx.fillStyle = '#e8573f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5efdd';
      ctx.fillRect(p.x - p.r, p.y - 3, p.r * 2, 6);
      ctx.strokeStyle = '#7e2a1c';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (p.kind === 'sand') {
      ctx.fillStyle = '#cbb37e';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a744a';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (p.kind === 'wood') {
      ctx.fillStyle = '#b08148';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6d4c2f';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawBoat(ctx, boat, t) {
  const { bow, stern, keel } = boat;
  // Hull: a curved boat shape through the three points.
  ctx.beginPath();
  ctx.moveTo(stern.x, stern.y - 2);
  ctx.quadraticCurveTo(keel.x, keel.y + 12, bow.x, bow.y - 2);
  ctx.lineTo(bow.x - 6, bow.y - 10);
  ctx.lineTo(stern.x + 6, stern.y - 10);
  ctx.closePath();
  ctx.fillStyle = '#7a4a26';
  ctx.fill();
  ctx.strokeStyle = '#4a2c14';
  ctx.lineWidth = 2;
  ctx.stroke();
  // The keeper, rowing.
  const cx = (bow.x + stern.x) / 2;
  const cy = (bow.y + stern.y) / 2;
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a6ea5';
  ctx.fillRect(cx - 6, cy - 11, 12, 12);
  // Lantern on the bow.
  const glow = ctx.createRadialGradient(bow.x, bow.y - 16, 2, bow.x, bow.y - 16, 26);
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.8)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(bow.x - 26, bow.y - 42, 52, 52);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(bow.x, bow.y - 16, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawLanternBoat(ctx, lb, t) {
  const { a, b } = lb;
  ctx.strokeStyle = '#7a4a26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  for (const p of [a, b]) {
    ctx.fillStyle = '#e8573f';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5efdd';
    ctx.fillRect(p.x - p.r, p.y - 3, p.r * 2, 6);
  }
  if (lb.lit) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 12;
    const glow = ctx.createRadialGradient(mx, my, 2, mx, my, 30);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.85)');
    glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 30, my - 30, 60, 60);
    ctx.fillStyle = '#ffd678';
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, render, dt) {
  for (const p of render.parts) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    if (p.kind === 'splash') {
      ctx.fillStyle = '#dfefff';
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    } else if (p.kind === 'chip') {
      ctx.fillStyle = '#a97a45';
      ctx.fillRect(p.x - 2, p.y - 1, 4, 2);
    } else {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function hud(ctx, game) {
  const { keeper, sea } = game;
  ctx.fillStyle = 'rgba(8, 12, 30, 0.55)';
  ctx.fillRect(0, 0, 1280, 44);
  ctx.fillStyle = '#f5efdd';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(`MOONHARBOUR  ·  ${tideName(keeper)}`, 16, 28);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#ffd678';
  ctx.fillText(`Score ${keeper.score}`, 560, 28);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Lanterns ${litLanterns(keeper)}/2`, 700, 28);
  const wind = windAt(sea);
  ctx.fillStyle = '#bcd8ff';
  ctx.fillText(`Wind ${wind >= 0 ? '→' : '←'} ${Math.abs(wind).toFixed(1)}`, 830, 28);
  if (keeper.status === 'playing') {
    ctx.fillStyle = keeper.timeLeft < 15 ? '#ff8a7a' : '#dfe8ff';
    ctx.fillText(`⏱ ${Math.ceil(keeper.timeLeft)}s`, 990, 28);
  }
  // Tide gauge: how high the moon has pulled the water.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(1150, 12, 110, 10);
  ctx.fillStyle = '#7fb2e8';
  ctx.fillRect(1150, 12, 110 * sea.level, 10);
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '12px sans-serif';
  ctx.fillText('TIDE', 1150, 34);
  if (game.paused) {
    ctx.fillStyle = 'rgba(8, 12, 30, 0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#f5efdd';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — space to resume', 640, 360);
    ctx.textAlign = 'left';
  }
}

function overlay(ctx, game) {
  const k = game.keeper;
  if (k.status === 'title') {
    ctx.fillStyle = 'rgba(8, 12, 30, 0.62)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#f7efc8';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOONHARBOUR', 640, 250);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '20px sans-serif';
    ctx.fillText('Drag the moon. Raise the tide. Build the harbour. Bring the keeper home.', 640, 300);
    ctx.font = '17px sans-serif';
    ctx.fillText('Build with beams, ropes, buoys and sandbags · Row with ← → · 7 tides, the last one a storm', 640, 340);
    ctx.fillStyle = '#ffd678';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Click or press Enter to play', 640, 400);
    ctx.textAlign = 'left';
    return;
  }
  if (k.status === 'tideDone' || k.status === 'won') {
    ctx.fillStyle = 'rgba(8, 12, 30, 0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ffd678';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(k.status === 'won' ? 'THE KEEPER IS HOME — ALL 7 TIDES!' : 'TIDE COMPLETE', 640, 320);
    ctx.fillStyle = '#f5efdd';
    ctx.font = '22px sans-serif';
    ctx.fillText(k.message, 640, 365);
    ctx.fillText(`Score ${k.score}`, 640, 400);
    ctx.textAlign = 'left';
    return;
  }
  if (k.status === 'failed') {
    ctx.fillStyle = 'rgba(8, 12, 30, 0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE TIDE TURNED', 640, 320);
    ctx.fillStyle = '#f5efdd';
    ctx.font = '20px sans-serif';
    ctx.fillText(k.message + ' — press R to try again', 640, 360);
    ctx.textAlign = 'left';
  }
}

export function spawnParticles(render, world) {
  for (const e of world.events) {
    if (e.type === 'splash') {
      for (let i = 0; i < 7; i++) {
        render.parts.push({ x: e.x + (Math.random() - 0.5) * 18, y: e.y - 2, vx: (Math.random() - 0.5) * 1.6, vy: -1 - Math.random() * 1.6, life: 1, kind: 'splash' });
      }
    } else if (e.type === 'snap') {
      for (let i = 0; i < 10; i++) {
        render.parts.push({ x: e.x + (Math.random() - 0.5) * 14, y: e.y + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3 - 1, life: 1, kind: 'chip' });
      }
      render.beamFlash = 1;
    }
  }
}

export function updateParticles(render, dt) {
  for (const p of render.parts) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.life -= dt * 1.6;
  }
  render.parts = render.parts.filter((p) => p.life > 0);
  render.beamFlash = Math.max(0, render.beamFlash - dt * 3);
}

export function renderGame(ctx, game, dt) {
  const { sea, world, keeper, render, tools } = game;
  const t = sea.time;
  sky(ctx, render, sea, t);
  seabed(ctx);
  seaDraw(ctx, sea, t);
  lighthouse(ctx, t);
  dockDraw(ctx);
  drawParts(ctx, world, t);
  for (const lb of keeper.lanterns) drawLanternBoat(ctx, lb, t);
  drawBoat(ctx, keeper.boat, t);
  spawnParticles(render, world);
  updateParticles(render, dt);
  drawParticles(ctx, render, dt);
  // Beam/ rope aim preview.
  if (tools.preview) {
    ctx.strokeStyle = tools.preview.kind === 'beam' ? 'rgba(255, 220, 140, 0.9)' : 'rgba(220, 200, 140, 0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(tools.preview.x0, tools.preview.y0);
    ctx.lineTo(tools.preview.x1, tools.preview.y1);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Storm vignette.
  if (sea.storm > 0.4) {
    ctx.fillStyle = `rgba(10, 10, 30, ${(sea.storm - 0.4) * 0.35})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
  hud(ctx, game);
  overlay(ctx, game);
  // A snap flashes the frame edge for one beat.
  if (render.beamFlash > 0) {
    ctx.strokeStyle = `rgba(255, 220, 140, ${render.beamFlash * 0.7})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 1274, 714);
  }
}
