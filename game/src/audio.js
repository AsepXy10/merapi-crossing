// audio.js — procedural WebAudio only: creaks, snaps, splashes, rumbles, chimes.
// No audio files, no network. Everything is guarded so the game still runs when
// the browser has no AudioContext (headless screenshots) or before any gesture.
'use strict';

function createAudio() {
  return {
    ctx: null,
    muted: false,
    creakAt: 0,
    ensure: function () {
      if (this.ctx) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
      } catch (e) { return false; }
      return true;
    },
    resume: function () {
      if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume();
    },
    // A short filtered-noise burst: the raw material for snap / splash / rumble.
    noise: function (dur, freq, gain, type) {
      if (!this.ensure() || this.muted) return;
      try {
        const ctx = this.ctx;
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = type || 'lowpass';
        filter.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(filter); filter.connect(g); g.connect(ctx.destination);
        src.start();
      } catch (e) { /* audio is cosmetic; never break the game */ }
    },
    tone: function (freq0, freq1, dur, gain, type) {
      if (!this.ensure() || this.muted) return;
      try {
        const ctx = this.ctx;
        const o = ctx.createOscillator();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq0, ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), ctx.currentTime + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + dur);
      } catch (e) { /* cosmetic */ }
    },
    playCreak: function () {
      // Throttle: a bridge under load creaks at most twice a second.
      const now = Date.now();
      if (now - this.creakAt < 500) return;
      this.creakAt = now;
      this.tone(140 + Math.random() * 60, 70, 0.28, 0.05, 'sawtooth');
    },
    playSnap: function () { this.noise(0.12, 1800, 0.25, 'bandpass'); this.tone(300, 60, 0.1, 0.12, 'square'); },
    playSplash: function () { this.noise(0.5, 500, 0.3); this.tone(220, 40, 0.4, 0.12, 'sine'); },
    playClick: function () { this.tone(700, 500, 0.05, 0.06, 'square'); },
    playPlace: function () { this.tone(420, 520, 0.08, 0.08, 'triangle'); },
    playRumble: function () { this.noise(1.2, 120, 0.35); this.tone(55, 30, 1.2, 0.2, 'sine'); },
    playWin: function () {
      const self = this;
      [523, 659, 784, 1046].forEach(function (f, i) {
        setTimeout(function () { self.tone(f, f, 0.22, 0.12, 'triangle'); }, i * 130);
      });
    },
    playLose: function () {
      const self = this;
      [330, 262, 196].forEach(function (f, i) {
        setTimeout(function () { self.tone(f, f * 0.9, 0.3, 0.1, 'sawtooth'); }, i * 160);
      });
    },
  };
}
