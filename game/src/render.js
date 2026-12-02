// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The void is a pre-rendered nebula with a twinkling starfield; the lighthouse
// stands at the centre with a sweeping beam; each creature kind has its own shape and glow
// so the field reads at a glance. Canvas text for the HUD and the panels.
import { FIELD, FONT, HEARTS, PALETTE } from './config.js';
import { KIND_BULWARK, KIND_DARTER, KIND_SPLITTER, KIND_WISP } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines. */
const PANEL = { width: 660, top: 150, line: 32, bottom: 76 };
const HEART_SIZE = 22;
const HEART_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function padScore(n) {
  return String(Math.max(0, n)).padStart(6, '0');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  // The nebula is painted once to an offscreen canvas at boot, then blitted each frame.
  const nebula = document.createElement('canvas');
  nebula.width = FIELD.width;
  nebula.height = FIELD.height;
  const nctx = nebula.getContext('2d');
  nctx.fillStyle = PALETTE.backdrop;
  nctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const blobs = [
    [300, 160, 340, PALETTE.nebula1], [1020, 120, 300, PALETTE.nebula2],
    [1100, 600, 320, PALETTE.nebula3], [180, 600, 280, PALETTE.nebula2],
    [640, 360, 420, '#160b33'],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = nctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(5,6,15,0)');
    nctx.fillStyle = g;
    nctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Stars: fixed positions from a tiny LCG so the sky never changes between frames.
  const stars = [];
  let s = 1234567;
  for (let i = 0; i < 150; i += 1) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const x = (s / 0x7fffffff) * FIELD.width;
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const y = (s / 0x7fffffff) * FIELD.height;
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    stars.push({ x, y, r: 0.6 + (s / 0x7fffffff) * 1.6, phase: (s / 0x7fffffff) * Math.PI * 2 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.ratio = ratio;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a screen (client) point to playfield coordinates. */
  function toField(clientX, clientY) {
    return {
      x: (clientX * view.ratio - view.x) / view.scale,
      y: (clientY * view.ratio - view.y) / view.scale,
    };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function heartPath(x, y, size) {
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x, y, x - size * 0.55, y - size * 0.1, x - size * 0.55, y + size * 0.25);
    context.bezierCurveTo(x - size * 0.55, y + size * 0.6, x - size * 0.2, y + size * 0.8, x, y + size);
    context.bezierCurveTo(x + size * 0.2, y + size * 0.8, x + size * 0.55, y + size * 0.6, x + size * 0.55, y + size * 0.25);
    context.bezierCurveTo(x + size * 0.55, y - size * 0.1, x, y, x, y + size * 0.35);
    context.closePath();
  }

  function drawField(state, time) {
    context.drawImage(nebula, 0, 0);
    // Twinkling stars.
    for (const star of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.9 + star.phase));
      context.globalAlpha = a * 0.9;
      context.fillStyle = '#dfe6ff';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    // The sweeping beam: two soft cones rotating slowly around the lighthouse.
    const beamAngle = time * 0.45;
    context.save();
    context.translate(FIELD.cx, FIELD.cy);
    for (const offset of [0, Math.PI]) {
      const a = beamAngle + offset;
      const grad = context.createLinearGradient(0, 0, Math.cos(a) * 420, Math.sin(a) * 420);
      grad.addColorStop(0, 'rgba(255, 233, 168, 0.20)');
      grad.addColorStop(1, 'rgba(255, 233, 168, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, 420, a - 0.16, a + 0.16);
      context.closePath();
      context.fill();
    }
    context.restore();

    // Power-ups: pulsing diamonds with a letter.
    for (const p of state.powerups) {
      if (!p.active) continue;
      const pulse = 1 + Math.sin(time * 6) * 0.12;
      const color = p.kind === 'rapid' ? '#4fe0c3' : p.kind === 'nova' ? '#ffd166' : '#ff5d73';
      context.save();
      context.translate(p.x, p.y);
      context.scale(pulse, pulse);
      context.rotate(Math.PI / 4);
      context.globalAlpha = p.life < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(time * 8)) : 1;
      context.fillStyle = color;
      context.shadowColor = color;
      context.shadowBlur = 14;
      context.fillRect(-11, -11, 22, 22);
      context.restore();
      context.globalAlpha = 1;
      text(p.kind === 'rapid' ? 'R' : p.kind === 'nova' ? 'N' : '+', p.x, p.y + 7, 18, '#0a0a18', 'center', '700');
    }

    // Bolts: bright cores with a fading trail.
    for (const b of state.bolts) {
      if (!b.active) continue;
      const tail = 0.03;
      const grad = context.createLinearGradient(
        b.x - b.vx * tail, b.y - b.vy * tail, b.x, b.y,
      );
      grad.addColorStop(0, 'rgba(255, 233, 168, 0)');
      grad.addColorStop(1, '#ffe9a8');
      context.strokeStyle = grad;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(b.x - b.vx * tail, b.y - b.vy * tail);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.fillStyle = '#fffbe8';
      context.beginPath();
      context.arc(b.x, b.y, TURRET_BOLT_R, 0, Math.PI * 2);
      context.fill();
    }

    // Creatures, each kind its own shape.
    for (const e of state.enemies) {
      if (!e.active) continue;
      const def = ENEMY_DEF[e.kind];
      context.save();
      context.translate(e.x, e.y);
      context.shadowColor = def.glow;
      context.shadowBlur = 16;
      context.fillStyle = def.color;
      context.strokeStyle = def.color;
      if (e.kind === KIND_WISP) {
        context.beginPath();
        context.arc(0, 0, e.radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255,255,255,0.85)';
        context.beginPath();
        context.arc(-e.radius * 0.3, -e.radius * 0.3, e.radius * 0.35, 0, Math.PI * 2);
        context.fill();
      } else if (e.kind === KIND_DARTER) {
        context.rotate(Math.atan2(FIELD.cy - e.y, FIELD.cx - e.x));
        context.beginPath();
        context.moveTo(e.radius * 1.5, 0);
        context.lineTo(-e.radius, -e.radius * 0.8);
        context.lineTo(-e.radius * 0.4, 0);
        context.lineTo(-e.radius, e.radius * 0.8);
        context.closePath();
        context.fill();
      } else if (e.kind === KIND_SPLITTER) {
        context.rotate(e.age * 1.5);
        context.beginPath();
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2;
          const px = Math.cos(a) * e.radius;
          const py = Math.sin(a) * e.radius;
          if (i === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
        context.fillStyle = 'rgba(5,6,15,0.8)';
        context.beginPath();
        context.arc(0, 0, e.radius * 0.35, 0, Math.PI * 2);
        context.fill();
      } else {
        // Bulwark: hexagon with a cracked inner ring showing its remaining hp.
        context.rotate(e.age * 0.4);
        context.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * e.radius;
          const py = Math.sin(a) * e.radius;
          if (i === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
        context.strokeStyle = 'rgba(255,255,255,0.7)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(0, 0, e.radius * (0.3 + 0.12 * e.hp), 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }

    // The lighthouse: stone base, glowing lamp, and the aiming turret on top.
    const flicker = 0.85 + Math.sin(time * 3.1) * 0.08 + Math.sin(time * 7.7) * 0.05;
    const invuln = state.invulnerable > 0 && Math.floor(state.invulnerable * 10) % 2 === 0;
    context.save();
    context.translate(FIELD.cx, FIELD.cy);
    // Halo.
    const halo = context.createRadialGradient(0, 0, 10, 0, 0, 120);
    halo.addColorStop(0, `rgba(255, 209, 102, ${0.35 * flicker})`);
    halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(0, 0, 120, 0, Math.PI * 2);
    context.fill();
    // Tower.
    context.fillStyle = invuln ? '#8b93a3' : '#e8e4f5';
    context.beginPath();
    context.moveTo(-16, 34);
    context.lineTo(-11, -14);
    context.lineTo(11, -14);
    context.lineTo(16, 34);
    context.closePath();
    context.fill();
    context.fillStyle = '#ff5d73';
    context.fillRect(-13, 6, 26, 7);
    context.fillRect(-12, -6, 24, 6);
    // Lamp.
    context.fillStyle = '#ffd166';
    context.shadowColor = '#ffd166';
    context.shadowBlur = 26 * flicker;
    context.beginPath();
    context.arc(0, -22, 12, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    // Turret barrel, aimed where the player points.
    context.rotate(state.turretAngle);
    context.fillStyle = '#2a2350';
    context.fillRect(0, -5, 34, 10);
    context.fillStyle = '#ffe9a8';
    context.fillRect(28, -3, 10, 6);
    context.restore();

    // Particles.
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    // Floating score popups.
    for (const p of state.popups) {
      if (!p.active) continue;
      context.globalAlpha = Math.min(1, p.life);
      text(p.text, p.x, p.y, 20, p.color, 'center', '700');
    }
    context.globalAlpha = 1;

    // Wave-clear banner.
    if (state.waveState === 'clear') {
      context.globalAlpha = Math.min(1, state.clearTimer);
      text(`WAVE ${state.wave} CLEARED  +${state.clearBonus}`, FIELD.cx, 200, 40, '#ffd166', 'center', '800');
      text('next wave incoming…', FIELD.cx, 244, 22, PALETTE.muted, 'center');
      context.globalAlpha = 1;
    }

    // Nova flash.
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 240, 200, ${state.flash * 0.45})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    // Score, big, top centre.
    text(scoreLabel(state.score), FIELD.cx, 16, 34, PALETTE.text, 'center', '800');
    if (state.combo > 1) {
      text(`COMBO x${state.combo}`, FIELD.cx, 56, 22, '#ffd166', 'center', '700');
    } else if (state.rapidTimer > 0) {
      text(`RAPID FIRE ${state.rapidTimer.toFixed(1)}s`, FIELD.cx, 56, 20, '#4fe0c3', 'center', '700');
    }
    // Wave, top left.
    text(waveLabel(state.wave), 24, 18, 28, PALETTE.text, 'left', '700');
    text(`WAVE ${state.wave}  •  ${state.kills} DOWN`, 24, 52, 16, PALETTE.muted, 'left');
    // Lives: hearts in the top-right corner.
    const firstHeart = FIELD.width - 24 - HEARTS * (HEART_SIZE + HEART_GAP) + HEART_GAP;
    text('LIGHT', firstHeart - 14, 20, 24, PALETTE.text, 'right', '700');
    for (let i = 0; i < HEARTS; i += 1) {
      const x = firstHeart + i * (HEART_SIZE + HEART_GAP);
      context.fillStyle = i < state.hearts ? PALETTE.heart : PALETTE.heartEmpty;
      context.shadowColor = i < state.hearts ? PALETTE.heart : 'transparent';
      context.shadowBlur = i < state.hearts ? 10 : 0;
      heartPath(x, 18, HEART_SIZE);
      context.fill();
      context.shadowBlur = 0;
    }
    // Nova stock, bottom left; best, bottom right.
    text(`NOVA ×${state.nova}  —  SPACE`, 24, FIELD.height - 34, 20, state.nova > 0 ? '#ffd166' : PALETTE.muted, 'left', '700');
    text(bestLabel(best), FIELD.width - 24, FIELD.height - 34, 20, PALETTE.muted, 'right');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 18);
    context.fill();
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.cx, y + 82, 52, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.cx, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.cx, y + height - 38, 24, '#ffd166', 'center', '700');
  }

  const TITLE_LINES = [
    'The void is coming for the last light. Hold the line.',
    'Move the mouse to aim — hold click to fire bolts of light.',
    'SPACE fires a nova bomb. Shoot glowing diamonds to grab power-ups.',
    'Wisps drift in, darters zigzag, splitters split, bulwarks soak hits.',
    '',
  ];
  const PAUSED_LINES = ['The void waits for no one. Except now.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? state.shake * 7 : 0;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawField(state, time);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('VOIDLIGHT', TITLE_LINES, 'Click or press Space to start');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = `WAVE REACHED ${state.wave}  •  ${state.kills} CREATURES DOWN`;
      OVER_LINES[2] = bestLabel(best);
      drawPanel('THE LIGHT GOES OUT', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}

// Referenced by drawField; defined here so the shape table sits beside the painter.
const TURRET_BOLT_R = 5;
const ENEMY_DEF = {
  [KIND_WISP]: { color: '#b78cff', glow: '#7b4dff' },
  [KIND_DARTER]: { color: '#ffb347', glow: '#ff8a00' },
  [KIND_SPLITTER]: { color: '#4fe0c3', glow: '#00b894' },
  [KIND_BULWARK]: { color: '#ff5d73', glow: '#d63050' },
};
