// flight-model.js — the aeroplane as numbers: state, inputs and one physics
// step. No DOM, no drawing; render-world.js and aircraft.js read what this
// module writes. The model is an arcade flight model with honest edges:
// lift fades into a stall, dives build speed, banks turn the nose, throttle
// burns fuel, and the ground always wins an argument.

export const STALL_SPEED = 26;      // m/s: below this the wing stops helping
export const MAX_SPEED = 96;        // m/s, drag-limited at full throttle
export const TAKEOFF_SPEED = 30;    // m/s: she rotates a little above this
const GROUND_CLEARANCE = 2.2;       // metres from terrain to the belly

export function createAircraft() {
  return {
    pos: { x: 0, y: 200, z: 1500 }, // metres; x east, y up, z south
    heading: 0,                     // radians, 0 = north, clockwise from above
    pitch: 0,                       // radians, nose up positive
    roll: 0,                        // radians, right wing down positive
    speed: 52,                      // m/s along the flight path
    verticalSpeed: 0,               // m/s, filled by stepAircraft
    throttle: 0.72,                 // 0..1
    fuel: 100,                      // percent of a tank
    damage: 0,                      // percent; 100 is a wreck
    stalled: false,
    airborne: true,
    crashed: false,
    landed: false,
    gearDown: true,
    propSpin: 0,                    // radians of prop rotation, for the blur
    buffet: 0,                      // 0..1 shake from stall or damage
  };
}

export function placeAircraft(plane, spot) {
  plane.pos.x = spot.x;
  plane.pos.y = spot.y;
  plane.pos.z = spot.z;
  plane.heading = spot.heading ?? 0;
  plane.pitch = spot.pitch ?? 0;
  plane.roll = 0;
  plane.speed = spot.speed ?? 52;
  plane.throttle = spot.throttle ?? 0.72;
  plane.verticalSpeed = 0;
  plane.stalled = false;
  plane.crashed = false;
  plane.landed = false;
  plane.airborne = (spot.speed ?? 52) > 1;
  plane.buffet = 0;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { pitch: -1..1 (up = climb), roll: -1..1, throttleDelta: -1..1 }
export function stepAircraft(plane, input, dt, terrainHeightAt) {
  if (plane.crashed || plane.landed) {
    plane.propSpin += dt * plane.throttle * 4;
    return;
  }

  // Controls: pitch and bank ease toward what the pilot asks for, so the
  // plane answers at every speed but never snaps.
  const targetPitch = input.pitch * 0.38;
  const targetRoll = input.roll * 1.05;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.2);
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 2.6);

  // Throttle lever and fuel burn: a heavy hand empties the tank.
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const burn = (0.16 + plane.throttle * 0.85) * dt * 0.42;
  plane.fuel = Math.max(0, plane.fuel - burn);
  const engineOut = plane.fuel <= 0;
  const power = engineOut ? 0 : plane.throttle;

  // Speed: thrust against drag, gravity trading height for knots.
  const thrust = power * 11.5;
  const drag = 2.1 + 0.00135 * plane.speed * plane.speed + Math.abs(plane.roll) * 1.4;
  const gravityTrade = -9.4 * Math.sin(plane.pitch);
  plane.speed = clamp(plane.speed + (thrust - drag + gravityTrade) * dt, 0, MAX_SPEED);

  // Turning: banked lift swings the nose; a stalled wing barely turns.
  plane.stalled = plane.speed < STALL_SPEED && plane.airborne;
  const turnAuthority = plane.stalled ? 0.25 : 1;
  const turnRate = (9.8 * Math.tan(plane.roll) / Math.max(plane.speed, 14)) * turnAuthority;
  plane.heading += turnRate * dt;

  // Vertical: the flight path follows the nose, minus the stall sink.
  let pathPitch = plane.pitch;
  if (plane.stalled) pathPitch -= 0.16 + (STALL_SPEED - plane.speed) * 0.008;
  plane.verticalSpeed = plane.speed * Math.sin(pathPitch);
  plane.buffet = plane.stalled ? clamp((STALL_SPEED - plane.speed) / STALL_SPEED, 0.2, 1) : 0;

  // Advance along the flight path.
  const forwardX = Math.sin(plane.heading) * Math.cos(plane.pitch);
  const forwardZ = -Math.cos(plane.heading) * Math.cos(plane.pitch);
  plane.pos.x += forwardX * plane.speed * dt;
  plane.pos.y += plane.verticalSpeed * dt;
  plane.pos.z += forwardZ * plane.speed * dt;
  plane.pos.x = clamp(plane.pos.x, -5800, 5800);
  plane.pos.z = clamp(plane.pos.z, -5800, 5800);
  plane.pos.y = Math.min(plane.pos.y, 1400);
  plane.propSpin += dt * (2 + power * 46 + plane.speed * 0.12);

  resolveGroundContact(plane, terrainHeightAt);
}

function resolveGroundContact(plane, terrainHeightAt) {
  const ground = terrainHeightAt(plane.pos.x, plane.pos.z);
  const floor = ground + GROUND_CLEARANCE;
  if (plane.pos.y > floor) {
    plane.airborne = true;
    return;
  }
  plane.pos.y = floor;
  const onRunway = terrainHeightAt.isRunway
    ? terrainHeightAt.isRunway(plane.pos.x, plane.pos.z)
    : false;
  const sink = -plane.verticalSpeed;
  const slopeHit = !onRunway;

  if (onRunway && sink <= 3.2 && plane.speed <= 46 && plane.speed >= 12) {
    // A real landing: roll out and stop.
    plane.landed = true;
    plane.airborne = false;
    plane.pitch = 0;
    plane.roll = 0;
    return;
  }
  if (onRunway && sink <= 5 && plane.speed <= 58) {
    // Firm arrival: she survives it, the engineer does not forgive it.
    plane.damage = Math.min(100, plane.damage + 18);
    plane.verticalSpeed = Math.abs(plane.verticalSpeed) * 0.25;
    plane.pitch = Math.max(plane.pitch, 0.02);
    plane.buffet = 0.7;
    return;
  }
  if (slopeHit && plane.speed < 20 && sink < 4) {
    // A slow belly-flop on flat valley floor: bent, not broken.
    plane.damage = Math.min(100, plane.damage + 30);
    plane.crashed = plane.damage >= 100;
    plane.airborne = false;
    if (!plane.crashed) { plane.landed = true; plane.offField = true; }
    return;
  }
  // Everything else is a crash, scaled by how fast and how steep.
  plane.damage = 100;
  plane.crashed = true;
  plane.airborne = false;
}

// Numbers the HUD prints, in the units pilots actually read.
export function flightReadouts(plane) {
  return {
    altitudeFeet: Math.round(plane.pos.y * 3.281),
    speedKnots: Math.round(plane.speed * 1.944),
    headingDegrees: ((Math.round(plane.heading * 180 / Math.PI) % 360) + 360) % 360,
    verticalFpm: Math.round(plane.verticalSpeed * 196.85),
    throttlePercent: Math.round(plane.throttle * 100),
  };
}
