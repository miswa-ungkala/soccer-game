// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (pass,
// shoot release, start, pause, mute) are queued and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A click on the pitch is a pass
// to that point. The world resolves a pass press to the best teammate; a click pass goes
// exactly where the player clicked.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['Space', 'KeyZ']);
const SHOOT = new Set(['KeyX', 'KeyK']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toLogical) {
  const held = new Set();
  let passPressed = false;
  let shootReleased = false;
  let clickPass = null;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (PASS.has(event.code)) passPressed = true;
    else if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    const wasHeld = held.delete(event.code);
    if (wasHeld && SHOOT.has(event.code)) shootReleased = true;
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    clickPass = point;
    actions |= ACTION_CONFIRM;
  });

  function anyHeld(set) {
    for (const code of set) if (held.has(code)) return true;
    return false;
  }

  return {
    /** The human's action for this frame; one-shot fields are consumed by the call. */
    takeInput() {
      const input = {
        mx: (anyHeld(RIGHT) ? 1 : 0) - (anyHeld(LEFT) ? 1 : 0),
        my: (anyHeld(DOWN) ? 1 : 0) - (anyHeld(UP) ? 1 : 0),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        pass: passPressed,
        shootHold: anyHeld(SHOOT),
        shootRelease: shootReleased,
        clickPass,
      };
      passPressed = false;
      shootReleased = false;
      clickPass = null;
      return input;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
