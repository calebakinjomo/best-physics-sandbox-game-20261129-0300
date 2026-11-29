// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, build, test, result and paused.
//
// ?seed=N fixes the random stream. ?shot=cover|build|flight|result (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.

import { BEST_KEY, STEP, TESTS } from './config.js';
import { createRandom } from './random.js';
import { createPhysics, EVENT_DELIVERED } from './physics.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_REBUILD, createInput } from './input.js';
import { createRenderer, SCREEN_BUILD, SCREEN_PAUSED, SCREEN_RESULT, SCREEN_TEST, SCREEN_TITLE } from './render.js';
import { createBuilder, buildDemoBridge, buildDemoRover, TOOL_BEAM_WOOD, TOOL_BEAM_STEEL, TOOL_ERASE } from './parts.js';
import { createTests, TEST_DROP, TEST_STORM, TEST_LAUNCH } from './goals.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const physics = createPhysics(random);
const builder = createBuilder(physics);
const tests = createTests(physics, builder);
const renderer = createRenderer(canvas);

// A headless run can read the failure from the page title.
window.addEventListener('error', (event) => {
  document.title = `SKYFORGE ERR: ${event.message}`;
});

const game = { physics, builder, tests, best: 0 };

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

game.best = readBest();

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(physics.state, scene.screen, scene.ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, {
    mode: () => screen,
    tool: () => tool,
    onTool: (id) => {
      tool = id;
      hint = toolHint(id);
    },
    onTest: (id) => {
      if (screen === SCREEN_BUILD) startTest(id);
    },
    onDemo: () => {
      if (screen === SCREEN_BUILD) {
        builder.clear();
        buildDemoBridge(builder);
        announce('Demo bridge built. Pick a test to run it.');
      }
    },
    onRover: () => {
      if (screen === SCREEN_BUILD) {
        builder.clear();
        buildDemoRover(builder);
        announce('Demo rover built on the ramp. Press 3 to launch it.');
      }
    },
    onClear: () => {
      if (screen === SCREEN_BUILD) {
        builder.clear();
        announce('Build cleared.');
      }
    },
    onPlace: (id, x0, y0, x1, y1) => {
      if (screen !== SCREEN_BUILD) return;
      if (id === TOOL_BEAM_WOOD || id === TOOL_BEAM_STEEL) {
        if (x1 === undefined) return;
        const mat = id === TOOL_BEAM_STEEL ? 'steel' : 'wood';
        builder.placeBeam(x0, y0, x1, y1, mat);
      } else if (id === TOOL_ERASE) {
        builder.eraseAt(x0, y0);
      } else {
        builder.attachAt(x0, y0, id);
      }
    },
  }, renderer.viewTransform);

  let screen = SCREEN_TITLE;
  let tool = TOOL_BEAM_WOOD;
  let hint = 'Pick a part, drag beams between grid points — or press D for a demo bridge';
  let result = null;
  let started = false;
  let accumulator = 0;
  let last = performance.now();

  function toolHint(id) {
    const hints = {
      'beam-wood': 'Wood Beam: drag between two grid points — light, but snaps under strain',
      'beam-steel': 'Steel Beam: drag between two grid points — heavy and strong',
      wheel: 'Wheel: click a joint — rolls on the ground',
      thruster: 'Thruster: click a joint — fires while you hold Space in a test',
      balloon: 'Balloon: click a joint — lifts against gravity',
      cargo: 'Cargo Pod: click a joint — deliver it to the flag to score',
      erase: 'Eraser: click a beam or a joint to remove it',
    };
    return hints[id] ?? '';
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function enterBuild() {
    if (!started) {
      started = true;
      buildDemoBridge(builder);
    }
    screen = SCREEN_BUILD;
    announce('Build mode. Place parts, then run a test.');
  }

  function startTest(id) {
    if (builder.partCount().beams === 0 && builder.partCount().wheels === 0) {
      announce('Build something first — press D for a demo bridge.');
      hint = 'Nothing to test yet — press D for a demo bridge, or drag some beams';
      return;
    }
    tests.start(id);
    screen = SCREEN_TEST;
    announce(`${TESTS[id].name}. ${TESTS[id].hint}.`);
  }

  function endTest(ended) {
    result = ended;
    screen = SCREEN_RESULT;
    if (tests.state.total > game.best) {
      game.best = tests.state.total;
      saveBest(game.best);
    }
    announce(`${ended.passed ? 'Test passed' : 'Test failed'}. Score ${ended.score}. Total ${tests.state.total}.`);
  }

  function rebuild() {
    tests.abort();
    result = null;
    screen = SCREEN_BUILD;
    announce('Back to building. Change the build and test again.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) enterBuild();
      else if (screen === SCREEN_RESULT) rebuild();
    }
    if (actions & ACTION_REBUILD) {
      if (screen === SCREEN_RESULT || screen === SCREEN_TEST) rebuild();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_TEST) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_TEST;
        announce('Testing.');
      }
    }
  }

  function stepWorld() {
    // Space fires every thruster while a test runs.
    const firing = input.thrustersHeld() && screen === SCREEN_TEST;
    for (const node of physics.state.nodes) {
      if (node.thruster) node.thruster.on = firing || (tests.state.active === TEST_LAUNCH && screen === SCREEN_TEST);
    }
    const events = physics.step({ wind: tests.windNow(physics.state.stepCount) });
    if (screen === SCREEN_TEST) {
      const ended = tests.update(events);
      if (ended) endTest(ended);
    }
    if (events & EVENT_DELIVERED && screen === SCREEN_TEST) {
      hint = 'Cargo delivered! Bring it home in the other tests too.';
    }
  }

  function uiState() {
    return {
      tool,
      drag: screen === SCREEN_BUILD ? input.getDrag() : null,
      mode: screen,
      activeTest: tests.state.active,
      activeTestName: tests.state.active ? TESTS[tests.state.active].name.toUpperCase() : '',
      elapsed: tests.state.elapsed,
      total: tests.state.total,
      best: game.best,
      hint,
      result,
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title sways over a gentle demo world.
      if (physics.state.nodes.length === 0) buildDemoBridge(builder);
      while (accumulator >= STEP) {
        physics.step({ wind: tests.windNow(physics.state.stepCount) });
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_TEST) {
      while (accumulator >= STEP && screen === SCREEN_TEST) {
        stepWorld();
        accumulator -= STEP;
      }
    }
    if (screen !== SCREEN_TEST) accumulator = 0;
    renderer.draw(physics.state, screen, uiState());
  }

  // Leaving the tab pauses a running test rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_TEST) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Skyforge. Press Space or click to start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
