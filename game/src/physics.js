// physics.js — a small from-scratch 2D verlet engine: points + distance constraints,
// gravity, circle-vs-segment collision, breakable beams and tension-only ropes.
// No library: this file IS the physics. Fixed timestep (1/60s), several constraint
// iterations per step, everything clamped so a chaotic bridge degrades instead of
// exploding.
'use strict';

// ---- world ---------------------------------------------------------------
function createPhysicsWorld() {
  return {
    points: [],        // {x,y,ox,oy,inv,r,fixed,tag,dead}
    cons: [],          // {a,b,rest,stiff,type,stress,broken,solid,breakStrain}
    segs: [],          // static terrain segments {x1,y1,x2,y2}
    solids: [],        // rebuilt each step from solid constraints {a,b,thick}
    gravity: 0.26,     // px per step^2 (verlet: a * dt^2 with dt = 1/60)
    damping: 0.999,    // air drag on free points
    iterations: 10,    // constraint relaxation passes per step
    time: 0,           // steps simulated
    brokenThisStep: [],// constraints that snapped this step (for sound/particles)
    quake: 0,          // frames of quake remaining
    quakePower: 0,
  };
}

function addPoint(world, x, y, opts) {
  opts = opts || {};
  const p = {
    x: x, y: y, ox: x, oy: y,
    inv: opts.fixed ? 0 : (opts.inv != null ? opts.inv : 1),
    r: opts.r || 0,
    fixed: !!opts.fixed,
    tag: opts.tag || '',
    dead: false,
  };
  world.points.push(p);
  return p;
}

// A distance constraint. type: 'beam' | 'rope' | 'plank' | 'rod'.
// beam/plank are rigid and solid (the truck drives on them); rope is tension-only
// (slack when compressed) and never solid; rod is unbreakable (truck chassis).
function addConstraint(world, a, b, opts) {
  opts = opts || {};
  const dx = b.x - a.x, dy = b.y - a.y;
  const rest = opts.rest != null ? opts.rest : Math.hypot(dx, dy);
  const type = opts.type || 'beam';
  const c = {
    a: a, b: b, rest: rest,
    stiff: opts.stiff != null ? opts.stiff : (type === 'rope' ? 0.55 : 1),
    type: type,
    stress: 0,
    broken: false,
    solid: (type === 'beam' || type === 'plank'),
    breakStrain: opts.breakStrain != null ? opts.breakStrain
      : type === 'rope' ? 0.30 : type === 'plank' ? 0.16 : 0.12,
    // Load carried this step (collision impulse from wheels/toys pressing on it).
    // A beam under a truck fails by load, not by stretching: the solver keeps
    // lengths nearly exact, so strain alone never sees a transverse load.
    // The threshold sits far above the pressure a SOUND bridge carries (a truss
    // deck plank peaks around 4-5 while the truck rolls over it) and below the
    // runaway load of a beam that is giving way: an unsupported span sags, the
    // wheel sinks further each step, and the load keeps climbing until it snaps.
    // So a triangulated bridge holds and a bare deck breaks — by structure,
    // not by a special-case rule.
    load: 0,
    loadAcc: 0,
    breakLoad: opts.breakLoad != null ? opts.breakLoad
      : type === 'plank' ? 8.0 : type === 'rope' ? 4.0 : 8.0,
  };
  world.cons.push(c);
  return c;
}

function removeConstraint(world, c) {
  const i = world.cons.indexOf(c);
  if (i >= 0) world.cons.splice(i, 1);
}

// ---- one fixed step ------------------------------------------------------
function stepPhysics(world) {
  world.time++;
  world.brokenThisStep.length = 0;
  const g = world.gravity;
  const damp = world.damping;

  // Quake: shove every free BRIDGE point sideways with fresh random jitter.
  // The truck's own points are NOT kicked: the quake tests the structure, and
  // shaking the wheels directly would bounce them hard enough to snap a sound
  // bridge by pure chance. The truck still feels the quake — the deck moves
  // under its wheels — but the load it makes is proportional to how much the
  // bridge itself flails, which is exactly the stability test.
  const q = world.quake > 0 ? world.quakePower : 0;
  if (world.quake > 0) world.quake--;

  // 1. Integrate (verlet).
  for (let i = 0; i < world.points.length; i++) {
    const p = world.points[i];
    if (p.fixed || p.dead) continue;
    const vx = (p.x - p.ox) * damp;
    const vy = (p.y - p.oy) * damp;
    p.ox = p.x; p.oy = p.y;
    p.x += vx;
    p.y += vy + g;
    if (q > 0 && p.tag !== 'wheel' && p.tag !== 'truck') p.x += (Math.random() - 0.5) * q;
    // Hard clamp: nothing is allowed to tunnel to infinity.
    if (p.y > 1400) { p.y = 1400; p.oy = p.y; }
    if (p.x < -400) { p.x = -400; p.ox = p.x; }
    if (p.x > 1700) { p.x = 1700; p.ox = p.x; }
  }

  // 2. Relax constraints (several passes so chains stay stiff).
  for (let it = 0; it < world.iterations; it++) {
    for (let i = 0; i < world.cons.length; i++) {
      const c = world.cons[i];
      if (c.broken) continue;
      const a = c.a, b = c.b;
      let dx = b.x - a.x, dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (dist < 0.0001) continue;
      // Ropes only pull when taut; slack ropes do nothing.
      if (c.type === 'rope' && dist <= c.rest) continue;
      const diff = (dist - c.rest) / dist;
      const wSum = a.inv + b.inv;
      if (wSum === 0) continue;
      const k = c.stiff * diff / wSum;
      const ox = dx * k, oy = dy * k;
      a.x += ox * a.inv; a.y += oy * a.inv;
      b.x -= ox * b.inv; b.y -= oy * b.inv;
    }
  }

  // 3. Measure strain and load; snap anything past its break strain or load.
  for (let i = world.cons.length - 1; i >= 0; i--) {
    const c = world.cons[i];
    if (c.broken || c.type === 'rod') continue;
    const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy);
    const strain = Math.abs(dist - c.rest) / c.rest;
    // Smooth the load signal: a wheel resting on a beam presses every step.
    c.load = c.load * 0.8 + c.loadAcc;
    c.loadAcc = 0;
    const strainStress = strain / c.breakStrain;
    const loadStress = c.load / c.breakLoad;
    c.stress = Math.min(1, Math.max(strainStress, loadStress));
    if (strain > c.breakStrain || c.load > c.breakLoad) {
      c.broken = true;
      world.brokenThisStep.push(c);
      world.cons.splice(i, 1);
    }
  }

  // 4. Rebuild the solid-segment list from intact beams/planks (truck drives on them).
  world.solids.length = 0;
  for (let i = 0; i < world.cons.length; i++) {
    const c = world.cons[i];
    if (c.solid) world.solids.push({ a: c.a, b: c.b, thick: c.type === 'plank' ? 7 : 5, con: c });
  }

  // 5. Collide round points against terrain segments and solid parts.
  collidePoints(world, world.segs, 0);
  collidePoints(world, world.solids, 1);
}

