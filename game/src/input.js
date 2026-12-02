// Keyboard and mouse input: arrows / WASD to drive, Space to brake hard,
// P or Escape to pause, Enter / click to confirm on the menus. Held keys are
// polled every step, so holding a key through a slow frame still steers.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'brake',
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: 'restart',
};

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  let onConfirm = null;
  let onClick = null;

  function keyDown(event) {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(action);
    held.add(action);
    if (action === ACTION_CONFIRM && onConfirm) onConfirm();
  }
  function keyUp(event) {
    const action = KEYMAP[event.code];
    if (action !== undefined) held.delete(action);
  }
  function click(event) {
    if (onClick) onClick(event.clientX, event.clientY);
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('mousedown', click);

  return {
    /** True while the key is held down. */
    isHeld(action) {
      return held.has(action);
    },
    /** True only on the step the key went down (cleared by endStep). */
    wasPressed(action) {
      return pressed.has(action);
    },
    /** Call at the end of every fixed step. */
    endStep() {
      pressed.clear();
    },
    setConfirmHandler(fn) {
      onConfirm = fn;
    },
    setClickHandler(fn) {
      onClick = fn;
    },
  };
}
