// render-world.js — everything outside the cockpit: the chase camera, the
// sky, the terraced canyon, the river, the home strip, the ring course, the
// supply camp and the falling crate. A small software projector turns world
// metres into screen pixels; the terrain is drawn as far-to-near quad strips
// sampled along the view, so the canyon reads as one continuous place.

import { terrainHeightAt, riverCenterX, RUNWAY, DROP_ZONE, CLOUDS } from './terrain.js';

const FOV = 1.02;               // radians, vertical
const HORIZON = 0.46;           // fraction of height where the eye line sits
const SKY_FOG = [240, 203, 148]; // warm haze the distance fades into

// Camera basis, rebuilt each frame from the plane's attitude. The camera
// hangs behind and above the tail and banks only part-way with the plane,
// so the horizon tilts without ever fighting the pilot.
export function buildCamera(plane) {
  const cp = Math.cos(plane.pitch), sp = Math.sin(plane.pitch);
  const fwd = {
    x: Math.sin(plane.heading) * cp,
    y: sp,
    z: -Math.cos(plane.heading) * cp,
  };
  const pos = {
    x: plane.pos.x - fwd.x * 14,
    y: plane.pos.y - fwd.y * 14 + 4.6,
    z: plane.pos.z - fwd.z * 14,
  };
  const target = {
    x: plane.pos.x + fwd.x * 80,
    y: plane.pos.y + fwd.y * 80,
    z: plane.pos.z + fwd.z * 80,
  };
  let fx = target.x - pos.x, fy = target.y - pos.y, fz = target.z - pos.z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  // right = fwd × world-up's complement, then roll the frame part-way.
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const bank = -plane.roll * 0.55;
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const r2x = rx * cb + ux * sb, r2y = ry * cb + uy * sb, r2z = rz * cb + uz * sb;
  const u2x = ux * cb - rx * sb, u2y = uy * cb - ry * sb, u2z = uz * cb - rz * sb;
  return { pos, fwd: { x: fx, y: fy, z: fz }, right: { x: r2x, y: r2y, z: r2z }, up: { x: u2x, y: u2y, z: u2z } };
}

export function makeProjector(camera, width, height) {
  const focal = (height / 2) / Math.tan(FOV / 2);
  return function project(p) {
    const vx = p.x - camera.pos.x, vy = p.y - camera.pos.y, vz = p.z - camera.pos.z;
    const cz = vx * camera.fwd.x + vy * camera.fwd.y + vz * camera.fwd.z;
    if (cz < 2) return null;
    const cx = vx * camera.right.x + vy * camera.right.y + vz * camera.right.z;
    const cy = vx * camera.up.x + vy * camera.up.y + vz * camera.up.z;
    return {
      x: width / 2 + (cx / cz) * focal,
      y: height * HORIZON - (cy / cz) * focal,
      depth: cz,
      scale: focal / cz,
    };
  };
}

// --- sky ---------------------------------------------------------------------
function drawSky(ctx, width, height, camera) {
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  grad.addColorStop(0, '#274d78');
  grad.addColorStop(0.45, '#7fa8c4');
  grad.addColorStop(0.78, '#e8c491');
  grad.addColorStop(1, '#f6d9a0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Sun: a fixed late-afternoon light in the north-west.
  const sunDir = { x: -0.45, y: 0.42, z: -0.79 };
  const sx = sunDir.x * camera.right.x + sunDir.y * camera.right.y + sunDir.z * camera.right.z;
  const sy = sunDir.x * camera.up.x + sunDir.y * camera.up.y + sunDir.z * camera.up.z;
  const sz = sunDir.x * camera.fwd.x + sunDir.y * camera.fwd.y + sunDir.z * camera.fwd.z;
  if (sz > 0.05) {
    const focal = (height / 2) / Math.tan(FOV / 2);
    const px = width / 2 + (sx / sz) * focal;
    const py = height * HORIZON - (sy / sz) * focal;
    const glow = ctx.createRadialGradient(px, py, 4, px, py, height * 0.34);
    glow.addColorStop(0, 'rgba(255,240,200,0.85)');
    glow.addColorStop(0.12, 'rgba(255,220,150,0.4)');
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - height * 0.34, py - height * 0.34, height * 0.68, height * 0.68);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(px, py, height * 0.021, 0, Math.PI * 2); ctx.fill();
  }
}

