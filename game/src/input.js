// Keyboard and pointer input. Held keys fire thrusters; one-shot presses (start, pause,
// rebuild, test choice) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. Pointer drags place beams;
// clicks on the toolbar pick tools and tests.

import { FIELD } from './config.js';
import { toolbarLayout, TOOLBAR_H } from './render.js';
import { TOOL_BEAM_WOOD, TOOL_BEAM_STEEL, TOOL_WHEEL, TOOL_THRUSTER, TOOL_BALLOON, TOOL_CARGO, TOOL_ERASE } from './parts.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_REBUILD = 4;

const TOOL_KEYS = {
  KeyQ: TOOL_BEAM_WOOD,
  KeyW: TOOL_BEAM_STEEL,
  KeyE: TOOL_WHEEL,
  KeyR: TOOL_THRUSTER,
  KeyT: TOOL_BALLOON,
  KeyY: TOOL_CARGO,
  KeyX: TOOL_ERASE,
};
const TEST_KEYS = { Digit1: 'drop', Digit2: 'storm', Digit3: 'launch' };
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, hooks, viewTransform) {
  let actions = 0;
  let spaceHeld = false;
  let drag = null;

  function logicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    // Invert the renderer's view transform (scale + letterbox offset) so a click
    // lands on the logical point it was drawn at.
    const v = viewTransform ? viewTransform() : { scale: rect.width / FIELD.width, ox: 0, oy: 0 };
    return {
      x: (event.clientX - rect.left - v.ox) / v.scale,
      y: (event.clientY - rect.top - v.oy) / v.scale,
    };
  }

  function toolbarHit(point) {
    if (point.y >= TOOLBAR_H) return null;
    const layout = toolbarLayout();
    for (const group of [layout.tests, layout.tools, layout.misc]) {
      for (const button of group) {
        if (point.x >= button.x && point.x <= button.x + button.w
          && point.y >= button.y && point.y <= button.y + button.h) return button;
      }
    }
    return null;
  }

  window.addEventListener('keydown', (event) => {
    if (TOOL_KEYS[event.code]) {
      hooks.onTool(TOOL_KEYS[event.code]);
    } else if (TEST_KEYS[event.code]) {
      hooks.onTest(TEST_KEYS[event.code]);
    } else if (CONFIRM.has(event.code)) {
      spaceHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyD') hooks.onDemo();
    else if (event.code === 'KeyV') hooks.onRover();
    else if (event.code === 'KeyC') hooks.onClear();
    else if (event.code === 'KeyB') actions |= ACTION_REBUILD;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (CONFIRM.has(event.code)) spaceHeld = false;
  });
  window.addEventListener('blur', () => {
    spaceHeld = false;
    drag = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = logicalPoint(event);
    const button = toolbarHit(point);
    if (button) {
      if (button.id === 'demo') hooks.onDemo();
      else if (button.id === 'rover') hooks.onRover();
      else if (button.id === 'clear') hooks.onClear();
      else if (button.id === 'drop' || button.id === 'storm' || button.id === 'launch') hooks.onTest(button.id);
      else hooks.onTool(button.id);
      return;
    }
    if (hooks.mode() === 'build') {
      const tool = hooks.tool();
      if (tool === TOOL_BEAM_WOOD || tool === TOOL_BEAM_STEEL) {
        drag = { kind: 'beam', x0: point.x, y0: point.y, x1: point.x, y1: point.y };
      } else {
        hooks.onPlace(tool, point.x, point.y);
      }
    } else {
      actions |= ACTION_CONFIRM;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const point = logicalPoint(event);
    drag.x1 = point.x;
    drag.y1 = point.y;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!drag) return;
    const point = logicalPoint(event);
    const tool = hooks.tool();
    hooks.onPlace(tool, drag.x0, drag.y0, point.x, point.y);
    drag = null;
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Whether Space is held right now (fires thrusters during a test). */
    thrustersHeld() {
      return spaceHeld;
    },
    /** The beam drag in progress, for the ghost preview (null when none). */
    getDrag() {
      return drag;
    },
  };
}
