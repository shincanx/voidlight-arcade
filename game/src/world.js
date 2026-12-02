// The game's rules and state, with no drawing and no browser in it: the lighthouse at the
// centre, its aiming turret, the pool of void creatures spiralling in, bolts, power-ups,
// particles, score, hearts, waves and the combo. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (sounds, announcements) without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import {
  COMBO_MAX, COMBO_WINDOW, ENEMY, FIELD, HEARTS, NOVA_MAX, NOVA_START, POOL, POWERUP,
  TURRET, maxConcurrent, waveInterval, waveKinds, waveTotal,
} from './config.js';

export const KIND_WISP = 'wisp';
export const KIND_DARTER = 'darter';
export const KIND_SPLITTER = 'splitter';
export const KIND_BULWARK = 'bulwark';

export const EVENT_KILL = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_PICKUP = 16;
export const EVENT_NOVA = 32;
export const EVENT_BOLT = 64;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, kind: KIND_WISP, x: 0, y: 0, hp: 1, radius: 12, speed: 50, score: 50, wobble: 0, age: 0 });
  }
  const bolts = [];
  for (let i = 0; i < POOL.bolts; i += 1) {
    bolts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 3 });
  }
  const popups = [];
  for (let i = 0; i < POOL.popups; i += 1) {
    popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff' });
  }
  const powerups = [];
  for (let i = 0; i < POOL.powerups; i += 1) {
    powerups.push({ active: false, x: 0, y: 0, kind: 'rapid', life: 0 });
  }

  const state = {
    enemies, bolts, particles, popups, powerups,
    score: 0, hearts: HEARTS, wave: 1, combo: 0, comboTimer: 0,
    nova: NOVA_START, rapidTimer: 0, invulnerable: 0, shake: 0, flash: 0,
    turretAngle: -Math.PI / 2, fireTimer: 0,
    waveRemaining: 0, spawnTimer: 0, waveState: 'fighting', clearTimer: 0, clearBonus: 0,
    elapsed: 0, kills: 0, shotsFired: 0,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (!p) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.color = color;
      p.size = 2 + random() * 4;
    }
  }

  function popup(x, y, text, color) {
    const p = free(popups);
    if (!p) return;
    p.active = true;
    p.x = x; p.y = y;
    p.text = text;
    p.life = 1.1;
    p.color = color;
  }

  function spawnEnemy(kind, x, y) {
    const e = free(enemies);
    if (!e) return null;
    const def = ENEMY[kind];
    const speedScale = 1 + (state.wave - 1) * 0.06;
    e.active = true;
    e.kind = kind;
    e.x = x; e.y = y;
    e.hp = def.hp;
    e.radius = def.radius;
    e.speed = def.speed * speedScale;
    e.score = def.score;
    e.wobble = random() * Math.PI * 2;
    e.age = 0;
    return e;
  }

  function spawnAtEdge() {
    const angle = random() * Math.PI * 2;
    const r = 540 + random() * 60;
    return { x: FIELD.cx + Math.cos(angle) * r, y: FIELD.cy + Math.sin(angle) * r };
  }

  function maybeDropPowerup(x, y) {
    if (random() > POWERUP.dropChance) return;
    const p = free(powerups);
    if (!p) return;
    const roll = random();
    // Repair is rare and only offered while a heart is missing; otherwise it pays points.
    p.kind = roll < 0.55 ? 'rapid' : roll < 0.9 ? 'nova' : 'repair';
    p.active = true;
    p.x = x; p.y = y;
    p.life = POWERUP.life;
  }

  function killEnemy(e, award) {
    e.active = false;
    state.kills += 1;
    const def = ENEMY[e.kind];
    burst(e.x, e.y, def.color, e.kind === KIND_BULWARK ? 26 : 12, e.kind === KIND_BULWARK ? 260 : 180);
    burst(e.x, e.y, '#ffffff', 4, 120);
    if (award) {
      state.comboTimer = COMBO_WINDOW;
      state.combo = Math.min(COMBO_MAX, state.combo + 1);
      const mult = state.combo;
      const gained = e.score * mult;
      state.score += gained;
      popup(e.x, e.y - 14, `+${gained}`, mult > 1 ? '#ffd166' : '#f4f1ff');
      maybeDropPowerup(e.x, e.y);
    }
    if (e.kind === KIND_SPLITTER) {
      spawnEnemy(KIND_WISP, e.x - 14, e.y);
      spawnEnemy(KIND_WISP, e.x + 14, e.y);
    }
    return EVENT_KILL;
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveRemaining = waveTotal(wave);
    state.spawnTimer = 0.6;
    state.waveState = 'fighting';
  }

  function reset() {
    for (const e of enemies) e.active = false;
    for (const b of bolts) b.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    for (const p of powerups) p.active = false;
    state.score = 0;
    state.hearts = HEARTS;
    state.wave = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.nova = NOVA_START;
    state.rapidTimer = 0;
    state.invulnerable = 0;
    state.shake = 0;
    state.flash = 0;
    state.turretAngle = -Math.PI / 2;
    state.fireTimer = 0;
    state.elapsed = 0;
    state.kills = 0;
    state.shotsFired = 0;
    state.clearBonus = 0;
    startWave(1);
  }

  function activeEnemies() {
    let n = 0;
    for (const e of enemies) if (e.active) n += 1;
    return n;
  }

  /**
   * One fixed step. `aim` is the field point the turret points at; `firing` holds the
   * trigger; `nova` spends a nova bomb this step. With `harmless` set (the title screen's
   * backdrop) creatures drift but nothing scores and the lighthouse cannot be hurt.
   */
  function step(dt, aim, firing, nova, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 3);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);
    if (state.rapidTimer > 0) state.rapidTimer = Math.max(0, state.rapidTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    // Turret aims at the pointer and fires while held.
    const dx = aim.x - FIELD.cx;
    const dy = aim.y - FIELD.cy;
    if (dx * dx + dy * dy > 4) state.turretAngle = Math.atan2(dy, dx);
    state.fireTimer -= dt;
    if (firing && !harmless && state.fireTimer <= 0) {
      const b = free(bolts);
      if (b) {
        const interval = state.rapidTimer > 0 ? TURRET.fireInterval / 2 : TURRET.fireInterval;
        state.fireTimer = interval;
        state.shotsFired += 1;
        b.active = true;
        b.x = FIELD.cx + Math.cos(state.turretAngle) * (FIELD.coreRadius + 6);
        b.y = FIELD.cy + Math.sin(state.turretAngle) * (FIELD.coreRadius + 6);
        b.vx = Math.cos(state.turretAngle) * TURRET.boltSpeed;
        b.vy = Math.sin(state.turretAngle) * TURRET.boltSpeed;
        b.life = TURRET.boltLife;
        events |= EVENT_BOLT;
      }
    }

    // Nova bomb: wipe the field, half score per creature, big flash.
    if (nova && !harmless && state.nova > 0 && state.waveState === 'fighting') {
      state.nova -= 1;
      state.flash = 1;
      state.shake = 1;
      let wiped = 0;
      for (const e of enemies) {
        if (!e.active) continue;
        wiped += 1;
        state.score += Math.floor(e.score / 2);
        burst(e.x, e.y, ENEMY[e.kind].color, 10, 200);
        e.active = false;
      }
      if (wiped > 0) {
        popup(FIELD.cx, FIELD.cy - 90, `NOVA +${wiped} cleared`, '#ffd166');
        events |= EVENT_NOVA;
      } else {
        state.nova += 1; // no creatures: refund the bomb
        state.flash = 0;
        state.shake = 0;
      }
    }

    // Spawning: trickle the wave's creatures in from the edge.
    if (!harmless && state.waveState === 'fighting') {
      state.spawnTimer -= dt;
      if (state.waveRemaining > 0 && state.spawnTimer <= 0 && activeEnemies() < maxConcurrent(state.wave)) {
        const kinds = waveKinds(state.wave);
        const kind = kinds[Math.floor(random() * kinds.length)];
        const at = spawnAtEdge();
        if (spawnEnemy(kind, at.x, at.y)) {
          state.waveRemaining -= 1;
          state.spawnTimer = waveInterval(state.wave) * (0.7 + random() * 0.6);
        }
      }
      // Wave cleared: bonus, breather, then the next wave.
      if (state.waveRemaining === 0 && activeEnemies() === 0) {
        state.clearBonus = 250 * state.wave;
        state.score += state.clearBonus;
        state.waveState = 'clear';
        state.clearTimer = 2.5;
        events |= EVENT_WAVE;
      }
    } else if (state.waveState === 'clear') {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) startWave(state.wave + 1);
    }

    // Bolts fly, fade with range, and hit creatures or power-ups.
    for (const b of bolts) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      const fromCore = Math.hypot(b.x - FIELD.cx, b.y - FIELD.cy);
      if (b.life <= 0 || fromCore > TURRET.range || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + TURRET.boltRadius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          b.active = false;
          e.hp -= 1;
          burst(b.x, b.y, '#ffe9a8', 3, 90);
          if (e.hp <= 0) events |= killEnemy(e, !harmless);
          break;
        }
      }
      if (!b.active) continue;
      for (const p of powerups) {
        if (!p.active) continue;
        const rr = 20 + TURRET.boltRadius;
        if (dist2(b.x, b.y, p.x, p.y) < rr * rr) {
          b.active = false;
          p.active = false;
          if (p.kind === 'rapid') {
            state.rapidTimer = POWERUP.rapidSeconds;
            popup(p.x, p.y - 10, 'RAPID FIRE!', '#4fe0c3');
          } else if (p.kind === 'nova') {
            if (state.nova < NOVA_MAX) state.nova += 1;
            else state.score += 250;
            popup(p.x, p.y - 10, state.nova <= NOVA_MAX ? 'NOVA +1' : '+250', '#ffd166');
          } else if (state.hearts < HEARTS) {
            state.hearts += 1;
            popup(p.x, p.y - 10, 'LIGHT RESTORED', '#ff5d73');
          } else {
            state.score += 250;
            popup(p.x, p.y - 10, '+250', '#ffd166');
          }
          burst(p.x, p.y, '#ffd166', 10, 140);
          events |= EVENT_PICKUP;
          break;
        }
      }
    }

    // Creatures spiral in toward the lighthouse; reaching it costs a heart.
    for (const e of enemies) {
      if (!e.active) continue;
      e.age += dt;
      const dxc = FIELD.cx - e.x;
      const dyc = FIELD.cy - e.y;
      const d = Math.hypot(dxc, dyc) || 1;
      let mx = (dxc / d) * e.speed;
      let my = (dyc / d) * e.speed;
      if (e.kind === KIND_DARTER) {
        const wob = Math.sin(e.age * 6 + e.wobble) * 90;
        mx += (-dyc / d) * wob;
        my += (dxc / d) * wob;
      } else if (e.kind === KIND_WISP) {
        const drift = 26;
        mx += (-dyc / d) * drift;
        my += (dxc / d) * drift;
      }
      e.x += mx * dt;
      e.y += my * dt;
      const rr = FIELD.coreRadius + e.radius * 0.6;
      if (dist2(e.x, e.y, FIELD.cx, FIELD.cy) < rr * rr) {
        e.active = false;
        burst(e.x, e.y, ENEMY[e.kind].color, 18, 240);
        if (harmless) continue;
        if (state.invulnerable > 0) {
          popup(e.x, e.y - 10, 'DEFLECTED', '#9d94c7');
          continue;
        }
        state.hearts -= 1;
        state.combo = 0;
        state.comboTimer = 0;
        state.invulnerable = 1.2;
        state.shake = 1;
        events |= EVENT_HIT;
        if (state.hearts <= 0) {
          events |= EVENT_OVER;
          burst(FIELD.cx, FIELD.cy, '#ff5d73', 40, 320);
          burst(FIELD.cx, FIELD.cy, '#ffd166', 24, 240);
          break;
        }
      }
    }

    // Power-ups drift gently and fade.
    for (const p of powerups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const dxc = FIELD.cx - p.x;
      const dyc = FIELD.cy - p.y;
      const d = Math.hypot(dxc, dyc) || 1;
      p.x += (dxc / d) * 10 * dt;
      p.y += (dyc / d) * 10 * dt;
    }

    // Particles and popups age out.
    for (const p of particles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.y -= 34 * dt;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step, startWave };
}
