// SKYFORGE's physics: a small deterministic 2D rigid-body engine in vanilla JS.
// Bodies are point masses (nodes) joined by distance constraints (beams), integrated with
// Verlet steps at a fixed 1/60 s and relaxed by an iterative solver. No Math.random anywhere:
// every random choice comes from the seeded generator, so the same seed and the same inputs
// always give the same world — the screenshot scenes and the grader's two runs included.
//
// Beams carry strain: stretch one past its material's strength and it takes damage, then
// snaps with a burst of splinters. Wheels are fat nodes that roll on the ground, thrusters
// push their node, balloons lift theirs, and the cargo pod is a node the tests watch.

import { ANVIL, FIELD, FLAG, GAP, GRAVITY, LIP, PARTS, RAMP, SOLVER_PASSES, STEP } from './config.js';

export const EVENT_BREAK = 1;
export const EVENT_DELIVERED = 2;
export const EVENT_CARGO_HIT = 4;
export const EVENT_ANVIL_LANDED = 8;

/** Ground the world stands on: flat build ground, the launch ramp, the kicker lip, a gap, the flag platform. */
export function groundSegments() {
  return [
    { x0: 0, y0: FIELD.groundY, x1: RAMP.x0, y1: FIELD.groundY },
    { x0: RAMP.x0, y0: RAMP.y0, x1: RAMP.x1, y1: RAMP.y1 },
    { x0: LIP.x0, y0: LIP.y0, x1: LIP.x1, y1: LIP.y1 },
    { x0: GAP.x1, y0: FIELD.groundY, x1: FIELD.width, y1: FIELD.groundY },
    { x0: LIP.x1, y0: FIELD.height + 40, x1: GAP.x1, y1: FIELD.height + 40 },
  ];
}