function drawClouds(ctx, project, plane) {
  ctx.save();
  for (const cloud of CLOUDS) {
    // Clouds live in a wrapping shell around the plane so the sky never ends.
    let dx = cloud.x - plane.pos.x, dz = cloud.z - plane.pos.z;
    dx = ((dx + 4200) % 8400 + 8400) % 8400 - 4200;
    dz = ((dz + 4700) % 9400 + 9400) % 9400 - 4700;
    const p = project({ x: plane.pos.x + dx, y: cloud.y, z: plane.pos.z + dz });
    if (!p || p.depth > 4200) continue;
    const r = cloud.scale * p.scale;
    if (r < 6) continue;
    const alpha = Math.max(0, 0.62 - p.depth / 7000);
    for (const [ox, oy, s] of [[0, 0, 1], [-0.72, 0.14, 0.6], [0.74, 0.12, 0.55]]) {
      const px = p.x + ox * r, py = p.y + oy * r * 0.4, pr = r * s;
      const puff = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
      puff.addColorStop(0, `rgba(255,252,246,${alpha})`);
      puff.addColorStop(0.7, `rgba(255,250,240,${alpha * 0.55})`);
      puff.addColorStop(1, 'rgba(255,250,240,0)');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- terrain -------------------------------------------------------------------
const ROW_DISTANCES = [24, 44, 74, 116, 172, 248, 348, 480, 650, 870, 1150, 1500, 1950, 2500];
const COL_ANGLES = [];
for (let a = -62; a <= 62; a += 5.2) COL_ANGLES.push(a * Math.PI / 180);

function strataColor(h, light, x, z) {
  // Paint by altitude band with sedimentary stripes running through the
  // rock, a whisper of scrub on the valley floor, and one fixed sun doing
  // the shading, so faces that turn away from it fall dark together.
  let r, g, b;
  if (h < 26) { r = 208; g = 160; b = 96; }
  else if (h < 70) { r = 192; g = 134; b = 70; }
  else if (h < 130) { r = 172; g = 106; b = 54; }
  else if (h < 190) { r = 158; g = 90; b = 45; }
  else { r = 198; g = 141; b = 80; }
  const stripe = 0.93 + 0.07 * Math.sin(h * 0.5 + Math.sin(x * 0.002) * 1.5);
  r *= stripe * light; g *= stripe * light; b *= stripe * light;
  if (h < 30 && Math.sin(x * 0.008 + Math.sin(z * 0.005) * 2.2) > 0.74) {
    r = r * 0.78 + 96 * 0.22; g = g * 0.82 + 104 * 0.18; b = b * 0.8 + 52 * 0.2;
  }
  return [r, g, b];
}

function drawTerrain(ctx, project, camera, plane) {
  const flatFwd = { x: Math.sin(plane.heading), z: -Math.cos(plane.heading) };
  const flatRight = { x: -flatFwd.z, z: flatFwd.x };
  const originX = plane.pos.x, originZ = plane.pos.z;

  const grid = ROW_DISTANCES.map((dist) =>
    COL_ANGLES.map((ang) => {
      const lateral = Math.tan(ang) * dist;
      const wx = originX + flatFwd.x * dist + flatRight.x * lateral;
      const wz = originZ + flatFwd.z * dist + flatRight.z * lateral;
      const wy = terrainHeightAt(wx, wz);
      return { wx, wz, wy, p: project({ x: wx, y: wy, z: wz }) };
    })
  );

  // Far rows first: each quad is painted over by the nearer ones.
  for (let r = ROW_DISTANCES.length - 2; r >= 0; r--) {
    for (let c = 0; c < COL_ANGLES.length - 1; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const cx = (a.wx + d.wx) / 2, cz = (a.wz + d.wz) / 2;
      const hMid = (a.wy + d.wy) / 2;
      // One sun, north-west and low: height falling away along the view's
      // diagonal reads as light or shade consistently across the canyon.
      const light = Math.max(0.5, Math.min(1.16, 0.84 + (a.wy - d.wy) * 0.011 + (a.wy - b.wy) * 0.004));
      let [cr, cg, cb] = strataColor(hMid, light, cx, cz);
      // Wet sand along the river's line (the water itself is a ribbon
      // drawn over the terrain, so wide far quads never flood blue).
      if (hMid < 30 && Math.abs(cx - riverCenterX(cz)) < 34) { cr *= 0.82; cg *= 0.86; cb *= 0.9; }
      const distMid = ROW_DISTANCES[r + 1];
      const fog = Math.min(0.82, Math.pow(distMid / 2600, 1.6) * 0.9);
      cr += (SKY_FOG[0] - cr) * fog; cg += (SKY_FOG[1] - cg) * fog; cb += (SKY_FOG[2] - cb) * fog;
      ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y); ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath(); ctx.fill();
    }
  }
}

// The river as its own ribbon: a projected strip that follows the valley's
// bends at every distance, instead of a colour test inside the terrain grid.
function drawRiver(ctx, project, plane) {
  ctx.fillStyle = 'rgba(63,116,130,0.95)';
  let prev = null;
  for (let dz = 2350; dz >= -2350; dz -= 110) {
    const z = plane.pos.z + dz;
    const cxr = riverCenterX(z);
    if (terrainHeightAt(cxr, z) > 36) { prev = null; continue; }
    const left = project({ x: cxr - 13, y: terrainHeightAt(cxr - 13, z) + 0.3, z });
    const right = project({ x: cxr + 13, y: terrainHeightAt(cxr + 13, z) + 0.3, z });
    if (left && right && prev) {
      ctx.beginPath();
      ctx.moveTo(prev.left.x, prev.left.y);
      ctx.lineTo(prev.right.x, prev.right.y);
      ctx.lineTo(right.x, right.y);
      ctx.lineTo(left.x, left.y);
      ctx.closePath(); ctx.fill();
    }
    prev = left && right ? { left, right } : null;
  }
}

// --- ground features -------------------------------------------------------------
function drawRunway(ctx, project, time) {
  const y = RUNWAY.height + 0.25;
  const hw = RUNWAY.width / 2;
  const corners = [
    { x: RUNWAY.x - hw, y, z: RUNWAY.zNear }, { x: RUNWAY.x + hw, y, z: RUNWAY.zNear },
    { x: RUNWAY.x + hw, y, z: RUNWAY.zFar }, { x: RUNWAY.x - hw, y, z: RUNWAY.zFar },
  ].map(project);
  if (corners.every(Boolean)) {
    ctx.fillStyle = '#3c3835';
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath(); ctx.fill();
    // Threshold bars and the dashed centreline.
    ctx.strokeStyle = 'rgba(245,242,235,0.9)';
    for (let z = RUNWAY.zFar + 26; z < RUNWAY.zNear - 20; z += 52) {
      const a = project({ x: RUNWAY.x - 1.1, y, z });
      const b = project({ x: RUNWAY.x + 1.1, y, z });
      const c = project({ x: RUNWAY.x + 1.1, y, z: z - 20 });
      const d = project({ x: RUNWAY.x - 1.1, y, z: z - 20 });
      if (!a || !b || !c || !d) continue;
      ctx.lineWidth = Math.max(1, a.scale * 0.8);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath();
      ctx.fillStyle = 'rgba(245,242,235,0.75)'; ctx.fill();
    }
    // Edge lights, warm amber dots down both sides.
    ctx.fillStyle = '#ffc266';
    for (let z = RUNWAY.zFar; z <= RUNWAY.zNear; z += 58) {
      for (const side of [-1, 1]) {
        const p = project({ x: RUNWAY.x + side * (hw + 2.5), y: y + 0.4, z });
        if (!p) continue;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, p.scale * 1.1), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Windsock by the near threshold, leaning with a slow swing.
  const poleBase = project({ x: RUNWAY.x + hw + 9, y, z: RUNWAY.zNear - 30 });
  const poleTop = project({ x: RUNWAY.x + hw + 9, y: y + 9, z: RUNWAY.zNear - 30 });
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#ddd6c8'; ctx.lineWidth = Math.max(1, poleBase.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const swing = Math.sin(time * 0.7) * 0.16 + 0.5;
    ctx.fillStyle = '#e86a1e';
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + poleTop.scale * 11 * swing + 6, poleTop.y + poleTop.scale * 2.4);
    ctx.lineTo(poleTop.x, poleTop.y + poleTop.scale * 3.4);
    ctx.closePath(); ctx.fill();
  }
}

function drawEllipse3D(ctx, project, center, axisA, axisB, style, lineWidthWorld) {
  const c = project(center);
  if (!c) return;
  const pa = project({ x: center.x + axisA.x, y: center.y + axisA.y, z: center.z + axisA.z });
  const pb = project({ x: center.x + axisB.x, y: center.y + axisB.y, z: center.z + axisB.z });
  if (!pa || !pb) return;
  const rx = Math.hypot(pa.x - c.x, pa.y - c.y);
  const ry = Math.hypot(pb.x - c.x, pb.y - c.y);
  const rot = Math.atan2(pa.y - c.y, pa.x - c.x);
  ctx.strokeStyle = style;
  ctx.lineWidth = Math.max(1.5, lineWidthWorld * c.scale);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, Math.max(1, rx), Math.max(1, ry), rot, 0, Math.PI * 2);
  ctx.stroke();
}

function drawRings(ctx, project, rings, time) {
  const sorted = [...rings].sort((a, b) =>
    (b.z - a.z) - (a.z - b.z)); // draw order refined by depth below
  const withDepth = sorted.map((ring) => ({ ring, c: project(ring) })).filter((e) => e.c);
  withDepth.sort((a, b) => b.c.depth - a.c.depth);
  for (const { ring } of withDepth) {
    const isNext = ring.state === 'next';
    const pulse = isNext ? 0.72 + Math.sin(time * 5) * 0.28 : 1;
    let style, width = 2.6;
    if (ring.state === 'passed') style = 'rgba(88,224,122,0.4)';
    else if (ring.state === 'missed') style = 'rgba(190,90,70,0.35)';
    else if (isNext) { style = `rgba(255,179,64,${pulse})`; width = 3.6; }
    else style = 'rgba(55,224,200,0.75)';
    ctx.save();
    if (isNext) { ctx.shadowColor = 'rgba(255,170,50,0.9)'; ctx.shadowBlur = 16; }
    drawEllipse3D(ctx, project, ring,
      { x: ring.radius, y: 0, z: 0 }, { x: 0, y: ring.radius, z: 0 }, style, width);
    ctx.restore();
    // A small beacon on the ring's crown.
    const top = project({ x: ring.x, y: ring.y + ring.radius, z: ring.z });
    if (top) {
      ctx.fillStyle = isNext ? '#ffd9a0' : 'rgba(200,255,245,0.8)';
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(1.4, top.scale * 1.3), 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawDropZone(ctx, project) {
  const y = DROP_ZONE.height + 0.3;
  const center = { x: DROP_ZONE.x, y, z: DROP_ZONE.z };
  drawEllipse3D(ctx, project, center, { x: DROP_ZONE.radius, y: 0, z: 0 }, { x: 0, y: 0, z: DROP_ZONE.radius }, 'rgba(245,242,235,0.85)', 1.6);
  drawEllipse3D(ctx, project, center, { x: 34, y: 0, z: 0 }, { x: 0, y: 0, z: 34 }, 'rgba(214,64,44,0.9)', 1.8);
  drawEllipse3D(ctx, project, center, { x: 12, y: 0, z: 0 }, { x: 0, y: 0, z: 12 }, 'rgba(245,242,235,0.9)', 1.6);
  // Camp tents: three canvas prisms beside the target.
  for (const [ox, oz] of [[70, -38], [86, 6], [64, 44]]) {
    const base = project({ x: DROP_ZONE.x + ox, y, z: DROP_ZONE.z + oz });
    if (!base || base.depth > 1500) continue;
    const s = base.scale;
    ctx.fillStyle = '#7a6a42';
    ctx.beginPath();
    ctx.moveTo(base.x - 9 * s, base.y);
    ctx.lineTo(base.x, base.y - 8 * s);
    ctx.lineTo(base.x + 9 * s, base.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d5133';
    ctx.fillRect(base.x - 9 * s, base.y - 0.5 * s, 18 * s, 1.6 * s);
  }
}

function drawCrate(ctx, project, crate) {
  if (!crate) return;
  const p = project(crate);
  if (!p) return;
  const s = p.scale;
  if (crate.falling) {
    // Parachute canopy and shroud lines above the crate.
    ctx.strokeStyle = 'rgba(240,235,220,0.9)';
    ctx.lineWidth = Math.max(1, s * 0.5);
    ctx.beginPath();
    ctx.moveTo(p.x - 3 * s, p.y - 4 * s); ctx.lineTo(p.x, p.y - 13 * s);
    ctx.moveTo(p.x + 3 * s, p.y - 4 * s); ctx.lineTo(p.x, p.y - 13 * s);
    ctx.stroke();
    ctx.fillStyle = '#e8542e';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 13 * s, 8.5 * s, 3.6 * s, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8a6b34';
  ctx.fillRect(p.x - 3.4 * s, p.y - 3.4 * s, 6.8 * s, 6.8 * s);
  ctx.strokeStyle = '#5f4722';
  ctx.lineWidth = Math.max(1, s * 0.6);
  ctx.strokeRect(p.x - 3.4 * s, p.y - 3.4 * s, 6.8 * s, 6.8 * s);
}

function drawPlaneShadow(ctx, project, plane) {
  const groundY = terrainHeightAt(plane.pos.x, plane.pos.z);
  const altitude = plane.pos.y - groundY;
  if (altitude > 320) return;
  const p = project({ x: plane.pos.x, y: groundY + 0.4, z: plane.pos.z });
  if (!p) return;
  const alpha = Math.max(0, 0.34 - altitude / 1000);
  ctx.fillStyle = `rgba(30,16,6,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 15 * p.scale * 1.9, 15 * p.scale * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The whole outside world in one call.
export function drawWorld(ctx, width, height, plane, scene, time) {
  const camera = buildCamera(plane);
  const project = makeProjector(camera, width, height);
  drawSky(ctx, width, height, camera);
  drawClouds(ctx, project, plane);
  drawTerrain(ctx, project, camera, plane);
  drawRiver(ctx, project, plane);
  drawRunway(ctx, project, time);
  if (scene.showDropZone) drawDropZone(ctx, project);
  if (scene.rings && scene.rings.length) drawRings(ctx, project, scene.rings, time);
  drawPlaneShadow(ctx, project, plane);
  if (scene.crate) drawCrate(ctx, project, scene.crate);
  return { camera, project };
}
