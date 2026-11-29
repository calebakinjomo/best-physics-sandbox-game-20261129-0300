// The build system: what the player places, and how a build is replayed.
// Every placement is recorded as a plain action ({type, x, y, ...}), so a test can reset
// the world by replaying the same actions — the build is its own save file, and the
// screenshot scenes build their structures through the same calls the player uses.

import { BUILD_ZONE, GRID } from './config.js';

export const TOOL_BEAM_WOOD = 'beam-wood';
export const TOOL_BEAM_STEEL = 'beam-steel';
export const TOOL_WHEEL = 'wheel';
export const TOOL_THRUSTER = 'thruster';
export const TOOL_BALLOON = 'balloon';
export const TOOL_CARGO = 'cargo';
export const TOOL_ERASE = 'erase';

export const TOOLS = [
  { id: TOOL_BEAM_WOOD, label: 'Wood Beam', key: 'Q', hint: 'Drag between two points' },
  { id: TOOL_BEAM_STEEL, label: 'Steel Beam', key: 'W', hint: 'Drag between two points' },
  { id: TOOL_WHEEL, label: 'Wheel', key: 'E', hint: 'Click a joint to add a wheel' },
  { id: TOOL_THRUSTER, label: 'Thruster', key: 'R', hint: 'Click a joint to add a thruster' },
  { id: TOOL_BALLOON, label: 'Balloon', key: 'T', hint: 'Click a joint to add a balloon' },
  { id: TOOL_CARGO, label: 'Cargo Pod', key: 'Y', hint: 'Click a joint to hang the cargo' },
  { id: TOOL_ERASE, label: 'Eraser', key: 'X', hint: 'Click a part to remove it' },
];

export function snap(value) {
  return Math.round(value / GRID) * GRID;
}

export function inBuildZone(x, y) {
  return x >= BUILD_ZONE.x && x <= BUILD_ZONE.x + BUILD_ZONE.width
    && y >= BUILD_ZONE.y && y <= BUILD_ZONE.y + BUILD_ZONE.height;
}

