// sound.js — Zero-dependency Web Audio API procedural sound effects for Bunny Derby

(function (global) {
  'use strict';

  let audioCtx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function isEnabled() {
    return enabled;
  }

  // Crisp mechanical start gate release + cheerful derby starting bell!
  function playStartGate() {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Toy plastic gate "clack"
    const clackOsc = ctx.createOscillator();
    const clackGain = ctx.createGain();
    clackOsc.type = 'triangle';
    clackOsc.frequency.setValueAtTime(220, now);
    clackOsc.frequency.exponentialRampToValueAtTime(85, now + 0.06);
    clackGain.gain.setValueAtTime(0.22, now);
    clackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    clackOsc.connect(clackGain);
    clackGain.connect(ctx.destination);
    clackOsc.start(now);
    clackOsc.stop(now + 0.07);

    // 2. Bright dual-tone racing bell ("DING-DING!")
    [0.03, 0.14].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 1046.5 : 1318.5, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.16, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.35);
    });
  }

  // Soft playful wooden-tick / hop rhythm pulse during race
  function playHopTick(intensity = 0.5) {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 320 + intensity * 240 + (Math.random() * 50 - 25);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.045);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Quick breezy pop when the lead changes!
  function playLeadChange() {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.09);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  // Celebratory finish ribbon pop + upbeat major arpeggio fanfare!
  function playVictoryFanfare() {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, t: 0.0, dur: 0.16, vol: 0.16 },   // C5
      { freq: 659.25, t: 0.09, dur: 0.16, vol: 0.16 },  // E5
      { freq: 783.99, t: 0.18, dur: 0.18, vol: 0.17 },  // G5
      { freq: 1046.5, t: 0.28, dur: 0.55, vol: 0.20 },  // C6
      { freq: 783.99, t: 0.28, dur: 0.50, vol: 0.09 }   // harmony G5
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(n.vol, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.02);
    });
  }

  // Tiny crisp UI click sound for candidate actions
  function playPop(pitch = 600) {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  global.SoundFX = {
    setEnabled,
    isEnabled,
    playStartGate,
    playHopTick,
    playLeadChange,
    playVictoryFanfare,
    playPop
  };
})(window);
