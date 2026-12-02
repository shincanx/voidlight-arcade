// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|wave|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?selftest=1 runs a scripted play-through in the page and writes its verdict into
// <pre id="selftest">, so a headless browser can prove the game is playable end to end.
import { BEST_KEY, HEARTS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOLT, EVENT_HIT, EVENT_NOVA, EVENT_OVER, EVENT_PICKUP, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_NOVA, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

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

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.elapsed);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Headless play-through: autopilot plays, then the lighthouse is left defenceless. */
function runSelftest() {
  const report = { score: 0, wave: 0, hearts: HEARTS, kills: 0, over: false, shots: 0, novaUsed: false };
  const aimAt = (e) => ({ x: e.x, y: e.y });
  let steps = 0;
  // Phase 1: play properly for 40 seconds — score must grow, waves must advance.
  for (steps = 0; steps < 40 / STEP; steps += 1) {
    let target = null;
    let bestD = Infinity;
    for (const e of world.state.enemies) {
      if (!e.active) continue;
      const d = (e.x - 640) ** 2 + (e.y - 360) ** 2;
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    const aim = target ? aimAt(target) : { x: 640, y: 160 };
    const events = world.step(STEP, aim, target !== null, false, false);
    if (events & EVENT_OVER) break;
  }
  report.score = world.state.score;
  report.wave = world.state.wave;
  report.kills = world.state.kills;
  report.shots = world.state.shotsFired;
  report.hearts = world.state.hearts;
  // Phase 2: wait for a live wave, spend a nova, then stop firing until the game ends.
  let waited = 0;
  while (waited < 10 / STEP) {
    const anyEnemy = world.state.enemies.some((e) => e.active);
    if (world.state.waveState === 'fighting' && anyEnemy) break;
    world.step(STEP, { x: 640, y: 160 }, false, false, false);
    waited += 1;
  }
  const novaBefore = world.state.nova;
  world.step(STEP, { x: 640, y: 160 }, false, true, false);
  report.novaUsed = world.state.nova < novaBefore;
  let over = false;
  for (let i = 0; i < 600 / STEP && !over; i += 1) {
    if (world.step(STEP, { x: 640, y: 160 }, false, false, false) & EVENT_OVER) over = true;
  }
  report.over = over;
  report.finalScore = world.state.score;
  report.finalHearts = world.state.hearts;
  const pass =
    report.score > 0 && report.kills >= 5 && report.wave >= 1 && report.shots > 20 && report.novaUsed && report.over && report.finalHearts === 0;
  report.pass = pass;
  const pre = document.getElementById('selftest');
  pre.textContent = JSON.stringify(report);
  document.title = pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  renderer.draw(world.state, over ? SCREEN_OVER : SCREEN_PLAY, report.finalScore, world.state.elapsed);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${HEARTS} hearts of light.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_BOLT) audio.shoot();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.hearts === 1 ? 'Hit. 1 heart of light left.' : `Hit. ${world.state.hearts} hearts left.`);
    }
    if (events & EVENT_WAVE) {
      audio.waveClear();
      announce(`Wave ${world.state.wave} cleared. Bonus ${world.state.clearBonus}.`);
    }
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_NOVA) audio.nova();
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  // Actions are taken once per frame and handed down: a nova press is spent by the
  // first sub-step only, never twice in one frame.
  let pendingNova = false;
  function step(actions) {
    if (screen === SCREEN_TITLE) {
      // Attract mode: creatures drift behind the title, harmless.
      world.step(STEP, { x: 640, y: 160 }, false, false, true);
      return;
    }
    const nova = pendingNova;
    pendingNova = false;
    const aim = renderer.toField(input.aim.x, input.aim.y);
    const events = world.step(STEP, aim, input.isFiring(), nova, false);
    handleEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (actions & ACTION_NOVA) pendingNova = true;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      pendingNova = false;
    }
    renderer.draw(world.state, screen, best, world.state.elapsed);
  }

  // Leaving the tab pauses a running game rather than letting creatures close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Voidlight. Move the mouse to aim, hold click to fire. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();
