// parts.js — everything the player can build with: bamboo beams, ropes, planks,
// rock anchors, the eraser, and the sandbox spawn toys (crate / ball / barrel).
// The bridge model is explicit: build nodes (joints or fixed anchors) joined by
// parts, each part = one physics constraint with a cost against the level budget.
'use strict';

const PART_DEFS = {
  beam:  { name: 'Bambu',   cost: 1, minLen: 26, maxLen: 190, desc: 'Balok bambu — kaku, patah kalau terlalu tegang' },
  rope:  { name: 'Tali',    cost: 1, minLen: 26, maxLen: 260, desc: 'Tali — hanya menahan tarikan, mengendur kalau ditekan' },
  plank: { name: 'Papan',   cost: 1, minLen: 26, maxLen: 120, desc: 'Papan lantai — pijakan rata untuk roda truk' },
  anchor:{ name: 'Jangkar', cost: 1, minLen: 0,  maxLen: 0,   desc: 'Titik jangkar di batu — klik di tebing untuk menancapkannya' },
  eraser:{ name: 'Hapus',   cost: 0, minLen: 0,  maxLen: 0,   desc: 'Klik bagian jembatan untuk melepasnya' },
  crate: { name: 'Peti',    cost: 0, minLen: 0,  maxLen: 0,   desc: 'Peti kayu — lempar ke jurang, tumpuk, uji jembatan' },
  ball:  { name: 'Bola',    cost: 0, minLen: 0,  maxLen: 0,   desc: 'Bola batu — menggelinding, menghantam apa saja' },
  barrel:{ name: 'Tong',    cost: 0, minLen: 0,  maxLen: 0,   desc: 'Tong berat — uji beban jembatanmu' },
};

const GRID = 12; // build grid step in px (snapping keeps bridges tidy and drivable)

// The bridge: nodes + parts, kept apart from the raw physics arrays so the UI can
// count budget, erase, and rebuild without touching the engine directly.
function createBridge(world) {
  return { world: world, nodes: [], parts: [], used: 0 };
}

