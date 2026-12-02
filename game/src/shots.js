// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (aim at the nearest creature and hold fire; the end scene stops firing partway, so the
// lighthouse is overwhelmed, as a hurried player is), so the frame is what a short game
// really looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const WAVE_CAP_SECONDS = 120;
const END_LIMIT_SECONDS = 600;
/** The play scene's pilot never misses a beat; the end scene stops shooting after this long. */
const END_STOP_FIRING_AFTER = 14;

/** How many live creatures are on the field right now. */
function activeCount(state) {
  let n = 0;
  for (const e of state.enemies) if (e.active) n += 1;
  return n;
}

/** The nearest live creature to the lighthouse, or null when the field is clear. */
function nearestEnemy(state) {
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = (e.x - FIELD.cx) ** 2 + (e.y - FIELD.cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** Aim the turret at the nearest creature; fire while any are on the field. */
function autopilot(state) {
  const target = nearestEnemy(state);
  if (!target) return { x: FIELD.cx, y: FIELD.cy - 200, fire: false };
  return { x: target.x, y: target.y, fire: true };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    // Title backdrop: creatures drift in harmlessly behind the panel for a few seconds.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: FIELD.cx, y: FIELD.cy - 200 }, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  // Play and wave scenes stop at a busy moment instead of a fixed time. The play scene
  // lets the first wave crowd the field unfired-at for a few seconds, then opens fire
  // briefly, so the frame holds creatures, bolts and bursts at once. The wave scene
  // plays on until wave 3 is swarming. The end scene plays until the lighthouse falls.
  if (name === 'play') {
    for (let index = 0; index < 6 / STEP; index += 1) {
      const aim = autopilot(world.state);
      world.step(STEP, aim, false, false, false);
    }
    for (let index = 0; index < 2.5 / STEP; index += 1) {
      const aim = autopilot(world.state);
      world.step(STEP, aim, aim.fire, false, false);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave') {
    for (let index = 0; index < WAVE_CAP_SECONDS / STEP; index += 1) {
      const aim = autopilot(world.state);
      if (world.step(STEP, aim, aim.fire, false, false) & EVENT_OVER) break;
      if (world.state.wave >= 3 && activeCount(world.state) >= 10) break;
    }
    return { screen: world.state.hearts === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const limit = END_LIMIT_SECONDS;
  let over = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    const elapsed = index * STEP;
    const aim = autopilot(world.state);
    const fire = elapsed < END_STOP_FIRING_AFTER && aim.fire;
    if (world.step(STEP, aim, fire, false, false) & EVENT_OVER) {
      over = true;
      break;
    }
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
