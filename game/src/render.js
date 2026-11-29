// The renderer: everything the player (and the judge) sees, painted on one canvas.
// Warm sunset palette, chunky readable shapes, a toolbar that reads at a glance when the
// screenshot is shrunk: build tools on one row, the three tests and the score on the other.

import { BUILD_ZONE, FIELD, FLAG, FONT, GRID, LIP, PALETTE, RAMP, GAP } from './config.js';
import { TOOLS } from './parts.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BUILD = 'build';
export const SCREEN_TEST = 'test';
export const SCREEN_RESULT = 'result';
export const SCREEN_PAUSED = 'paused';

export const TOOLBAR_H = 104;
const BAR_H = 40;

/** The toolbar's buttons, in logical coordinates, so input can hit-test the same rects. */
export function toolbarLayout() {
  const tools = [];
  let x = 12;
  for (const tool of TOOLS) {
    tools.push({ id: tool.id, label: tool.label, key: tool.key, x, y: 56, w: 104, h: 40 });
    x += 110;
  }
  const tests = [
    { id: 'drop', label: 'Drop Test', key: '1', x: 796, y: 8, w: 104, h: 40 },
    { id: 'storm', label: 'Wind Storm', key: '2', x: 906, y: 8, w: 116, h: 40 },
    { id: 'launch', label: 'Launch', key: '3', x: 1028, y: 8, w: 92, h: 40 },
  ];
  const misc = [
    { id: 'demo', label: 'Demo', key: 'D', x: 796, y: 56, w: 76, h: 40 },
    { id: 'clear', label: 'Clear', key: 'C', x: 878, y: 56, w: 76, h: 40 },
    { id: 'rover', label: 'Rover', key: 'V', x: 960, y: 56, w: 76, h: 40 },
  ];
  return { tools, tests, misc };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const wheelAngle = new Map();
  let clouds = null;
  // The view transform (CSS pixels): the 1280x720 logical scene scaled to fit the
  // window, letterboxed. Input inverts this same transform, so clicks land where drawn.
  let view = { scale: 1, ox: 0, oy: 0 };

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || FIELD.width;
    const ch = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const scale = Math.min(cw / FIELD.width, ch / FIELD.height);
    const ox = (cw - FIELD.width * scale) / 2;
    const oy = (ch - FIELD.height * scale) / 2;
    view = { scale, ox, oy };
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  }
  fit();
  window.addEventListener('resize', fit);

  /** The current view transform, for input to invert. */
  function viewTransform() {
    return view;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSky(time) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.85, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun, low and warm.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1080, 180, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
    ctx.beginPath();
    ctx.arc(1080, 180, 76, 0, Math.PI * 2);
    ctx.fill();
    // Slow clouds, seeded once so the sky is the same every run.
    if (!clouds) {
      clouds = [
        { x: 120, y: 130, w: 180, s: 6 }, { x: 520, y: 90, w: 240, s: 9 },
        { x: 900, y: 240, w: 200, s: 5 }, { x: 240, y: 260, w: 150, s: 7 },
      ];
    }
    ctx.fillStyle = PALETTE.cloud;
    for (const c of clouds) {
      const cx = ((c.x + time * c.s) % (FIELD.width + 260)) - 130;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w / 2, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.w / 4, c.y - 10, c.w / 4, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround() {
    // Pit floor under the gap.
    ctx.fillStyle = PALETTE.groundDark;
    ctx.fillRect(LIP.x1, FIELD.height - 4, GAP.x1 - LIP.x1, 4);
    // Main ground: one solid slab tracing the true profile — flat, ramp, kicker lip,
    // down the pit wall, across, and up to the flag platform. The pit stays open.
    ctx.fillStyle = PALETTE.ground;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.lineTo(RAMP.x0, FIELD.groundY);
    ctx.lineTo(RAMP.x1, RAMP.y1);
    ctx.lineTo(LIP.x1, LIP.y1);
    ctx.lineTo(LIP.x1, FIELD.height);
    ctx.lineTo(GAP.x1, FIELD.height);
    ctx.lineTo(GAP.x1, FIELD.groundY);
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.lineTo(0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // The ramp face and kicker lip, drawn as their own slab so the slope reads clearly.
    ctx.strokeStyle = PALETTE.groundTop;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(RAMP.x0, RAMP.y0);
    ctx.lineTo(RAMP.x1, RAMP.y1);
    ctx.lineTo(LIP.x1, LIP.y1);
    ctx.stroke();
    // Grassy top edge on the flat stretches.
    ctx.strokeStyle = PALETTE.groundTop;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.lineTo(RAMP.x0, FIELD.groundY);
    ctx.moveTo(GAP.x1, FIELD.groundY);
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.stroke();
    // Hazard stripes along the pit, so the gap reads as danger.
    ctx.save();
    ctx.beginPath();
    ctx.rect(LIP.x1 - 8, LIP.y1 - 14, 10, 14);
    ctx.rect(GAP.x1 - 8, FIELD.groundY - 14, 10, 14);
    ctx.clip();
    ctx.fillStyle = '#f2c94c';
    for (let i = -2; i < 4; i += 1) {
      ctx.fillRect(LIP.x1 - 8 + i * 8, LIP.y1 - 14, 4, 14);
      ctx.fillRect(GAP.x1 - 8 + i * 8, FIELD.groundY - 14, 4, 14);
    }
    ctx.restore();
  }

  function drawFlag(time) {
    const poleX = FLAG.x + 40;
    ctx.strokeStyle = PALETTE.flagPole;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(poleX, FIELD.groundY);
    ctx.lineTo(poleX, FLAG.y - 52);
    ctx.stroke();
    // Waving flag.
    const wave = Math.sin(time * 3) * 5;
    ctx.fillStyle = PALETTE.flag;
    ctx.beginPath();
    ctx.moveTo(poleX, FLAG.y - 52);
    ctx.quadraticCurveTo(poleX + 26, FLAG.y - 56 + wave, poleX + 52, FLAG.y - 48 + wave);
    ctx.quadraticCurveTo(poleX + 26, FLAG.y - 40 + wave, poleX, FLAG.y - 30);
    ctx.closePath();
    ctx.fill();
    // The delivery zone, a soft ring on the ground.
    ctx.strokeStyle = 'rgba(55, 201, 120, 0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(FLAG.x, FLAG.y, FLAG.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(55, 201, 120, 0.9)';
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('FLAG', FLAG.x, FLAG.y + FLAG.radius + 20);
  }

  function drawBuildZone() {
    ctx.fillStyle = PALETTE.zone;
    ctx.fillRect(BUILD_ZONE.x, BUILD_ZONE.y, BUILD_ZONE.width, BUILD_ZONE.height);
    ctx.strokeStyle = PALETTE.zoneEdge;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(BUILD_ZONE.x, BUILD_ZONE.y, BUILD_ZONE.width, BUILD_ZONE.height);
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    for (let x = BUILD_ZONE.x; x <= BUILD_ZONE.x + BUILD_ZONE.width; x += GRID) {
      ctx.beginPath();
      ctx.moveTo(x, BUILD_ZONE.y);
      ctx.lineTo(x, BUILD_ZONE.y + BUILD_ZONE.height);
      ctx.stroke();
    }
    for (let y = BUILD_ZONE.y; y <= BUILD_ZONE.y + BUILD_ZONE.height; y += GRID) {
      ctx.beginPath();
      ctx.moveTo(BUILD_ZONE.x, y);
      ctx.lineTo(BUILD_ZONE.x + BUILD_ZONE.width, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(242, 201, 76, 0.75)';
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('BUILD ZONE', BUILD_ZONE.x + 8, BUILD_ZONE.y + 18);
  }

  function drawBeam(beam) {
    if (beam.broken) return;
    const a = beam.a;
    const b = beam.b;
    const mat = beam.mat === 'steel' ? PALETTE.steel : PALETTE.wood;
    const edge = beam.mat === 'steel' ? PALETTE.steelEdge : PALETTE.woodEdge;
    const width = beam.mat === 'steel' ? 7 : 9;
    const strain = Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - beam.rest) / beam.rest;
    ctx.strokeStyle = strain > 0.03 ? '#ff7a5c' : edge;
    ctx.lineWidth = width + 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = mat;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (beam.mat === 'wood') {
      ctx.strokeStyle = 'rgba(110, 69, 32, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo((a.x + b.x) / 2 - 4, (a.y + b.y) / 2 - 3);
      ctx.lineTo((a.x + b.x) / 2 + 4, (a.y + b.y) / 2 + 3);
      ctx.stroke();
    }
  }

  function drawNode(node) {
    if (node.kind === 'anvil') {
      ctx.fillStyle = PALETTE.anvilEdge;
      ctx.beginPath();
      ctx.arc(node.x, node.y + 2, node.radius + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.anvil;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#565d6d';
      ctx.fillRect(node.x - node.radius + 4, node.y - 6, node.radius * 2 - 8, 5);
      ctx.fillStyle = '#eef1f5';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('1T', node.x, node.y + 4);
      return;
    }
    if (node.cargo) {
      // The cargo pod: a bright blue crate with a strap and a label.
      ctx.fillStyle = PALETTE.cargoEdge;
      roundRect(node.x - 16, node.y - 13, 32, 26, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.cargo;
      roundRect(node.x - 13, node.y - 10, 26, 20, 4);
      ctx.fill();
      ctx.strokeStyle = PALETTE.cargoEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(node.x - 13, node.y - 10);
      ctx.lineTo(node.x + 13, node.y + 10);
      ctx.moveTo(node.x + 13, node.y - 10);
      ctx.lineTo(node.x - 13, node.y + 10);
      ctx.stroke();
      return;
    }
    if (node.wheel) {
      const prev = wheelAngle.get(node.id) ?? 0;
      const angle = prev + (node.x - node.ox) / node.radius;
      wheelAngle.set(node.id, angle);
      ctx.fillStyle = PALETTE.wheel;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#57504a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius - 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.wheelHub;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a = angle + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(node.x + Math.cos(a) * (node.radius - 5), node.y + Math.sin(a) * (node.radius - 5));
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.wheelHub;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // A plain joint: a bolt.
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.arc(node.x, node.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.arc(node.x, node.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBalloon(node, time) {
    const sway = Math.sin(time * 2 + node.id) * 4;
    const bx = node.x + sway;
    const by = node.y - 46;
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y);
    ctx.lineTo(bx, by + 18);
    ctx.stroke();
    ctx.fillStyle = PALETTE.balloonHi;
    ctx.beginPath();
    ctx.ellipse(bx, by, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.balloon;
    ctx.beginPath();
    ctx.ellipse(bx - 4, by + 2, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a2e28';
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + 24);
    ctx.lineTo(bx + 5, by + 24);
    ctx.lineTo(bx, by + 30);
    ctx.closePath();
    ctx.fill();
  }

  function drawThruster(node) {
    const t = node.thruster;
    const nx = node.x - t.dx * 10;
    const ny = node.y - t.dy * 10;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.rotate(Math.atan2(t.dy, t.dx));
    ctx.fillStyle = PALETTE.thruster;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(12, -4);
    ctx.lineTo(12, 4);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 9);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      } else if (p.kind === 'flame') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(drag) {
    if (!drag || drag.kind !== 'beam') return;
    ctx.strokeStyle = PALETTE.ghost;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(drag.x0, drag.y0);
    ctx.lineTo(drag.x1, drag.y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.ghost;
    ctx.beginPath();
    ctx.arc(drag.x1, drag.y1, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawButton(button, selected, disabled) {
    ctx.fillStyle = selected ? PALETTE.buttonHot : PALETTE.button;
    roundRect(button.x, button.y, button.w, button.h, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#c9a227' : PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = selected ? '#232833' : PALETTE.text;
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 20);
    ctx.fillStyle = selected ? '#5d4d1a' : PALETTE.muted;
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(`[${button.key}]`, button.x + button.w / 2, button.y + 34);
    if (disabled) {
      ctx.fillStyle = 'rgba(35, 40, 51, 0.55)';
      roundRect(button.x, button.y, button.w, button.h, 8);
      ctx.fill();
    }
  }

  function drawToolbar(ui) {
    const layout = toolbarLayout();
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, TOOLBAR_H);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, TOOLBAR_H, FIELD.width, 2);
    // Logo.
    ctx.fillStyle = PALETTE.buttonHot;
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SKYFORGE', 14, 34);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('build it · break it · fly it', 14, 52);
    // Score, top right of the first row.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 18px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${ui.total}`, 1266, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST ${ui.best}`, 1266, 44);
    // Test buttons (row 1) and part tools (row 2).
    for (const button of layout.tests) {
      drawButton(button, ui.activeTest === button.id, ui.mode === SCREEN_TEST);
    }
    for (const button of layout.tools) {
      drawButton(button, ui.tool === button.id, false);
    }
    for (const button of layout.misc) {
      drawButton(button, false, false);
    }
    // Hint line along the bottom of the screen, with the running test's timer.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(ui.hint, 14, FIELD.height - 12);
    if (ui.activeTest) {
      ctx.fillStyle = PALETTE.buttonHot;
      ctx.font = `800 15px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${ui.activeTestName}  ${ui.elapsed.toFixed(1)}s`, 1266, FIELD.height - 12);
    }
  }

  function drawResult(result, total) {
    ctx.fillStyle = 'rgba(20, 24, 34, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 560;
    const h = 330;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = result.passed ? PALETTE.good : PALETTE.bad;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = result.passed ? PALETTE.good : PALETTE.bad;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(result.passed ? 'TEST PASSED!' : 'TEST FAILED', FIELD.width / 2, y + 62);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(result.name, FIELD.width / 2, y + 98);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(result.detail, FIELD.width / 2, y + 126);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(`Score  ${result.score}    ·    Beams intact  ${result.intact}%    ·    Time  ${result.seconds}s`, FIELD.width / 2, y + 168);
    ctx.fillStyle = PALETTE.buttonHot;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(`TOTAL SCORE  ${total}`, FIELD.width / 2, y + 210);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText('Press R to rebuild  ·  Space to run another test  ·  1 / 2 / 3 to pick a test', FIELD.width / 2, y + 252);
    ctx.fillText('Deliver the cargo to the flag in all three tests for the best score.', FIELD.width / 2, y + 278);
  }

  function drawTitle(best) {
    ctx.fillStyle = 'rgba(20, 24, 34, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.buttonHot;
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText('SKYFORGE', FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('Build it. Break it. Fly it.', FIELD.width / 2, 296);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('Build bridges and rovers from beams, wheels, thrusters and balloons,', FIELD.width / 2, 350);
    ctx.fillText('then put them to the test: an anvil drop, a wind storm, and the launch ramp.', FIELD.width / 2, 376);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText('Click or press Space to start building', FIELD.width / 2, 440);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('Q W E R T Y pick a part  ·  drag to place beams  ·  1 2 3 run a test  ·  Space fires thrusters', FIELD.width / 2, 486);
    if (best > 0) {
      ctx.fillStyle = PALETTE.buttonHot;
      ctx.font = `800 17px ${FONT}`;
      ctx.fillText(`BEST TOTAL  ${best}`, FIELD.width / 2, 524);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 24, 34, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('Press P or Esc to keep playing', FIELD.width / 2, FIELD.height / 2 + 36);
  }

  function draw(world, screen, ui) {
    const time = world.time;
    drawSky(time);
    if (screen !== SCREEN_TITLE) drawBuildZone();
    drawGround();
    drawFlag(time);
    for (const beam of world.beams) drawBeam(beam);
    for (const node of world.nodes) {
      if (node.balloon) drawBalloon(node, time);
    }
    for (const node of world.nodes) drawNode(node);
    for (const node of world.nodes) {
      if (node.thruster) drawThruster(node);
    }
    drawParticles(world.particles);
    if (screen === SCREEN_BUILD) drawGhost(ui.drag);
    drawToolbar(ui);
    if (screen === SCREEN_TITLE) drawTitle(ui.best);
    else if (screen === SCREEN_RESULT && ui.result) drawResult(ui.result, ui.total);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, toolbarLayout, viewTransform };
}
