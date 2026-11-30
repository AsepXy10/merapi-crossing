// main.js — game state, the fixed-timestep loop, modes (title / build / drive /
// win / lose), level flow and the win/lose rules. Nothing here draws or simulates
// directly: it wires the modules above together.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  canvas: canvas,
  mode: 'title',        // title | build | drive | win | lose
  levelIndex: 0,
  terrain: null,
  world: null,
  bridge: null,
  truck: null,
  toys: [],
  particles: [],
  smoke: [],
  tool: 'beam',
  ghost: null,
  flash: '',
  elapsed: 0,           // frames spent driving this attempt
  trucksCrossed: 0,
  trucksLeft: 1,
  starsEarned: 0,
  frame: 0,
  frozen: false,        // staging freezes the simulation for screenshots
  lockUI: false,        // staging owns the DOM overlays
  quakeCooldown: 0,
  audio: createAudio(),
  ui: null,
  input: null,
};

state.budgetLeft = function () {
  if (!this.terrain) return null;
  if (!isFinite(this.terrain.level.budget)) return null;
  return this.terrain.level.budget - this.bridge.used;
};

state.setTool = function (tool) {
  this.tool = tool;
  this.audio.playClick();
  this.ui.refresh();
};

state.toggleMute = function () {
  this.audio.muted = !this.audio.muted;
  this.ui.refresh();
};

state.triggerQuake = function () {
  if (this.quakeCooldown > 0) return;
  if (this.mode !== 'build' && this.mode !== 'drive') return;
  this.world.quake = 100;
  this.world.quakePower = 1.4;
  this.quakeCooldown = 240;
  this.audio.playRumble();
  this.flash = 'GEMPA! Merapi bergetar…';
};

// ---- level flow ----------------------------------------------------------
function loadLevel(level) {
  state.terrain = buildTerrain(level);
  state.world = createPhysicsWorld();
  state.world.segs = state.terrain.segs;
  state.bridge = createBridge(state.world);
  seedAnchors(state.bridge, state.terrain);
  state.truck = null;
  state.toys = [];
  state.particles = [];
  state.smoke = [];
  state.ghost = null;
  state.flash = '';
  state.elapsed = 0;
  state.trucksCrossed = 0;
  state.trucksLeft = level.trucks;
  state.starsEarned = 0;
  state.maxFlex = 0;      // worst bridge flex (px) seen while driving
  state.quakeCooldown = 0;
}

state.startLevel = function (i) {
  state.levelIndex = i;
  loadLevel(LEVELS[i]);
  state.mode = 'build';
  state.ui.refresh();
};

state.startFreePlay = function () {
  state.levelIndex = -1;
  loadLevel(freePlayLevel());
  state.mode = 'build';
  state.ui.refresh();
};

state.toTitle = function () {
  loadLevel(LEVELS[0]);
  buildDemoBridge(state, 'full');
  state.mode = 'title';
  state.ui.refresh();
};

state.retryLevel = function () {
  if (state.levelIndex < 0) state.startFreePlay();
  else state.startLevel(state.levelIndex);
};

state.nextLevel = function () {
  if (state.levelIndex + 1 < LEVELS.length) state.startLevel(state.levelIndex + 1);
  else state.toTitle();
};

state.backToBuild = function () {
  if (state.truck) removeTruck(state.world, state.truck);
  state.truck = null;
  state.mode = 'build';
  state.ui.refresh();
};

state.startDrive = function () {
  if (state.mode !== 'build') return;
  if (state.terrain.level.trucks === 0) {
    state.flash = 'Mode Bebas: tidak ada truk — bangun dan gempa sesukamu!';
    state.ui.refresh();
    return;
  }
  if (state.bridge.parts.length === 0) {
    state.flash = 'Bangun jembatan dulu — tarik bambu dari jangkar ke jangkar!';
    state.ui.refresh();
    return;
  }
  state.mode = 'drive';
  state.elapsed = 0;
  state.trucksCrossed = 0;
  state.maxFlex = 0;
  // Baseline the bridge's settled shape: flex is measured against this.
  for (const n of state.bridge.nodes) {
    n.point.rx = n.point.x;
    n.point.ry = n.point.y;
  }
  state.spawnTruck();
  state.ui.refresh();
};

