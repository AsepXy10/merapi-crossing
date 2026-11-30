// truck.js — the supply truck: a verlet chassis (4 corners + diagonals) riding on
// two round wheels with motor torque. The player steers with A/D or arrow keys;
// the staging driver can hold the throttle for scripted screenshots.
'use strict';

function createTruck(world, x, y, heavy) {
  const hw = 36, hh = 15; // half width / half height of the chassis box
  const inv = heavy ? 0.55 : 0.8;
  const mk = (dx, dy, tag) => addPoint(world, x + dx, y + dy, { r: 7, inv: inv, tag: tag });
  const tl = mk(-hw, -hh, 'truck'), tr = mk(hw, -hh, 'truck');
  const br = mk(hw, hh, 'truck'), bl = mk(-hw, hh, 'truck');
  // Two wheels, hanging below the chassis on short suspension links.
  const wfl = addPoint(world, x - 22, y + hh + 8, { r: 15, inv: inv, tag: 'wheel' });
  const wfr = addPoint(world, x + 22, y + hh + 8, { r: 15, inv: inv, tag: 'wheel' });

  const cons = [];
  const link = (a, b, type, stiff) => cons.push(addConstraint(world, a, b, { type: type, stiff: stiff == null ? 1 : stiff }));
  link(tl, tr, 'rod'); link(tr, br, 'rod'); link(br, bl, 'rod'); link(bl, tl, 'rod');
  link(tl, br, 'rod'); link(tr, bl, 'rod'); // cross braces keep the box square
  link(bl, wfl, 'rod', 0.7); link(tl, wfl, 'rod', 0.7); // front suspension
  link(br, wfr, 'rod', 0.7); link(tr, wfr, 'rod', 0.7); // rear suspension

  return {
    chassis: [tl, tr, br, bl],
    wheels: [wfl, wfr],
    cons: cons,
    heavy: !!heavy,
    throttle: 0,      // -1 reverse .. 1 forward (set by input / staging)
    brake: false,
    burning: 0,        // frames spent on fire in the lava
    crossed: false,
    maxSpeed: heavy ? 5.2 : 6.4,
  };
}

// One physics step of driving: push the wheels forward (or back) and cap speed.
// Called from the main loop before stepPhysics, while the mode is 'drive'.
function driveTruck(truck) {
  const t = truck.throttle;
  if (t === 0 && !truck.brake) return;
  for (const w of truck.wheels) {
    const vx = w.x - w.ox;
    if (truck.brake) {
      // Brake: bleed horizontal speed hard.
      w.ox = w.x - vx * 0.55;
      continue;
    }
    if (t !== 0) {
      // Motor torque as a small velocity nudge each step, capped at maxSpeed.
      const want = t * truck.maxSpeed;
      const push = Math.max(-0.5, Math.min(0.5, (want - vx) * 0.12));
      w.ox -= push;
    }
  }
}

function truckCenter(truck) {
  let x = 0, y = 0;
  for (const p of truck.chassis) { x += p.x; y += p.y; }
  return { x: x / 4, y: y / 4 };
}

// Is the truck upside down? (Used for the "terbalik" fail flavour text.)
function truckFlipped(truck) {
  const c = truckCenter(truck);
  const topY = (truck.chassis[0].y + truck.chassis[1].y) / 2;
  return topY > c.y + 6;
}

function removeTruck(world, truck) {
  for (const c of truck.cons) removeConstraint(world, c);
  for (const p of truck.chassis.concat(truck.wheels)) p.dead = true;
}
