// Kampung Kick v2 — keyboard + mouse, read fresh every frame. WASD or
// arrows move, Shift sprints, Space/Z passes, X/K shoots (hold to charge),
// P or Esc pauses, Enter starts / restarts, M mutes. A mouse click on the
// pitch passes toward that point; clicks on the title / full-time screens
// start.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

export function createInput(canvas, hooks) {
  const keys = new Set();
  let click = null; // { x, y } in canvas pixels, consumed once
  let passPressed = false;
  let shootPressed = false;
  let shootHeld = false;
  let shootReleased = false;

  function key(e) {
    // Lowercase everything: 'Enter', 'Shift' and 'ArrowUp' must match the
    // lowercase names the handlers compare against. (A first version only
    // lowercased single characters, which silently broke Enter, Shift and
    // all four arrow keys — the CDP play test caught it.)
    return e.key.toLowerCase();
  }

  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'z') passPressed = true;
    if (k === 'x' || k === 'k') {
      shootPressed = true;
      shootHeld = true;
    }
    if (k === 'enter') hooks.onConfirm();
    if (k === 'p' || k === 'escape') hooks.onPause();
    if (k === 'm') hooks.onMute();
  });
  window.addEventListener('keyup', (e) => {
    const k = key(e);
    keys.delete(k);
    if (k === 'x' || k === 'k') {
      shootHeld = false;
      shootReleased = true;
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
    hooks.onPointer(click);
  });
  window.addEventListener('blur', () => keys.clear());

  const down = (...names) => names.some((n) => keys.has(n));

  return {
    /** The movement + action state for this frame; edge flags clear after reading. */
    read() {
      const moveX = (down('d', 'arrowright') ? 1 : 0) - (down('a', 'arrowleft') ? 1 : 0);
      const moveY = (down('s', 'arrowdown') ? 1 : 0) - (down('w', 'arrowup') ? 1 : 0);
      const out = {
        moveX,
        moveY,
        sprint: down('shift'),
        pass: passPressed,
        shoot: shootHeld,
        shootRelease: shootReleased,
        shootPress: shootPressed,
        click,
      };
      passPressed = false;
      shootPressed = false;
      shootReleased = false;
      click = null;
      return out;
    },
  };
}