export function createBuilder(physics) {
  const actions = [];

  function nodeAt(x, y) {
    let best = null;
    let bestDist = 16;
    for (const node of physics.state.nodes) {
      if (node.kind === 'anvil') continue;
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nodeAtGrid(x, y) {
    return nodeAt(snap(x), snap(y));
  }

  function ensureNode(x, y) {
    const sx = snap(x);
    const sy = snap(y);
    return nodeAt(sx, sy) ?? physics.addNode(sx, sy);
  }

  function placeBeam(x0, y0, x1, y1, mat) {
    const a = ensureNode(x0, y0);
    const b = ensureNode(x1, y1);
    if (a === b) return null;
    for (const beam of physics.state.beams) {
      if (!beam.broken && ((beam.a === a && beam.b === b) || (beam.a === b && beam.b === a))) return null;
    }
    const beam = physics.addBeam(a, b, mat);
    actions.push({ type: 'beam', x0: snap(x0), y0: snap(y0), x1: snap(x1), y1: snap(y1), mat });
    return beam;
  }

  function attachAt(x, y, type) {
    const node = nodeAtGrid(x, y);
    if (!node) return null;
    if (type === TOOL_WHEEL) physics.addWheel(node);
    else if (type === TOOL_THRUSTER) physics.addThruster(node);
    else if (type === TOOL_BALLOON) physics.addBalloon(node);
    else if (type === TOOL_CARGO) physics.setCargo(node);
    else return null;
    actions.push({ type, x: snap(x), y: snap(y) });
    return node;
  }

  function eraseAt(x, y) {
    // Nearest beam whose midpoint is close, else the nearest node.
    let bestBeam = null;
    let bestBeamDist = 18;
    for (const beam of physics.state.beams) {
      if (beam.broken) continue;
      const mx = (beam.a.x + beam.b.x) / 2;
      const my = (beam.a.y + beam.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestBeamDist) {
        bestBeamDist = d;
        bestBeam = beam;
      }
    }
    if (bestBeam) {
      bestBeam.broken = true;
      physics.state.brokenCount += 1;
      actions.push({ type: 'erase-beam', x: Math.round((bestBeam.a.x + bestBeam.b.x) / 2), y: Math.round((bestBeam.a.y + bestBeam.b.y) / 2) });
      return true;
    }
    const node = nodeAt(x, y);
    if (node && node.kind !== 'anvil') {
      node.wheel = false;
      node.thruster = null;
      node.balloon = false;
      if (node.cargo) {
        node.cargo = false;
        node.kind = 'node';
        node.radius = 5;
      }
      actions.push({ type: 'erase-node', x: Math.round(node.x), y: Math.round(node.y) });
      return true;
    }
    return false;
  }

  /** Replay every recorded action into a fresh world: the build, exactly as placed. */
  function rebuild() {
    const kept = actions.slice();
    actions.length = 0;
    physics.reset();
    for (const action of kept) {
      if (action.type === 'beam') placeBeam(action.x0, action.y0, action.x1, action.y1, action.mat);
      else if (action.type === 'erase-beam' || action.type === 'erase-node') {
        // Erasures are replayed by position against the rebuilt world.
        eraseAt(action.x, action.y);
      } else {
        attachAt(action.x, action.y, action.type);
      }
    }
  }

  function clear() {
    actions.length = 0;
    physics.reset();
  }

  function partCount() {
    return {
      beams: physics.state.beams.filter((b) => !b.broken).length,
      wheels: physics.state.nodes.filter((n) => n.wheel).length,
      thrusters: physics.state.nodes.filter((n) => n.thruster).length,
      balloons: physics.state.nodes.filter((n) => n.balloon).length,
      cargo: physics.state.nodes.some((n) => n.cargo),
    };
  }

  return { actions, placeBeam, attachAt, eraseAt, rebuild, clear, partCount, nodeAt, ensureNode };
}

/**
 * A sturdy demo bridge: a proper Warren truss — continuous deck and top chords, verticals
 * and cross-bracing in every bay, steel legs to the ground — the build the screenshots
 * and the "Demo" button use, so a new player sees a working structure in one click.
 */
export function buildDemoBridge(builder) {
  const b = builder.placeBeam;
  // Legs down to the ground, with diagonal braces.
  b(120, 520, 120, 640, 'steel');
  b(600, 520, 600, 640, 'steel');
  b(120, 640, 160, 520, 'wood');
  b(600, 640, 560, 520, 'wood');
  // Continuous deck and top chords in steel, so the span holds under the anvil.
  for (let x = 120; x < 600; x += 40) b(x, 520, x + 40, 520, 'steel');
  for (let x = 120; x < 600; x += 40) b(x, 480, x + 40, 480, 'steel');
  // Verticals in steel, X-bracing in wood in every 80 px bay.
  for (let x = 120; x <= 600; x += 80) b(x, 520, x, 480, 'steel');
  for (let x = 120; x < 600; x += 80) {
    b(x, 520, x + 80, 480, 'wood');
    b(x + 80, 520, x, 480, 'wood');
  }
  // Towers at both ends.
  b(120, 520, 120, 440, 'steel');
  b(600, 520, 600, 440, 'steel');
  b(120, 440, 160, 480, 'steel');
  b(600, 440, 560, 480, 'steel');
  builder.attachAt(320, 480, TOOL_CARGO);
}

/**
 * A demo rover: a steel chassis, two wheels, a thruster at the back and the cargo on top,
 * parked on the launch ramp, ready to roll down and fly the gap.
 */
export function buildDemoRover(builder) {
  const b = builder.placeBeam;
  b(800, 520, 880, 560, 'steel');
  b(800, 520, 840, 480, 'steel');
  b(880, 560, 840, 480, 'steel');
  b(840, 480, 880, 440, 'steel');
  b(880, 560, 880, 440, 'steel');
  builder.attachAt(800, 520, TOOL_WHEEL);
  builder.attachAt(880, 560, TOOL_WHEEL);
  builder.attachAt(800, 520, TOOL_THRUSTER);
  builder.attachAt(880, 440, TOOL_CARGO);
  builder.attachAt(840, 480, TOOL_BALLOON);
}
