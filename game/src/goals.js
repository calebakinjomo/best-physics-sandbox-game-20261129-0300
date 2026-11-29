// The tests and the score: what turns free play into a game.
// Three tests, each with a visible pass/fail and a score:
//   Drop Test — an anvil falls on the build; the cargo must survive and most beams hold.
//   Wind Storm — gale gusts for 8 seconds; the structure must still be standing.
//   Launch — roll the ramp, fly the gap, deliver the cargo pod to the flag.
// A test ends on its own condition or a timeout, and the result panel shows the breakdown.

import { FLAG, SCORE, STORM_SECONDS, LAUNCH_TIMEOUT, TESTS } from './config.js';
import { gustAt } from './random.js';
import { EVENT_DELIVERED } from './physics.js';

export const TEST_DROP = 'drop';
export const TEST_STORM = 'storm';
export const TEST_LAUNCH = 'launch';

const WIND_CALM = 50;
const WIND_STORM = 750;
const WIND_LAUNCH = 90;

export function createTests(physics, builder) {
  const state = {
    active: null,
    elapsed: 0,
    wind: WIND_CALM,
    result: null,
    total: 0,
    results: { drop: null, storm: null, launch: null },
    anvilStillSteps: 0,
  };

  function buildCenterX() {
    const nodes = physics.state.nodes.filter((n) => n.kind !== 'anvil');
    if (nodes.length === 0) return 360;
    let sum = 0;
    for (const n of nodes) sum += n.x;
    return sum / nodes.length;
  }

  function intactFraction() {
    const total = physics.state.beams.length;
    if (total === 0) return 1;
    return physics.intactBeams() / total;
  }

  function finish(passed, detail) {
    const intact = intactFraction();
    const seconds = Math.floor(state.elapsed);
    const score = passed
      ? Math.max(0, SCORE.passBase + Math.round(SCORE.intactBonus * intact) - SCORE.perSecondPenalty * seconds)
      : Math.round(300 * intact);
    const result = {
      test: state.active,
      name: TESTS[state.active].name,
      passed,
      score,
      intact: Math.round(intact * 100),
      seconds,
      detail,
    };
    state.results[state.active] = result;
    state.total = (state.results.drop?.score ?? 0) + (state.results.storm?.score ?? 0) + (state.results.launch?.score ?? 0);
    state.result = result;
    state.active = null;
    state.wind = WIND_CALM;
    for (const node of physics.state.nodes) {
      if (node.thruster) node.thruster.on = false;
    }
    return result;
  }

  function start(id) {
    if (state.active) return null;
    builder.rebuild();
    state.active = id;
    state.elapsed = 0;
    state.result = null;
    if (id === TEST_DROP) {
      physics.dropAnvil(buildCenterX());
      state.wind = WIND_CALM;
    } else if (id === TEST_STORM) {
      state.wind = WIND_STORM;
    } else if (id === TEST_LAUNCH) {
      state.wind = WIND_LAUNCH;
      for (const node of physics.state.nodes) {
        if (node.thruster) node.thruster.on = true;
      }
    }
    return id;
  }

  function abort() {
    if (!state.active) return;
    state.active = null;
    state.result = null;
    state.wind = WIND_CALM;
    for (const node of physics.state.nodes) {
      if (node.thruster) node.thruster.on = false;
    }
    builder.rebuild();
  }

  /** Advance the running test one step; returns a finished result, or null. */
  function update(events) {
    if (!state.active) return null;
    state.elapsed += 1 / 60;
    const id = state.active;
    const intact = intactFraction();
    if (id === TEST_DROP) {
      if (events & EVENT_DELIVERED) return finish(true, 'Cargo delivered mid-test!');
      // The anvil has come to rest on the build or the ground: judge the damage.
      const anvil = physics.state.anvil;
      if (anvil) {
        const speed = Math.hypot(anvil.x - anvil.ox, anvil.y - anvil.oy) * 60;
        state.anvilStillSteps = speed < 60 ? state.anvilStillSteps + 1 : 0;
      }
      if ((physics.state.anvilLanded || state.anvilStillSteps >= 60) && state.elapsed > 2.5) {
        const passed = !physics.state.cargoDamaged && intact >= 0.6;
        return finish(passed, passed
          ? 'The build held — cargo safe, beams mostly intact.'
          : physics.state.cargoDamaged
            ? 'The anvil smashed the cargo pod.'
            : 'Too many beams snapped under the anvil.');
      }
      if (state.elapsed > 10) return finish(false, 'The anvil never settled — test timed out.');
    } else if (id === TEST_STORM) {
      if (state.elapsed >= STORM_SECONDS) {
        const passed = intact >= 0.8 && !physics.state.cargoDamaged;
        return finish(passed, passed
          ? 'Still standing after the storm!'
          : physics.state.cargoDamaged
            ? 'The storm wrecked the cargo pod.'
            : 'The storm tore too much of it apart.');
      }
    } else if (id === TEST_LAUNCH) {
      if (events & EVENT_DELIVERED) {
        return finish(true, 'Cargo delivered to the flag!');
      }
      if (physics.state.cargoDamaged) return finish(false, 'The cargo pod smashed on landing.');
      if (state.elapsed > LAUNCH_TIMEOUT) return finish(false, 'Out of time — the cargo never reached the flag.');
      // Stuck in the pit: nothing moving, cargo below the flag platform.
      if (state.elapsed > 4) {
        let moving = false;
        for (const node of physics.state.nodes) {
          if (node.kind === 'anvil') continue;
          if (Math.hypot(node.x - node.ox, node.y - node.oy) > 1.2) {
            moving = true;
            break;
          }
        }
        if (!moving) return finish(false, 'The vehicle stalled in the gap — add wheels or thrusters.');
      }
    }
    return null;
  }

  /** The wind this step: the test's base wind plus the deterministic gust curve. */
  function windNow(stepCount) {
    return gustAt(stepCount, state.wind);
  }

  function flagReached() {
    return physics.state.delivered;
  }

  return { state, start, abort, update, finish, windNow, intactFraction, flagReached, TESTS };
}