state.spawnTruck = function () {
  const level = state.terrain.level;
  const heavy = level.truckMass >= 2;
  state.truck = createTruck(state.world, state.terrain.spawnX, state.terrain.spawnY, heavy);
};

// ---- win / lose ----------------------------------------------------------
state.winLevel = function () {
  const level = state.terrain.level;
  const seconds = Math.floor(state.elapsed / 60);
  const stars = state.ui.starsFor(seconds, state.bridge.used, level.budget, state.maxFlex);
  state.starsEarned = stars;
  state.mode = 'win';
  state.audio.playWin();
  state.ui.showWin(stars, seconds, state.bridge.used, level.budget, state.maxFlex);
};

state.loseLevel = function (reason) {
  state.mode = 'lose';
  state.audio.playLose();
  state.ui.showLose(reason);
};

// ---- particles -----------------------------------------------------------
function spawnDebris(x, y) {
  for (let i = 0; i < 7; i++) {
    state.particles.push({
      kind: 'debris', x: x, y: y,
      vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.5,
      r: 3, life: 0, maxLife: 50 + Math.random() * 30,
    });
  }
}

function spawnSmoke() {
  const v = state.terrain.volcano;
  state.smoke.push({
    x: v.cx + (Math.random() - 0.5) * 20,
    y: v.peakY - 4,
    r: 8 + Math.random() * 8,
    life: 0, maxLife: 220,
  });
}

function updateParticles() {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life++;
    p.x += p.vx; p.y += p.vy; p.vy += 0.08;
    if (p.life >= p.maxLife) state.particles.splice(i, 1);
  }
  for (let i = state.smoke.length - 1; i >= 0; i--) {
    const s = state.smoke[i];
    s.life++;
    s.y -= 0.35; s.x += 0.25 + Math.sin(s.life * 0.05) * 0.2; s.r += 0.06;
    if (s.life >= s.maxLife) state.smoke.splice(i, 1);
  }
}

// ---- the loop ------------------------------------------------------------
let lastTime = 0;
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, now - (lastTime || now));
  lastTime = now;
  state.frame++;
  // Build mode is STATIC (like Poly Bridge): the bridge only comes alive when
  // you press DRIVE. Otherwise a half-built deck sags and snaps under its own
  // weight while you are still drawing it, and the joints drift from where
  // you placed them. The one exception is the GEMPA shake, which runs the
  // simulation briefly so you can test your bridge in build mode.
  // Free play (level 0) is a live sandbox even in build mode, so the toys
  // fall; level modes are static in build mode.
  const live = state.mode !== 'title' && (state.mode !== 'build' || state.world.quake > 0 || state.terrain.level.id === 0);
  if (!state.frozen && live) {
    acc += dt;
    let steps = 0;
    while (acc >= 1000 / 60 && steps < 3) {
      tick();
      acc -= 1000 / 60;
      steps++;
    }
    if (steps === 3) acc = 0; // drop backlog rather than spiral
  }
  if (!state.lockUI && state.frame % 6 === 0) state.ui.refresh();
  renderGame(ctx, state);
}

