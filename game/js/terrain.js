// terrain.js — Red Mesa Canyon as a heightfield: one deterministic function
// of (x, z) that the flight model collides with and the renderer shades.
// A river valley runs north–south with terraced walls; the home strip sits
// flattened in the valley's south end and the supply camp on a mesa disc to
// the north-west. Everything is seeded, so every flight sees the same canyon.

// --- deterministic value noise -------------------------------------------
function hash2(ix, iz) {
  let n = ix * 374761393 + iz * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, cell) {
  const fx = x / cell, fz = z / cell;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const tx = fx - ix, tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz) * 2 - 1;
}

function fbm(x, z) {
  return smoothNoise(x, z, 620) * 0.55
       + smoothNoise(x, z, 260) * 0.30
       + smoothNoise(x, z, 110) * 0.15;
}

// --- the canyon's shape ----------------------------------------------------
export function riverCenterX(z) {
  return 130 * Math.sin(z * 0.00045) + 60 * Math.sin(z * 0.0013 + 1.7);
}

export const RUNWAY = { x: 0, zNear: 2500, zFar: 1800, width: 30, height: 12 };
export const DROP_ZONE = { x: -720, z: -1350, height: 232, radius: 58 };

function blendTo(height, target, factor) {
  return height + (target - height) * factor;
}

export function terrainHeightAt(x, z) {
  const d = Math.abs(x - riverCenterX(z));
  let h;
  if (d < 250) {
    // Valley floor: gentle, scrubby, landable in an emergency.
    h = 14 + fbm(x, z) * 5 + smoothNoise(x, z, 90) * 1.6;
  } else if (d < 1150) {
    // Terraced walls climbing to the mesa tops.
    const t = (d - 250) / 900;
    const rise = t * t * (3 - 2 * t);
    const terrace = Math.sin(rise * 22) * 7 * (1 - rise);
    h = 14 + rise * 205 + fbm(x, z) * (26 + rise * 60) + terrace;
  } else {
    // Open desert plateau.
    h = 219 + fbm(x, z) * 85 + smoothNoise(x, z, 1500) * 30;
  }

  // The home strip: a graded flat in the valley's south end.
  const inStripX = Math.max(0, 1 - Math.max(0, Math.abs(x - RUNWAY.x) - 55) / 90);
  const inStripZ = Math.max(0, 1 - Math.max(0, Math.abs(z - (RUNWAY.zNear + RUNWAY.zFar) / 2) - 420) / 130);
  const stripBlend = Math.min(inStripX, inStripZ);
  if (stripBlend > 0) h = blendTo(h, RUNWAY.height, stripBlend);

  // The supply camp's mesa: a flat disc with a soft rim.
  const campDist = Math.hypot(x - DROP_ZONE.x, z - DROP_ZONE.z);
  if (campDist < 260) {
    const campBlend = Math.max(0, 1 - Math.max(0, campDist - 130) / 130);
    h = blendTo(h, DROP_ZONE.height, campBlend * campBlend);
  }
  return h;
}

terrainHeightAt.isRunway = function (x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z <= RUNWAY.zNear && z >= RUNWAY.zFar;
};

// --- the ring course --------------------------------------------------------
// Eight rings slaloming down the canyon, hung over the river bends.
export const RINGS = (() => {
  const rings = [];
  for (let i = 0; i < 8; i++) {
    const z = 1500 - i * 545;
    const bend = riverCenterX(z);
    const sway = (i % 2 === 0 ? 1 : -1) * (40 + (i * 37) % 70);
    const x = bend + sway;
    const y = terrainHeightAt(x, z) + 62 + (i * 29) % 38;
    rings.push({ x, y, z, radius: 27, index: i });
  }
  return rings;
})();

// --- clouds -------------------------------------------------------------------
export const CLOUDS = (() => {
  const clouds = [];
  for (let i = 0; i < 30; i++) {
    clouds.push({
      x: (hash2(i, 7) - 0.5) * 8000,
      y: 400 + hash2(i, 13) * 190,
      z: (hash2(i, 29) - 0.5) * 9000,
      scale: 95 + hash2(i, 41) * 150,
    });
  }
  return clouds;
})();

// Spawn spots the missions use.
export const SPAWNS = {
  ringRun: { x: riverCenterX(2100), y: 210, z: 2150, heading: 0, speed: 54, throttle: 0.75 },
  canyonDrop: { x: 260, y: 330, z: -350, heading: 0, speed: 56, throttle: 0.75 },
  finalApproach: { x: 6, y: 130, z: 3350, heading: 0, speed: 44, throttle: 0.45 },
};
