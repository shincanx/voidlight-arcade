// Synthesised sound effects with the Web Audio API — no audio files, no network.
// The context is created on the first user gesture (browsers block audio before that);
// every effect is a short oscillator/noise burst, throttled so a full-auto turret
// never becomes a wall of noise.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let lastShoot = 0;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!context || muted) return;
    const t0 = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (!context || muted) return;
    const t0 = context.currentTime;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low || 1200;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      if (!context || muted) return;
      const now = performance.now();
      if (now - lastShoot < 70) return; // throttle: at most ~14 blips a second
      lastShoot = now;
      tone(880 + Math.random() * 120, 0.07, 'square', 0.12, 440);
    },
    explosion(big) {
      noise(big ? 0.5 : 0.28, big ? 0.5 : 0.3, big ? 900 : 1600);
      tone(big ? 160 : 220, 0.3, 'sine', 0.3, 40);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.35, 55);
      noise(0.2, 0.3, 700);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.25);
      setTimeout(() => tone(990, 0.12, 'sine', 0.25), 70);
    },
    nova() {
      tone(220, 0.6, 'sawtooth', 0.3, 880);
      noise(0.6, 0.4, 2400);
    },
    waveClear() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.28), i * 90));
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.3), i * 160));
    },
  };
}