// Circle-vs-segment: push a round point out of a segment (terrain or beam).
// Joints and anchors are part of a structure, so they never collide with solid
// parts (a joint must be allowed to sit exactly on its own beam's endpoint).
// Wheels, truck bodies and toys DO collide — and when they press on a beam, part
// of the push is handed to the beam's endpoints, so the bridge actually carries
// the load, sags, strains and can snap. Without that transfer a bridge would
// never feel the truck at all.
function collidePoints(world, segs, isSolid) {
  for (let i = 0; i < world.points.length; i++) {
    const p = world.points[i];
    if (p.fixed || p.dead || p.r <= 0) continue;
    if (isSolid && (p.tag === 'joint' || p.tag === 'anchor')) continue;
    for (let j = 0; j < segs.length; j++) {
      const s = segs[j];
      const ax = isSolid ? s.a.x : s.x1, ay = isSolid ? s.a.y : s.y1;
      const bx = isSolid ? s.b.x : s.x2, by = isSolid ? s.b.y : s.y2;
      const thick = isSolid ? (s.thick || 5) / 2 : 0;
      const abx = bx - ax, aby = by - ay;
      const len2 = abx * abx + aby * aby;
      let t = len2 > 0 ? ((p.x - ax) * abx + (p.y - ay) * aby) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + abx * t, cy = ay + aby * t;
      let dx = p.x - cx, dy = p.y - cy;
      let d = Math.hypot(dx, dy);
      // The beam's thickness fades to zero at its ends (a sin profile): a wheel
      // rolling along a deck of several planks must not trip over each joint.
      // With a square cap the wheel clips every seam, gets launched, and lands
      // hard enough to snap a sound bridge. The profile keeps full thickness
      // at midspan — where the load belongs — and none at the supports.
      const prof = Math.sin(Math.PI * t);
      const minD = p.r + thick * prof;
      if (d < minD) {
        if (d < 0.0001) { dx = 0; dy = -1; d = 1; }
        const overlap = minD - d;
        const push = overlap / d;
        p.x += dx * push; p.y += dy * push;
        // Record how hard this point pressed on the beam (the load signal).
        // Only pressure beyond the resting sink counts: a wheel at rest presses
        // ~0.26px/step from gravity, and that must never break a sound beam.
        // A beam that is giving way lets the wheel sink further each step, so
        // excess overlap grows — that runaway is the break signal.
        // Weight by 4*t*(1-t): a beam's bending load is maximal at midspan and
        // zero at its supports — and a wheel clipping a segment's square end
        // (t near 0 or 1) must not count as load on the beam at all.
        if (isSolid && s.con) s.con.loadAcc += Math.max(0, overlap - 0.35) * 4 * t * (1 - t);
        // Hand most of the push to the beam's endpoints (the load path).
        if (isSolid) {
          const load = 0.2;
          const wa = (1 - t) * load, wb = t * load;
          if (s.a.inv > 0) { s.a.x -= dx * push * wa * s.a.inv; s.a.y -= dy * push * wa * s.a.inv; }
          if (s.b.inv > 0) { s.b.x -= dx * push * wb * s.b.inv; s.b.y -= dy * push * wb * s.b.inv; }
        }
        // Kill the velocity component into the surface so things rest instead of jitter.
        const vx = p.x - p.ox, vy = p.y - p.oy;
        const nx = dx / d, ny = dy / d;
        const vn = vx * nx + vy * ny;
        if (vn < 0) { p.ox = p.x - (vx - vn * nx); p.oy = p.y - (vy - vn * ny); }
      }
    }
  }
}

// Distance between a point and a segment (used by the builder's snap logic).
function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t, cy = ay + aby * t;
  return Math.hypot(px - cx, py - cy);
}