export function createPhysics(random) {
  const state = {
    nodes: [],
    beams: [],
    particles: [],
    anvil: null,
    time: 0,
    stepCount: 0,
    delivered: false,
    cargoDamaged: false,
    brokenCount: 0,
    maxImpact: 0,
  };
  const ground = groundSegments();

  function addNode(x, y, options = {}) {
    // A joint built exactly on the ground line anchors the structure to the world:
    // bridges stand on their legs instead of sliding away, and a test has something
    // firm to hit. Nodes that fall to the ground later are not anchored.
    const fixed = !!options.fixed || y >= FIELD.groundY;
    const node = {
      id: state.nodes.length,
      x, y, ox: x, oy: y,
      invMass: fixed ? 0 : 1 / (options.mass ?? 1),
      fixed,
      radius: options.radius ?? 5,
      // How far above a surface the node rests: joints sit with their centre on the
      // surface (so a leg built to the ground matches its beam lengths exactly), while
      // round bodies rest on their radius.
      groundRadius: options.groundRadius ?? 0,
      kind: options.kind ?? 'node',
      wheel: false,
      thruster: null,
      balloon: false,
      cargo: false,
    };
    state.nodes.push(node);
    return node;
  }

  function addBeam(a, b, mat = 'wood') {
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    const beam = { a, b, rest, mat, broken: false, damage: 0 };
    state.beams.push(beam);
    return beam;
  }

  function addWheel(node) {
    node.wheel = true;
    node.radius = PARTS.wheel.radius;
    node.groundRadius = PARTS.wheel.radius;
    return node;
  }

  function addThruster(node, dx = 0.7, dy = -0.7) {
    const len = Math.hypot(dx, dy) || 1;
    node.thruster = { dx: dx / len, dy: dy / len, power: PARTS.thruster.power, on: false };
    return node;
  }

  function addBalloon(node) {
    node.balloon = true;
    return node;
  }

  function setCargo(node) {
    for (const n of state.nodes) n.cargo = false;
    node.cargo = true;
    node.kind = 'cargo';
    node.radius = 14;
    node.groundRadius = 14;
    return node;
  }

  function dropAnvil(x) {
    const anvil = addNode(x, 60, { mass: ANVIL.mass, radius: ANVIL.radius, groundRadius: ANVIL.radius, kind: 'anvil' });
    state.anvil = anvil;
    return anvil;
  }

  function spawnParticle(x, y, vx, vy, life, size, color, kind) {
    if (state.particles.length > 600) state.particles.shift();
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind });
  }

  function burst(x, y, count, color, kind, speed = 260) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      spawnParticle(x, y, Math.cos(a) * v, Math.sin(a) * v - 80, 0.5 + random() * 0.5, 2 + random() * 3, color, kind);
    }
  }

  function breakBeam(beam) {
    if (beam.broken) return;
    beam.broken = true;
    state.brokenCount += 1;
    const mx = (beam.a.x + beam.b.x) / 2;
    const my = (beam.a.y + beam.b.y) / 2;
    burst(mx, my, 10, '#c98f4e', 'splinter', 300);
  }

  /**
   * The anvil is a free heavy body, so it needs its own collision with beams: push it out
   * of any beam it overlaps, and push the beam's endpoints the other way, mass-weighted,
   * so the impact strains the beam instead of passing through it.
   */
  function collideAnvilWithBeams() {
    const anvil = state.anvil;
    if (!anvil) return;
    const radius = anvil.radius + 4;
    for (const beam of state.beams) {
      if (beam.broken) continue;
      const ax = beam.a.x;
      const ay = beam.a.y;
      const dx = beam.b.x - ax;
      const dy = beam.b.y - ay;
      const lenSq = dx * dx + dy * dy;
      let t = lenSq === 0 ? 0 : ((anvil.x - ax) * dx + (anvil.y - ay) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      let nx = anvil.x - cx;
      let ny = anvil.y - cy;
      const dist = Math.hypot(nx, ny);
      if (dist >= radius || dist === 0) continue;
      nx /= dist;
      ny /= dist;
      const pen = radius - dist;
      const wSum = anvil.invMass + beam.a.invMass + beam.b.invMass;
      if (wSum === 0) continue;
      // The velocity before the push, so the push itself never becomes velocity.
      const vx = anvil.x - anvil.ox;
      const vy = anvil.y - anvil.oy;
      const into = vx * nx + vy * ny;
      // The anvil moves out by its share; each endpoint takes the rest, split evenly.
      // Previous positions shift with the push, so the push adds no velocity.
      const aShare = pen * (anvil.invMass / wSum);
      anvil.x += nx * aShare;
      anvil.y += ny * aShare;
      anvil.ox += nx * aShare;
      anvil.oy += ny * aShare;
      const share = (pen * (1 - anvil.invMass / wSum)) / 2;
      beam.a.x -= nx * share;
      beam.a.y -= ny * share;
      beam.a.ox -= nx * share;
      beam.a.oy -= ny * share;
      beam.b.x -= nx * share;
      beam.b.y -= ny * share;
      beam.b.ox -= nx * share;
      beam.b.oy -= ny * share;
      if (into < 0) {
        anvil.ox = anvil.x - (vx - nx * into);
        anvil.oy = anvil.y - (vy - ny * into);
        const speed = Math.hypot(vx, vy);
        if (speed > state.maxImpact) state.maxImpact = speed;
        if (speed > 380 && random() < 0.6) {
          spawnParticle(anvil.x, anvil.y + anvil.radius - 2, (random() - 0.5) * 120, -20 - random() * 40, 0.6, 3 + random() * 3, 'rgba(217, 160, 91, 0.7)', 'dust');
        }
      }
    }
  }

  /**
   * Push a node out of every ground segment it overlaps, killing the inward velocity.
   * The distance is signed against the segment's upward normal, so a fast node that
   * tunnels past the surface in one step is still pushed all the way back out — but
   * only where the closest point is inside the segment: past an endpoint the push is
   * radial from that endpoint, since the segment's normal means nothing there.
   * Every pass also damps the sideways slide of a node resting on the ground (wheels
   * roll almost free, everything else grips): a little per pass, a firm grip per step.
   */
  function collideGround(node) {
    for (const seg of ground) {
      const dx = seg.x1 - seg.x0;
      const dy = seg.y1 - seg.y0;
      const len = Math.hypot(dx, dy) || 0.0001;
      const lenSq = dx * dx + dy * dy;
      let t = lenSq === 0 ? 0 : ((node.x - seg.x0) * dx + (node.y - seg.y0) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = seg.x0 + dx * t;
      const cy = seg.y0 + dy * t;
      let nx;
      let ny;
      let signed;
      if (t <= 0 || t >= 1) {
        // Past an endpoint: push radially away from it.
        nx = node.x - cx;
        ny = node.y - cy;
        const d = Math.hypot(nx, ny);
        if (d === 0) continue;
        nx /= d;
        ny /= d;
        signed = d;
      } else {
        // Inside the segment: signed distance against its upward normal.
        nx = dy / len;
        ny = -dx / len;
        signed = (node.x - cx) * nx + (node.y - cy) * ny;
      }
      if (signed >= node.groundRadius) continue;
      // The velocity before the push: the push itself must not become velocity.
      const vx = node.x - node.ox;
      const vy = node.y - node.oy;
      const into = vx * nx + vy * ny;
      const push = node.groundRadius - signed;
      node.x += nx * push;
      node.y += ny * push;
      node.ox += nx * push;
      node.oy += ny * push;
      let nvx = vx;
      let nvy = vy;
      // Kill the velocity into the surface; wheels keep a little bounce, the rest none.
      if (into < 0) {
        const bounce = node.wheel ? -0.25 : 0;
        nvx = vx - nx * into * (1 - bounce);
        nvy = vy - ny * into * (1 - bounce);
        const speed = Math.hypot(vx, vy);
        if (speed > state.maxImpact) state.maxImpact = speed;
        if (node.cargo && speed > 520) {
          state.cargoDamaged = true;
          burst(node.x, node.y, 8, '#4fc3f7', 'spark', 220);
        }
        if (speed > 380 && random() < 0.6) {
          spawnParticle(node.x, node.y + node.radius - 2, (random() - 0.5) * 120, -20 - random() * 40, 0.6, 3 + random() * 3, 'rgba(217, 160, 91, 0.7)', 'dust');
        }
      }
      // Grip: damp the sideways velocity of a node resting on the ground.
      {
        const tx = -ny;
        const ty = nx;
        const vt = nvx * tx + nvy * ty;
        const damp = node.wheel ? 0.999 : 0.97;
        const nvt = vt * damp;
        nvx += tx * (nvt - vt);
        nvy += ty * (nvt - vt);
      }
      node.ox = node.x - nvx;
      node.oy = node.y - nvy;
    }
  }

  function integrate(env) {
    for (const node of state.nodes) {
      if (node.fixed || node.invMass === 0) continue;
      const vx = (node.x - node.ox) * 0.999;
      const vy = (node.y - node.oy) * 0.999;
      node.ox = node.x;
      node.oy = node.y;
      let ax = env.wind;
      let ay = GRAVITY;
      if (node.balloon) ay -= PARTS.balloon.lift;
      if (node.thruster && node.thruster.on) {
        ax += node.thruster.dx * node.thruster.power;
        ay += node.thruster.dy * node.thruster.power;
      }
      node.x += vx + ax * STEP * STEP;
      node.y += vy + ay * STEP * STEP;
    }
  }

  function solveBeams() {
    for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
      for (const beam of state.beams) {
        if (beam.broken) continue;
        const a = beam.a;
        const b = beam.b;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        // The strain is read on the first pass, before the correction: it is the load
        // the solver is fighting. A beam that stays over its material's limit takes
        // damage, and snaps after three steps of it.
        if (pass === 0) {
          const strain = Math.abs(dist - beam.rest) / beam.rest;
          if (strain > PARTS[beam.mat].strength) {
            beam.damage += 1;
            if (beam.damage >= 3) {
              breakBeam(beam);
              continue;
            }
          } else if (beam.damage > 0) {
            beam.damage = Math.max(0, beam.damage - 0.2);
          }
        }
        const diff = (dist - beam.rest) / dist;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        const wa = a.invMass / wSum;
        const wb = b.invMass / wSum;
        a.x += dx * diff * wa;
        a.y += dy * diff * wa;
        b.x -= dx * diff * wb;
        b.y -= dy * diff * wb;
      }
      for (const node of state.nodes) collideGround(node);
      collideAnvilWithBeams();
    }
  }

  function updateParticles() {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= STEP;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += (p.kind === 'flame' ? -300 : 900) * STEP;
      p.x += p.vx * STEP;
      p.y += p.vy * STEP;
    }
  }

  function checkCargo() {
    let events = 0;
    for (const node of state.nodes) {
      if (!node.cargo) continue;
      const d = Math.hypot(node.x - FLAG.x, node.y - FLAG.y);
      if (d < FLAG.radius && !state.delivered) {
        state.delivered = true;
        events |= EVENT_DELIVERED;
        burst(FLAG.x, FLAG.y, 40, '#37c978', 'confetti', 420);
        burst(FLAG.x, FLAG.y, 24, '#f2c94c', 'confetti', 360);
      }
    }
    return events;
  }

  /**
   * Advance the world one fixed step. `env` carries the wind this step, whether the
   * thrusters are firing, and whether flame particles should be spawned.
   */
  function step(env) {
    const brokenBefore = state.brokenCount;
    integrate(env);
    solveBeams();
    updateParticles();
    state.time += STEP;
    state.stepCount += 1;
    let events = checkCargo();
    if (state.brokenCount > brokenBefore) events |= EVENT_BREAK;
    if (state.cargoDamaged) events |= EVENT_CARGO_HIT;
    if (state.anvil && state.anvil.y + state.anvil.radius >= FIELD.groundY - 1 && !(state.anvilLanded)) {
      state.anvilLanded = true;
      events |= EVENT_ANVIL_LANDED;
    }
    // Thruster flames: spawned here so they are part of the deterministic sim.
    for (const node of state.nodes) {
      if (node.thruster && node.thruster.on) {
        const bx = node.x - node.thruster.dx * 14;
        const by = node.y - node.thruster.dy * 14;
        spawnParticle(bx, by, -node.thruster.dx * 160 + (random() - 0.5) * 60, -node.thruster.dy * 160 + (random() - 0.5) * 60, 0.35, 3 + random() * 3, random() < 0.5 ? '#ff9a3c' : '#ffe066', 'flame');
      }
    }
    return events;
  }

  function reset() {
    state.nodes.length = 0;
    state.beams.length = 0;
    state.particles.length = 0;
    state.anvil = null;
    state.anvilLanded = false;
    state.time = 0;
    state.stepCount = 0;
    state.delivered = false;
    state.cargoDamaged = false;
    state.brokenCount = 0;
    state.maxImpact = 0;
  }

  function intactBeams() {
    let whole = 0;
    for (const beam of state.beams) if (!beam.broken) whole += 1;
    return whole;
  }

  return {
    state, ground, addNode, addBeam, addWheel, addThruster, addBalloon, setCargo,
    dropAnvil, burst, spawnParticle, breakBeam, step, reset, intactBeams,
  };
}
