// render.js — every pixel the game draws: dawn sky, smoking Merapi, rock cliffs,
// bubbling lava, the bamboo bridge (stress-coloured), the truck and the particles.
// All procedural: no images, no network. Canvas 2D only.
'use strict';

// Stress colour for a beam: green (relaxed) -> amber -> red (about to snap).
function stressColor(stress) {
  if (stress < 0.45) return '#7fae4c';            // calm green bamboo shadow
  if (stress < 0.75) return '#e0a83c';            // amber warning
  return '#d9382b';                               // red — about to snap
}

function drawSky(ctx, t, volcano) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#2c2140');   // pre-dawn purple
  g.addColorStop(0.45, '#b45a4a'); // ember orange
  g.addColorStop(0.75, '#e8a35c'); // sunrise gold
  g.addColorStop(1, '#f2c98a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
  // Low sun, half-hidden behind the volcano's shoulder.
  ctx.save();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(volcano.cx - 190, 300, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(volcano.cx - 190, 300, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // A few slow clouds.
  ctx.fillStyle = 'rgba(255, 225, 200, 0.5)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 0.12) % 1400) - 60;
    const cy = 70 + i * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 50, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVolcano(ctx, t, volcano, smoke) {
  const v = volcano;
  // Cone: dark silhouette with a warm rim where the lava glows through cracks.
  ctx.fillStyle = '#4a3345';
  ctx.beginPath();
  ctx.moveTo(v.cx - v.halfBase, v.baseY);
  ctx.lineTo(v.cx - 26, v.peakY);
  ctx.lineTo(v.cx + 26, v.peakY);
  ctx.lineTo(v.cx + v.halfBase, v.baseY);
  ctx.closePath();
  ctx.fill();
  // Crater glow.
  const glow = 0.55 + 0.25 * Math.sin(t * 0.05);
  ctx.fillStyle = 'rgba(255, 110, 30, ' + glow.toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(v.cx, v.peakY + 4, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Smoke puffs drifting off the crater.
  for (const s of smoke) {
    ctx.fillStyle = 'rgba(210, 200, 195, ' + (0.5 * (1 - s.life)).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, terrain, t) {
  const { x0, x1, cliffY, lavaY } = terrain;
  // The ravine interior: a dark chasm behind the gap, glowing hot near the lava,
  // so the gap reads as depth — never as sky showing through.
  const chasm = ctx.createLinearGradient(0, cliffY, 0, lavaY);
  chasm.addColorStop(0, '#241209');
  chasm.addColorStop(1, '#571505');
  ctx.fillStyle = chasm;
  ctx.beginPath();
  ctx.moveTo(x0, cliffY);
  ctx.lineTo(x1, cliffY);
  ctx.lineTo(x1 - 55, lavaY + 6);
  ctx.lineTo(x0 + 55, lavaY + 6);
  ctx.closePath();
  ctx.fill();
  const heat = ctx.createRadialGradient((x0 + x1) / 2, lavaY, 10, (x0 + x1) / 2, lavaY, x1 - x0);
  heat.addColorStop(0, 'rgba(255, 120, 20, 0.5)');
  heat.addColorStop(1, 'rgba(255, 120, 20, 0)');
  ctx.fillStyle = heat;
  ctx.fillRect(x0, cliffY, x1 - x0, lavaY - cliffY + 6);
  // Cliffs: warm brown rock with a grassy top edge.
  ctx.fillStyle = '#6d4a33';
  ctx.beginPath();
  ctx.moveTo(-10, cliffY);
  ctx.lineTo(x0, cliffY);
  ctx.lineTo(x0 + 55, lavaY + 6);
  ctx.lineTo(x0 + 55, 720);
  ctx.lineTo(-10, 720);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x1, cliffY);
  ctx.lineTo(1290, cliffY);
  ctx.lineTo(1290, 720);
  ctx.lineTo(x1 - 55, 720);
  ctx.lineTo(x1 - 55, lavaY + 6);
  ctx.closePath();
  ctx.fill();
  // Grassy lip on both cliff tops.
  ctx.fillStyle = '#5d7a3a';
  ctx.fillRect(-10, cliffY - 6, x0 + 10, 10);
  ctx.fillRect(x1, cliffY - 6, 1290 - x1, 10);
  ctx.fillStyle = '#7fa04e';
  ctx.fillRect(-10, cliffY - 6, x0 + 10, 4);
  ctx.fillRect(x1, cliffY - 6, 1290 - x1, 4);
  // Rock speckles (seeded, stable).
  for (const s of terrain.speckles) {
    ctx.fillStyle = s.shade < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,180,0.16)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // A couple of hardy trees on the left cliff.
  drawTree(ctx, 120, cliffY - 4);
  drawTree(ctx, 210, cliffY - 4);
  drawTree(ctx, 1180, cliffY - 4);
  // Lava lake: glowing gradient + pulsing bubbles + bright rim.
  const lg = ctx.createLinearGradient(0, lavaY, 0, 720);
  lg.addColorStop(0, '#ff7a1a');
  lg.addColorStop(0.25, '#e63d00');
  lg.addColorStop(1, '#7a0e00');
  ctx.fillStyle = lg;
  ctx.fillRect(x0 + 40, lavaY, x1 - x0 - 80, 720 - lavaY);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x0 + 40, lavaY - 2, x1 - x0 - 80, 4);
  for (const b of terrain.bubbles) {
    const r = b.r * (0.7 + 0.5 * Math.abs(Math.sin(t * 0.03 * b.speed + b.phase)));
    ctx.fillStyle = 'rgba(255, 210, 62, 0.8)';
    ctx.beginPath();
    ctx.arc(b.x, lavaY + 12, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 120, 20, 0.6)';
    ctx.beginPath();
    ctx.arc(b.x, lavaY + 12, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Checkpoint flag on the right cliff (the goal the truck must reach).
  drawFlag(ctx, terrain.checkpointX, cliffY);
}

function drawTree(ctx, x, y) {
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  ctx.fillStyle = '#3f6b2f';
  ctx.beginPath();
  ctx.arc(x, y - 46, 18, 0, Math.PI * 2);
  ctx.arc(x - 14, y - 34, 12, 0, Math.PI * 2);
  ctx.arc(x + 14, y - 34, 12, 0, Math.PI * 2);
  ctx.fill();
}

function drawFlag(ctx, x, y) {
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x, y - 64);
  ctx.stroke();
  ctx.fillStyle = '#e33f2f';
  ctx.beginPath();
  ctx.moveTo(x, y - 64);
  ctx.lineTo(x + 42, y - 52);
  ctx.lineTo(x, y - 40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('POS', x + 6, y - 46);
}

function drawBridge(ctx, bridge, mode) {
  // Parts first (under the nodes). Snapped parts are gone — never drawn.
  for (const part of bridge.parts) {
    if (part.broken) continue;
    const a = part.a, b = part.b;
    if (part.type === 'rope') {
      // Rope: a slightly sagging curve, brown.
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + 6;
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      continue;
    }
    const stress = part.con ? part.con.stress : 0;
    if (part.type === 'plank') {
      ctx.strokeStyle = '#a8763e';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#c99a5b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 2);
      ctx.lineTo(b.x, b.y - 2);
      ctx.stroke();
      continue;
    }
    // Bamboo beam: tan pole with node rings, tinted by stress.
    ctx.strokeStyle = stressColor(stress);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#d9b06a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Bamboo joint rings.
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.floor(len / 34));
    ctx.fillStyle = '#8a6b3f';
    for (let i = 1; i <= n; i++) {
      const px = a.x + (b.x - a.x) * (i / (n + 1));
      const py = a.y + (b.y - a.y) * (i / (n + 1));
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hot beam: draw a glow when it is about to snap.
    if (stress > 0.75) {
      ctx.strokeStyle = 'rgba(217, 56, 43, 0.5)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // Nodes: fixed anchors as steel bolts, free joints as small bamboo knots.
  for (const n of bridge.nodes) {
    if (n.fixed) {
      ctx.fillStyle = '#2f2a26';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfd4d8';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'build') {
      ctx.fillStyle = '#e8c37a';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawTruck(ctx, truck) {
  if (!truck) return;
  const c = truckCenter(truck);
  const tl = truck.chassis[0], tr = truck.chassis[1];
  const angle = Math.atan2(tr.y - tl.y, tr.x - tl.x);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);
  // Cargo bed + cab.
  ctx.fillStyle = '#c23b2a';
  ctx.fillRect(-36, -16, 52, 30);
  ctx.fillStyle = '#8f2a1e';
  ctx.fillRect(-36, 10, 52, 4);
  ctx.fillStyle = '#d95b43';
  ctx.fillRect(16, -22, 20, 36); // cab
  ctx.fillStyle = '#bfe3f2';
  ctx.fillRect(22, -18, 11, 12); // window
  // Cargo: sacks of rice (the village supplies).
  ctx.fillStyle = '#e8d9a8';
  ctx.beginPath();
  ctx.ellipse(-22, -18, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(-4, -18, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5c2e';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BERAS', -13, -16);
  ctx.restore();
  // Wheels (drawn unrotated so the hubs stay round).
  for (const w of truck.wheels) {
    ctx.fillStyle = '#22201e';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8f8a82';
    ctx.beginPath();
    ctx.arc(w.x, w.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#55504a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w.x - 11, w.y);
    ctx.lineTo(w.x + 11, w.y);
    ctx.moveTo(w.x, w.y - 11);
    ctx.lineTo(w.x, w.y + 11);
    ctx.stroke();
  }
  // Flames while the truck burns in the lava.
  if (truck.burning > 0) {
    for (let i = 0; i < 6; i++) {
      const fx = c.x - 20 + i * 8 + Math.sin(truck.burning * 0.4 + i) * 4;
      ctx.fillStyle = i % 2 ? '#ff7a1a' : '#ffd23e';
      ctx.beginPath();
      ctx.ellipse(fx, c.y - 18 - (truck.burning % 12), 6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.textAlign = 'left';
}

function drawToys(ctx, toys) {
  for (const toy of toys) {
    if (toy.kind === 'ball') {
      const p = toy.points[0];
      ctx.fillStyle = '#5a6b7a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8fa3b5';
      ctx.beginPath();
      ctx.arc(p.x - 5, p.y - 5, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (toy.kind === 'barrel') {
      const p = toy.points[0];
      ctx.fillStyle = '#7a4a22';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a2410';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (toy.kind === 'crate') {
      const pts = toy.points;
      ctx.fillStyle = '#b98a4e';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6d4a1f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();
    }
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, 1 - p.life / p.maxLife);
    if (p.kind === 'debris') {
      ctx.fillStyle = 'rgba(160, 110, 50, ' + a.toFixed(2) + ')';
      ctx.fillRect(p.x - 3, p.y - 2, 6, 4);
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = 'rgba(200, 190, 185, ' + (a * 0.6).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = 'rgba(255, ' + Math.floor(120 + 100 * a) + ', 20, ' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * a + 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The drag ghost while building: a dashed preview of the part about to be placed,
// green when legal, red when not.
function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = ghost.ok ? 'rgba(120, 255, 140, 0.9)' : 'rgba(255, 80, 60, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ghost.x1, ghost.y1);
  ctx.lineTo(ghost.x2, ghost.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ghost.ok ? '#78ff8c' : '#ff503c';
  ctx.beginPath();
  ctx.arc(ghost.x2, ghost.y2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Faint build grid over the ravine while in build mode.
function drawBuildGrid(ctx, terrain) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  const x0 = terrain.x0 - 180, x1 = terrain.x1 + 180;
  for (let x = Math.ceil(x0 / GRID) * GRID; x <= x1; x += GRID) {
    for (let y = 240; y <= 620; y += GRID) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.restore();
}

// One full frame. t = frame counter (drives lava bubbles, sun, smoke drift).
function renderGame(ctx, state) {
  const terrain = state.terrain;
  ctx.save();
  // Camera shake during a quake.
  if (state.world.quake > 0) {
    const s = 5;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(ctx, state.frame, terrain.volcano);
  drawVolcano(ctx, state.frame, terrain.volcano, state.smoke);
  drawTerrain(ctx, terrain, state.frame);
  if (state.mode === 'build') drawBuildGrid(ctx, terrain);
  drawBridge(ctx, state.bridge, state.mode);
  drawToys(ctx, state.toys);
  drawTruck(ctx, state.truck);
  drawParticles(ctx, state.particles);
  drawGhost(ctx, state.ghost);
  ctx.restore();
  // Quake warning banner.
  if (state.world.quake > 0) {
    ctx.fillStyle = 'rgba(180, 20, 10, 0.85)';
    ctx.fillRect(440, 66, 400, 34);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ GEMPA! GUNUNG MERAPI BERGETAR ⚠', 640, 90);
    ctx.textAlign = 'left';
  }
}
