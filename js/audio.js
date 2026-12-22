/* Procedural Web Audio API synthesizer — zero external audio files for instant load */
window.FLAPZO_AUDIO = (() => {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function tone(freq, endFreq, duration, type = "sine", gainVal = 0.14, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playFlap() {
    const pitchJitter = 1 + (Math.random() - 0.5) * 0.09;
    tone(270 * pitchJitter, 540 * pitchJitter, 0.095, "triangle", 0.11);
    tone(190 * pitchJitter, 330 * pitchJitter, 0.07, "sine", 0.06);
  }

  function playScore(combo = 0) {
    const step = Math.min(combo, 8) * 32;
    tone(587 + step, 620 + step, 0.09, "sine", 0.11);
    tone(880 + step, 920 + step, 0.15, "triangle", 0.1, 0.055);
  }

  function playBonusRing() {
    tone(740, 740, 0.09, "triangle", 0.11, 0);
    tone(988, 988, 0.11, "triangle", 0.12, 0.055);
    tone(1319, 1480, 0.22, "sine", 0.13, 0.11);
  }

  function playHit() {
    tone(190, 62, 0.22, "sawtooth", 0.14);
    tone(130, 48, 0.26, "square", 0.07, 0.02);
  }

  function playNewRecord() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      tone(n, n * 1.01, 0.19, "triangle", 0.12, i * 0.075);
    });
  }

  function playUnlock() {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      tone(n, n, 0.22, "sine", 0.12, i * 0.065);
      tone(n * 0.5, n * 0.5, 0.2, "triangle", 0.05, i * 0.065);
    });
  }

  function playClick() {
    tone(660, 420, 0.05, "sine", 0.07);
  }

  return {
    unlock: ensureContext,
    setEnabled,
    playFlap,
    playScore,
    playBonusRing,
    playHit,
    playNewRecord,
    playUnlock,
    playClick
  };
})();
