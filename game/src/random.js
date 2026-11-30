// random.js — seeded RNG (mulberry32) and 1D value noise for terrain decoration.
// Every visual that must look the same on every load (rock speckles, lava bubbles,
// smoke puffs, cliff cracks) draws from a seeded stream, so staged screenshots are
// deterministic. Gameplay chaos (quake jitter) uses Math.random on purpose.
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small deterministic 1D value-noise: smooth pseudo-random in [0,1) for any x.
function makeNoise1D(seed) {
  const rand = mulberry32(seed);
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i++) table[i] = rand();
  function hash(i) {
    // integer hash so noise(x) is stable without a lookup table edge case
    let h = (i * 374761393 + seed * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  return function noise1(x) {
    const xi = Math.floor(x);
    const xf = x - xi;
    const a = hash(xi), b = hash(xi + 1);
    return a + (b - a) * smooth(xf);
  };
}

// Pick a deterministic element from an array with a seeded stream.
function pickSeeded(rand, arr) {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}
