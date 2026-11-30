// stage.js — screenshot staging (?shot=start|build|drive|collapse&seed=1).
// Staging uses the SAME build functions the player uses (placePart / placeAnchor /
// addNode) and the SAME physics loop, so every screenshot is a real render of the
// game's own code — never a separate renderer. When the staged scene has settled,
// window.__shotReady becomes true and the simulation freezes.
'use strict';

// Build a demo bridge across the current level's ravine.
// style 'full': deck + truss triangles, drivable. 'half': left half only, with a
// dangling rope — the build shot. 'weak': long unsupported beams that WILL snap
// under a heavy truck — the collapse shot.
function buildDemoBridge(state, style) {
  const t = state.terrain;
  const bridge = state.bridge;
  const deckY = t.cliffY;
  const trussY = t.cliffY + 48;

  function nodeAt(x, y) {
    const found = findNode(bridge, x, y, 20);
    if (found) return found;
    return addNode(bridge, x, y, false);
  }
  function part(type, ax, ay, bx, by) {
    const a = nodeAt(ax, ay), b = nodeAt(bx, by);
    return placePart(bridge, type, a, b, null); // null budget: staging ignores cost
  }

  if (style === 'weak') {
    // Three long beams, no truss, no supports: a bridge that begs to break.
    const n = 3;
    const step = (t.x1 - t.x0) / n;
    for (let i = 0; i < n; i++) {
      part('beam', t.x0 + step * i, deckY, t.x0 + step * (i + 1), deckY);
    }
    return;
  }

  if (style === 'deck') {
    // A bare deck: planks only, no truss, no diagonals. It sags 30-40px under
    // the truck and — on the narrow first level — snaps and drops the truck.
    // This is the collapse shot's bridge: the degenerate strategy, failing.
    const spanD = t.x1 - t.x0;
    const segsD = Math.max(4, Math.round(spanD / 62));
    for (let i = 0; i < segsD; i++) {
      part('plank', t.x0 + (spanD * i) / segsD, deckY, t.x0 + (spanD * (i + 1)) / segsD, deckY);
    }
    return;
  }

  // Deck nodes across the gap. 72px segments keep the demo truss inside the
  // level budgets (L3's 520px gap needs 7 segments = 29 parts of a 32 budget).
  const deckXs = [];
  const span = t.x1 - t.x0;
  const segs = Math.max(4, Math.round(span / 72));
  for (let i = 0; i <= segs; i++) deckXs.push(Math.round(t.x0 + (span * i) / segs));
  // Truss nodes one row below, offset by half a segment.
  const trussXs = [];
  for (let i = 0; i < segs; i++) trussXs.push(Math.round(t.x0 + (span * (i + 0.5)) / segs));

  const upto = style === 'half' ? Math.ceil(segs / 2) : segs;
  for (let i = 0; i < upto; i++) {
    part('plank', deckXs[i], deckY, deckXs[i + 1], deckY);
  }
  if (style === 'half') {
    // A rope dangling from the unfinished end, and one diagonal started.
    part('rope', deckXs[upto], deckY, deckXs[upto] + 26, deckY + 52);
    part('beam', deckXs[upto - 1], deckY, trussXs[upto - 1], trussY);
    return;
  }
  for (let i = 0; i < segs; i++) {
    part('beam', deckXs[i], deckY, trussXs[i], trussY);
    part('beam', trussXs[i], trussY, deckXs[i + 1], deckY);
    if (i > 0) part('beam', trussXs[i - 1], trussY, trussXs[i], trussY);
  }
  // Rope handrails from the cliff anchors down to the deck ends.
  part('rope', t.x0 - 30, deckY, deckXs[0], deckY);
  part('rope', t.x1 + 30, deckY, deckXs[segs], deckY);
}

// Run the physics synchronously until `done(state)` is true or steps run out.
function runUntil(state, done, maxSteps) {
  for (let i = 0; i < maxSteps; i++) {
    tick();
    if (done(state)) return true;
  }
  return false;
}

function stageShot(state, name) {
  state.lockUI = true;
  state.frozen = false;
  const q = new URLSearchParams(location.search);
  const seed = parseInt(q.get('seed') || '1', 10);
  void seed; // terrain seeds are fixed per level; the param keeps the URL stable

  if (name === 'start') {
    state.toTitle();
    // Title over a living scene: toolbar + HUD stay visible behind the overlay.
    state.lockUI = true;
    document.getElementById('screen-title').style.display = 'flex';
    document.getElementById('toolbar').style.display = 'flex';
    document.getElementById('hud').style.display = 'flex';
    state.frozen = true;
    window.__shotReady = true;
    return;
  }

  if (name === 'build') {
    state.startLevel(0);
    buildDemoBridge(state, 'half');
    // A crate waiting on the left cliff sells the sandbox.
    state.toys.push(spawnToy(state.world, 'crate', state.terrain.x0 - 190, state.terrain.cliffY - 40));
    state.tool = 'beam';
    state.ui.refresh();
    state.frozen = true;
    window.__shotReady = true;
    return;
  }

  if (name === 'drive') {
    state.startLevel(0);
    buildDemoBridge(state, 'full');
    state.startDrive();
    // Hold D via the input state: tick() reads the keys each step, so setting
    // truck.throttle directly would be overwritten by the (empty) keyboard.
    state.input.keys['d'] = true;
    // Drive until the truck is mid-bridge, then freeze the moment.
    runUntil(state, function (st) {
      if (!st.truck) return true;
      const c = truckCenter(st.truck);
      return c.x > (st.terrain.x0 + st.terrain.x1) / 2 - 20
        && c.x < (st.terrain.x0 + st.terrain.x1) / 2 + 60;
    }, 600);
    state.input.keys['d'] = false;
    if (state.truck) state.truck.throttle = 0;
    state.ui.refresh(); // HUD must show the live flex/budget, not the pre-drive values
    state.frozen = true;
    window.__shotReady = true;
    return;
  }

  if (name === 'collapse') {
    state.startLevel(0); // level 1: the bare deck snaps here, every time
    buildDemoBridge(state, 'deck');
    state.startDrive();
    state.input.keys['d'] = true;
    // Run until a plank snaps, then freeze quickly — a few steps later the
    // truck is already mid-fall on the broken deck (any later and it ends up
    // perched on the far cliff, which reads as a win, not a collapse).
    runUntil(state, function (st) {
      return st.world.brokenThisStep.length > 0 || !st.truck || st.mode !== 'drive';
    }, 900);
    runUntil(state, function () { return false; }, 10);
    state.input.keys['d'] = false;
    if (state.truck) state.truck.throttle = 0;
    state.ui.refresh(); // HUD must show the collapse flex, not the pre-drive 0px
    state.frozen = true;
    window.__shotReady = true;
    return;
  }

  window.__shotReady = true;
}

// Boot: if the URL carries ?shot=..., stage it once the game has booted.
(function () {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return;
  // main.js boots synchronously before this runs (script order), so state exists.
  setTimeout(function () { stageShot(window.__game, shot); }, 50);
})();
