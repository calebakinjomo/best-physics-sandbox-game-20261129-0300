// The screenshot scenes behind ?shot=cover|build|flight|result. Each one builds through the
// same builder calls the player uses, then plays the real rules forward for a fixed number
// of steps, so the frame is what a short game really looks like — and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { buildDemoBridge, buildDemoRover, TOOL_BEAM_WOOD } from './parts.js';
import { SCREEN_BUILD, SCREEN_RESULT, SCREEN_TEST } from './render.js';
import { TEST_LAUNCH } from './goals.js';

const HINTS = {
  build: 'Drag between two grid points to place a beam — Q wood, W steel, E wheel, R thruster, T balloon, Y cargo',
  test: 'Hold Space to fire the thrusters',
};

/** Step the world `count` times, feeding each step's events to the tests. Returns the result if a test ends. */
function runSteps(game, count) {
  const { physics, tests } = game;
  let result = null;
  for (let i = 0; i < count; i += 1) {
    // Mirror the real game loop: thrusters auto-fire during a launch test.
    for (const node of physics.state.nodes) {
      if (node.thruster) node.thruster.on = tests.state.active === TEST_LAUNCH;
    }
    const events = physics.step({ wind: tests.windNow(physics.state.stepCount) });
    const ended = tests.update(events);
    if (ended) {
      result = ended;
      break;
    }
  }
  return result;
}

function baseUi(game, overrides = {}) {
  return {
    tool: TOOL_BEAM_WOOD,
    drag: null,
    mode: 'build',
    activeTest: null,
    activeTestName: '',
    elapsed: 0,
    total: game.tests.state.total,
    best: game.best,
    hint: HINTS.build,
    result: null,
    ...overrides,
  };
}

/** A bridge that is still going up: deck and legs in place, one beam being dragged into place. */
function stageBuild(game) {
  const { builder } = game;
  builder.clear();
  const b = builder.placeBeam;
  b(120, 520, 120, 640, 'steel');
  b(600, 520, 600, 640, 'steel');
  b(120, 640, 160, 520, 'wood');
  b(600, 640, 560, 520, 'wood');
  for (let x = 120; x < 600; x += 40) b(x, 520, x + 40, 520, 'wood');
  for (let x = 120; x < 440; x += 80) {
    b(x, 520, x + 40, 480, 'wood');
    b(x + 40, 520, x + 80, 480, 'wood');
    b(x, 480, x + 40, 480, 'wood');
  }
  builder.attachAt(320, 480, 'cargo');
  builder.attachAt(200, 520, 'balloon');
  return {
    screen: SCREEN_BUILD,
    ui: baseUi(game, {
      drag: { kind: 'beam', x0: 440, y0: 480, x1: 500, y1: 440 },
      hint: 'Placing the next beam — drag from a joint to the next grid point',
    }),
  };
}

/** The cover: the bridge under the anvil, just after impact — beams snapping, splinters flying. */
function stageCover(game) {
  const { builder, tests } = game;
  builder.clear();
  buildDemoBridge(builder);
  tests.start('drop');
  runSteps(game, Math.round(1.3 / STEP));
  return {
    screen: SCREEN_TEST,
    ui: baseUi(game, {
      mode: 'test',
      activeTest: 'drop',
      activeTestName: 'DROP TEST',
      elapsed: tests.state.elapsed,
      hint: HINTS.test,
    }),
  };
}

/** The rover mid-flight off the ramp, thrusters firing, over the gap toward the flag. */
function stageFlight(game) {
  const { builder, tests } = game;
  builder.clear();
  buildDemoRover(builder);
  tests.start('launch');
  runSteps(game, Math.round(0.67 / STEP));
  return {
    screen: SCREEN_TEST,
    ui: baseUi(game, {
      mode: 'test',
      activeTest: 'launch',
      activeTestName: 'LAUNCH',
      elapsed: tests.state.elapsed,
      hint: HINTS.test,
    }),
  };
}

/** The launch run to its end: cargo at the flag, confetti in the air, the result card up. */
function stageResult(game) {
  const { builder, tests, physics } = game;
  builder.clear();
  buildDemoRover(builder);
  tests.start('launch');
  let result = runSteps(game, 600);
  if (!result && physics.state.delivered) result = tests.finish(true, 'Cargo delivered to the flag!');
  if (!result) result = tests.finish(false, 'The cargo never reached the flag.');
  return {
    screen: SCREEN_RESULT,
    ui: baseUi(game, {
      mode: 'result',
      result,
      total: tests.state.total,
      hint: 'Three tests, one total — beat the par and the cargo is yours',
    }),
  };
}

/**
 * Set the world to the named scene (cover, build, flight or result; any other name is build)
 * and return the screen to draw and the UI state to draw with it.
 */
export function stageShot(name, game) {
  if (name === 'cover') return stageCover(game);
  if (name === 'flight') return stageFlight(game);
  if (name === 'result') return stageResult(game);
  return stageBuild(game);
}
