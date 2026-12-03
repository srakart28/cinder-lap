// Keyboard driving: arrows or WASD to steer and pedal, Enter/Space to confirm,
// R to race again, P or Escape to pause. Held keys are read as a plain driving
// input every step; presses are queued as one-shot actions for the screens.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
    } else if (event.code === 'Enter' || event.code === 'Space') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    }
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = false;
      event.preventDefault();
    }
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
  });
  // A click is a confirm too (title and finish screens), and wakes the audio.
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The driving input for this step: {throttle, brake, steer} in [0..1] / [-1..1]. */
    drive() {
      return {
        throttle: held.up ? 1 : 0,
        brake: held.down ? 1 : 0,
        steer: (held.right ? 1 : 0) - (held.left ? 1 : 0),
      };
    },
    /** Take the queued one-shot actions (ACTION_* bitmask), clearing the queue. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