function tick() {
  const st = state;
  if (st.quakeCooldown > 0) st.quakeCooldown--;

  // Driving input -> motor.
  if (st.mode === 'drive' && st.truck) {
    const intent = st.input.driveIntent();
    st.truck.throttle = intent.throttle;
    st.truck.brake = intent.brake;
    driveTruck(st.truck);
    st.elapsed++;
  }

  // Flex: how far any free joint has moved from the bridge's shape at DRIVE.
  // A triangulated bridge barely moves (1-10px); a bare deck sags 18-40px.
  // Flex is the star metric: it rewards triangulation, not thrift — a cheap
  // deck that sags across the ravine earns 1 star, a stiff truss earns 3.
  if (st.mode === 'drive') {
    for (const n of st.bridge.nodes) {
      if (n.fixed || n.point.rx == null) continue;
      const d = Math.hypot(n.point.x - n.point.rx, n.point.y - n.point.ry);
      if (d > st.maxFlex) st.maxFlex = d;
    }
  }

  stepPhysics(st.world);

  // Breaks: sound + debris + mark the part gone in the bridge model.
  for (const c of st.world.brokenThisStep) {
    const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
    spawnDebris(mx, my);
    st.audio.playSnap();
    for (const part of st.bridge.parts) {
      if (part.con === c) { part.broken = true; break; }
    }
  }
  // Creak when anything is straining hard.
  for (const c of st.world.cons) {
    if ((c.type === 'beam' || c.type === 'plank') && c.stress > 0.7) {
      st.audio.playCreak();
      break;
    }
  }

  // Smoke from the crater, every ~25 frames.
  if (st.frame % 25 === 0 && st.smoke.length < 14) spawnSmoke();
  updateParticles();

  if (st.mode !== 'drive' || !st.truck) return;
  const truck = st.truck;
  const c = truckCenter(truck);

  // Level 2/3 quake: the volcano shakes when the truck is part-way across.
  const level = st.terrain.level;
  if (level.quakeAt > 0 && !truck.quakeDone) {
    const span = st.terrain.checkpointX - st.terrain.spawnX;
    if (c.x > st.terrain.spawnX + span * level.quakeAt) {
      truck.quakeDone = true;
      st.triggerQuake();
    }
  }

  // Win: centre past the checkpoint, on the far cliff.
  if (c.x > st.terrain.checkpointX && c.y < st.terrain.cliffY + 40) {
    st.trucksCrossed++;
    removeTruck(st.world, truck);
    st.truck = null;
    if (st.trucksCrossed >= level.trucks) {
      st.winLevel();
    } else {
      st.flash = 'Truk 1 sampai! Truk ke-2 berangkat…';
      st.spawnTruck();
      st.ui.refresh();
    }
    return;
  }

  // Lose: lava burn, a fall into the ravine, or stuck down there.
  let lavaTouch = false;
  for (const p of truck.chassis.concat(truck.wheels)) {
    if (overLava(st.terrain, p.x, p.y)) { lavaTouch = true; break; }
  }
  if (lavaTouch) {
    truck.burning++;
    if (truck.burning === 1) st.audio.playSplash();
    if (truck.burning % 6 === 0) {
      st.particles.push({
        kind: 'flame', x: c.x + (Math.random() - 0.5) * 50, y: c.y - 10,
        vx: 0, vy: -1, r: 8, life: 0, maxLife: 30,
      });
    }
    if (truck.burning > 50) st.loseLevel('Truk terbakar di lava! Jembatanmu harus lebih kuat — atau lebih tinggi.');
  } else if (c.y > 665) {
    st.loseLevel('Truk jatuh ke jurang! Tambah penopang di bawah jembatan.');
  } else if (c.y > st.terrain.cliffY + 60) {
    // Wedged in the ravine (e.g. resting on a dangling beam above the lava):
    // without this the truck could sit there forever, neither winning nor
    // losing. Two seconds down there is a loss.
    truck.ravineFrames = (truck.ravineFrames || 0) + 1;
    if (truck.ravineFrames > 120) {
      st.loseLevel('Truk terjebak di jurang! Jembatanmu runtuh di bawahnya.');
    }
  } else {
    truck.ravineFrames = 0;
  }
}

// ---- boot ----------------------------------------------------------------
state.ui = createUI(state);
state.input = createInput(state);
state.input.attach();
state.toTitle();
requestAnimationFrame(frame);

// Test / staging hooks (read-only from the outside; the game never trusts them).
window.__game = state;
window.__shotReady = false;