// Find a node near (x,y) (within snap px), else null.
function findNode(bridge, x, y, snap) {
  snap = snap == null ? 34 : snap;
  let best = null, bestD = snap;
  for (const n of bridge.nodes) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

// Snap a free point to the build grid. The grid's Y lines up with the cliff
// tops: a deck dragged along the cliff line lands exactly at cliff height, so
// the bridge is level with the road instead of 8px above it (a deck built
// above the road forces the truck to climb a step, which makes it sag and fail).
function snapToGrid(x, y, cliffY) {
  const sx = Math.round(x / GRID) * GRID;
  let sy = Math.round(y / GRID) * GRID;
  if (cliffY != null && Math.abs(y - cliffY) < 18) sy = cliffY;
  return { x: sx, y: sy };
}

// Is (x,y) on solid rock (a cliff top or wall) — the only place an anchor may go?
function onRock(terrain, x, y) {
  const tol = 14;
  if (Math.abs(y - terrain.cliffY) < tol && (x <= terrain.x0 + 4 || x >= terrain.x1 - 4)) return true;
  // Ravine walls, a little below the edge.
  if (Math.abs(x - (terrain.x0 + 14)) < tol && y > terrain.cliffY && y < terrain.cliffY + 90) return true;
  if (Math.abs(x - (terrain.x1 - 14)) < tol && y > terrain.cliffY && y < terrain.cliffY + 90) return true;
  return false;
}

// Add a node (a physics point). fixed = rock anchor (infinite mass).
function addNode(bridge, x, y, fixed) {
  const p = addPoint(bridge.world, x, y, { fixed: !!fixed, r: fixed ? 0 : 5, tag: fixed ? 'anchor' : 'joint' });
  const node = { point: p, x: p.x, y: p.y, fixed: !!fixed };
  bridge.nodes.push(node);
  return node;
}

// Seed the bridge with the level's rock anchors (fixed points, free of charge).
function seedAnchors(bridge, terrain) {
  for (const a of terrain.anchors) addNode(bridge, a.x, a.y, true);
}

// Place a part between two nodes. Returns {ok, reason} — the UI shows the reason.
function placePart(bridge, type, nodeA, nodeB, budgetLeft) {
  const def = PART_DEFS[type];
  if (!def) return { ok: false, reason: 'Bagian tidak dikenal' };
  if (type === 'anchor' || type === 'eraser') return { ok: false, reason: 'Bukan bagian penghubung' };
  if (!nodeA || !nodeB || nodeA === nodeB) return { ok: false, reason: 'Tarik dari satu titik ke titik lain' };
  const len = Math.hypot(nodeB.x - nodeA.x, nodeB.y - nodeA.y);
  if (len < def.minLen) return { ok: false, reason: 'Terlalu pendek' };
  if (len > def.maxLen) return { ok: false, reason: 'Terlalu panjang untuk ' + def.name };
  if (budgetLeft != null && budgetLeft < def.cost) return { ok: false, reason: 'Anggaran habis!' };
  // No duplicate part between the same two nodes.
  for (const part of bridge.parts) {
    if ((part.a === nodeA && part.b === nodeB) || (part.a === nodeB && part.b === nodeA)) {
      return { ok: false, reason: 'Sudah ada bagian di sini' };
    }
  }
  const c = addConstraint(bridge.world, nodeA.point, nodeB.point, { type: type });
  const part = { type: type, a: nodeA, b: nodeB, con: c, cost: def.cost };
  bridge.parts.push(part);
  bridge.used += def.cost;
  return { ok: true, part: part };
}

// Add a rock anchor at (x,y). Costs 1, only on rock, never twice in one spot.
function placeAnchor(bridge, terrain, x, y, budgetLeft) {
  if (!onRock(terrain, x, y)) return { ok: false, reason: 'Jangkar hanya bisa di batu tebing' };
  if (findNode(bridge, x, y, 26)) return { ok: false, reason: 'Sudah ada titik di sini' };
  if (budgetLeft != null && budgetLeft < 1) return { ok: false, reason: 'Anggaran habis!' };
  const node = addNode(bridge, Math.round(x), Math.round(y), true);
  bridge.used += 1;
  return { ok: true, node: node };
}

// Remove a part (and any node left floating with no parts attached, unless fixed).
function erasePartAt(bridge, x, y) {
  let best = null, bestD = 16;
  for (const part of bridge.parts) {
    const d = distToSegment(x, y, part.a.x, part.a.y, part.b.x, part.b.y);
    if (d < bestD) { best = part; bestD = d; }
  }
  if (!best) return null;
  removeConstraint(bridge.world, best.con);
  bridge.parts.splice(bridge.parts.indexOf(best), 1);
  bridge.used -= best.cost;
  pruneOrphanNodes(bridge);
  return best;
}

function pruneOrphanNodes(bridge) {
  for (let i = bridge.nodes.length - 1; i >= 0; i--) {
    const n = bridge.nodes[i];
    if (n.fixed) continue;
    let used = false;
    for (const part of bridge.parts) if (part.a === n || part.b === n) { used = true; break; }
    if (!used) {
      n.point.dead = true;
      bridge.nodes.splice(i, 1);
    }
  }
}

// ---- sandbox toys --------------------------------------------------------
// A crate is a little verlet box (4 corners + cross braces); a ball/barrel is one
// heavy round point. They are physics bodies, not bridge parts: no budget cost.
function spawnToy(world, kind, x, y) {
  if (kind === 'ball' || kind === 'barrel') {
    const heavy = kind === 'barrel';
    const p = addPoint(world, x, y, { r: heavy ? 19 : 16, inv: heavy ? 0.55 : 0.8, tag: kind });
    return { kind: kind, points: [p] };
  }
  // Crate: 30x30 box, corners joined rigidly with both diagonals.
  const s = 15;
  const pts = [
    addPoint(world, x - s, y - s, { r: 5, tag: 'crate' }),
    addPoint(world, x + s, y - s, { r: 5, tag: 'crate' }),
    addPoint(world, x + s, y + s, { r: 5, tag: 'crate' }),
    addPoint(world, x - s, y + s, { r: 5, tag: 'crate' }),
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  const cons = [];
  for (const [i, j] of edges) cons.push(addConstraint(world, pts[i], pts[j], { type: 'rod', stiff: 1 }));
  return { kind: 'crate', points: pts, cons: cons };
}
