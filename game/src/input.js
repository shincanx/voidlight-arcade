// Keyboard and pointer input for VOIDLIGHT. The mouse aims the lighthouse beam and holding
// the button fires; Space (or right-click) spends a nova bomb; P pauses, M mutes. One-shot
// presses are queued as bit flags and taken once by the loop, so a press between two frames
// is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_NOVA = 4;
export const ACTION_MUTE = 8;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let actions = 0;
  // Aim in playfield coordinates; the renderer converts screen pixels to field pixels.
  const aim = { x: 640, y: 200, active: false };
  let firing = false;

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    firing = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    aim.x = event.clientX;
    aim.y = event.clientY;
    aim.active = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    aim.x = event.clientX;
    aim.y = event.clientY;
    aim.active = true;
    if (event.button === 2) {
      if (!event.repeat) actions |= ACTION_NOVA;
    } else {
      firing = true;
      actions |= ACTION_CONFIRM;
    }
    event.preventDefault();
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button !== 2) firing = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    aim,
    isFiring() {
      return firing;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Test/autopilot hook: aim at a field point and hold fire. */
    setAim(x, y, fire) {
      aim.x = x;
      aim.y = y;
      aim.active = true;
      firing = fire;
    },
  };
}
