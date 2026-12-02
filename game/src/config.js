// VOIDLIGHT — defend the last lighthouse. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size. The lighthouse stands at the centre and
// the void creatures spiral in from the dark at the edges.
export const FIELD = { width: 1280, height: 720, cx: 640, cy: 360, coreRadius: 34 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TURRET = {
  fireInterval: 0.12, // seconds between bolts (rapid power-up halves this)
  boltSpeed: 760,
  boltRadius: 5,
  boltLife: 1.1,
  range: 560, // bolts fade past this distance from the core
};

export const HEARTS = 3;
export const NOVA_START = 1;
export const NOVA_MAX = 3;

/** Enemy kinds. speed grows a little every wave; hp only for the bulwark. */
export const ENEMY = {
  wisp: { radius: 12, hp: 1, speed: 58, score: 50, color: '#b78cff', glow: '#7b4dff' },
  darter: { radius: 10, hp: 1, speed: 138, score: 100, color: '#ffb347', glow: '#ff8a00' },
  splitter: { radius: 17, hp: 2, speed: 46, score: 150, color: '#4fe0c3', glow: '#00b894' },
  bulwark: { radius: 27, hp: 5, speed: 32, score: 300, color: '#ff5d73', glow: '#d63050' },
};

/** Wave N spawns this many creatures, trickled in over the wave. */
export function waveTotal(wave) {
  return 8 + 4 * wave;
}
export function waveInterval(wave) {
  return Math.max(0.26, 0.85 - 0.05 * wave);
}
export function maxConcurrent(wave) {
  return Math.min(26, 12 + wave);
}
/** Which kinds a wave may spawn (later waves add nastier kinds). */
export function waveKinds(wave) {
  const kinds = ['wisp', 'wisp', 'wisp', 'darter'];
  if (wave >= 2) kinds.push('darter', 'darter');
  if (wave >= 3) kinds.push('splitter', 'splitter');
  if (wave >= 4) kinds.push('bulwark');
  if (wave >= 6) kinds.push('bulwark', 'splitter');
  return kinds;
}

export const COMBO_WINDOW = 2.5; // seconds between kills before the combo resets
export const COMBO_MAX = 5;

export const POWERUP = {
  dropChance: 0.12,
  rapidSeconds: 8,
  life: 9, // seconds a power-up floats before it fades
};

export const POOL = { enemies: 96, bolts: 64, particles: 256, popups: 24, powerups: 8 };

export const PALETTE = {
  backdrop: '#05060f',
  nebula1: '#1b1040',
  nebula2: '#0a2a4a',
  nebula3: '#3a0a2e',
  text: '#f4f1ff',
  muted: '#9d94c7',
  gold: '#ffd166',
  heart: '#ff5d73',
  heartEmpty: '#3a3348',
  beam: '#ffe9a8',
  panel: 'rgba(12, 10, 32, 0.88)',
  panelBorder: '#4a3f8f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidlight.best';
