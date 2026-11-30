// terrain.js — the Merapi ravine: cliff geometry, lava, volcano backdrop and the
// three level definitions. Geometry is pure data derived from each level's gap, so
// every level (and free play) is built by the same code path.
'use strict';

// One level = one ravine. gap: ravine width in px. budget: build pieces allowed.
// truckMass: 1 = light, 2 = heavy (heavier wheels press harder on beams).
// quakeAt: fraction of the crossing at which the volcano shakes (0 = never).
// trucks: how many supply trucks must cross, one after another.
const LEVELS = [
  {
    id: 1, name: 'Jurang Kecil', sub: 'Jembatan pertama — ringan, tanpa gempa',
    gap: 300, budget: 40, truckMass: 1, quakeAt: 0, trucks: 1,
    parTime: 75, seed: 11,
  },
  {
    id: 2, name: 'Jurang Lava', sub: 'Lebih lebar, truk berat, gempa di tengah jalan',
    gap: 420, budget: 32, truckMass: 2, quakeAt: 0.5, trucks: 1,
    parTime: 90, seed: 22,
  },
  {
    id: 3, name: 'Jalur Panas', sub: 'Paling lebar, dua truk, anggaran ketat',
    gap: 520, budget: 32, truckMass: 2, quakeAt: 0.35, trucks: 2,
    parTime: 120, seed: 33,
  },
];

const WORLD = {
  width: 1280,
  height: 720,
  cliffY: 440,     // height of both cliff tops
  lavaY: 652,      // surface of the lava lake
  floorY: 700,     // bottom of the ravine (under the lava, never reached alive)
};

// Build the collision geometry + scenery data for a level. Returns an object the
// rest of the game reads: edges, anchor points, lava span, volcano position.
function buildTerrain(level) {
  const cx = WORLD.width / 2;
  const x0 = Math.round(cx - level.gap / 2); // left cliff edge
  const x1 = Math.round(cx + level.gap / 2); // right cliff edge
  const y = WORLD.cliffY;
  const lavaY = WORLD.lavaY;
  const rand = mulberry32(level.seed);

  // Static collision segments: cliff tops, ravine walls, lava bed.
  const segs = [
    { x1: -50, y1: y, x2: x0, y2: y },                 // left cliff top
    { x1: x0, y1: y, x2: x0 + 55, y2: lavaY + 6 },     // left wall
    { x1: x0 + 55, y1: lavaY + 6, x2: x1 - 55, y2: lavaY + 6 }, // lava bed
    { x1: x1 - 55, y1: lavaY + 6, x2: x1, y2: y },     // right wall
    { x1: x1, y1: y, x2: WORLD.width + 50, y2: y },   // right cliff top
  ];

  // Fixed anchor bolts on solid rock — the only places a bridge may be pinned.
  const anchors = [];
  const anchorXs = [x0 - 150, x0 - 90, x0 - 30, x0, x1, x1 + 30, x1 + 90, x1 + 150];
  for (const ax of anchorXs) anchors.push({ x: ax, y: y, onRock: true });
  anchors.push({ x: x0 + 14, y: y + 62, onRock: true });
  anchors.push({ x: x1 - 14, y: y + 62, onRock: true });

  // Seeded decoration: rock speckles on both cliffs, lava bubbles, cliff cracks.
  const speckles = [];
  for (let i = 0; i < 90; i++) {
    const left = rand() < 0.5;
    const sx = left ? rand() * (x0 - 20) : x1 + 20 + rand() * (WORLD.width - x1 - 20);
    speckles.push({ x: sx, y: y + 8 + rand() * 150, r: 1 + rand() * 3.5, shade: rand() });
  }
  const bubbles = [];
  for (let i = 0; i < 26; i++) {
    bubbles.push({
      x: x0 + 60 + rand() * (x1 - x0 - 120),
      r: 3 + rand() * 9, phase: rand() * Math.PI * 2, speed: 0.5 + rand() * 1.4,
    });
  }
  // Volcano cone sits behind the ravine, slightly right of centre.
  const volcano = { cx: cx + 130, baseY: y + 8, peakY: 118, halfBase: 300 };

  return {
    level: level, x0: x0, x1: x1, cliffY: y, lavaY: lavaY,
    segs: segs, anchors: anchors, speckles: speckles, bubbles: bubbles,
    volcano: volcano,
    // Checkpoint: the truck must get its centre past this x, on the right cliff.
    checkpointX: x1 + 40,
    // Where the truck spawns (left cliff, a little back from the edge).
    spawnX: x0 - 110,
    spawnY: y - 46,
  };
}

// Free play reuses level 2's wide ravine with no budget and no truck goal.
function freePlayLevel() {
  return {
    id: 0, name: 'Mode Bebas', sub: 'Tanpa anggaran — bangun apa saja, gempa sesukamu',
    gap: 420, budget: Infinity, truckMass: 1, quakeAt: 0, trucks: 0,
    parTime: 0, seed: 44,
  };
}

function buildFreePlayTerrain() {
  return buildTerrain(freePlayLevel());
}

// Is a point over lava (below the lava surface, inside the ravine span)?
function overLava(terrain, x, y) {
  return y > terrain.lavaY - 4 && x > terrain.x0 + 30 && x < terrain.x1 - 30;
}
