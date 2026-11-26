// missions.js — the three sorties and the campaign that strings them
// together. Each sortie owns its objectives, watches the aircraft, keeps
// score and reports what the HUD and the renderer need. The campaign adds
// the totals and the pilot's grades at the end of the day.

import { RINGS, DROP_ZONE, SPAWNS, terrainHeightAt } from './terrain.js';
import { placeAircraft } from './flight-model.js';
import { playRingChime, playDropRelease, playTargetHit, playWarning } from './audio.js';

export const SORTIES = [
  {
    id: 'ring-run',
    title: 'Sortie 1 — Ring Run',
    briefing: 'Eight survey rings hang down Red Mesa Canyon. Thread every one of them, '
      + 'mind the walls, and do not trade the wing for the clock: a clean run beats a fast wreck.',
    goals: ['Fly through all 8 rings', 'Each ring: +150 pts', 'Finish fast and undamaged for the bonus'],
    spawn: SPAWNS.ringRun,
  },
  {
    id: 'canyon-drop',
    title: 'Sortie 2 — Canyon Drop',
    briefing: 'The mesa camp is out of medicine and the road is out entirely. Carry the crate '
      + 'north-west, line up over the target circles and press SPACE to let it fall. '
      + 'Altitude is accuracy: too high and the wind takes it, too low and so does the mesa.',
    goals: ['Drop the crate on the target', 'Bullseye: +600 pts · inner ring: +400 · outer: +250'],
    spawn: SPAWNS.canyonDrop,
  },
  {
    id: 'final-approach',
    title: 'Sortie 3 — Final Approach',
    briefing: 'Bring her home. The strip is straight ahead in the valley: slow to a walk, '
      + 'hold the centreline, and set her down like the runway is made of eggs. '
      + 'Hard, fast or sideways arrivals are scored the way the engineer scores them.',
    goals: ['Touch down on the runway', 'Gentle sink, low speed, on the centreline'],
    spawn: SPAWNS.finalApproach,
  },
];

const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// --- Sortie 1: the ring run ---------------------------------------------------
function createRingRun(plane, events) {
  placeAircraft(plane, SORTIES[0].spawn);
  const rings = RINGS.map((r) => ({ ...r, state: 'waiting' }));
  rings[0].state = 'next';
  let prevZ = plane.pos.z;
  let time = 0, score = 0, done = false, result = null;
  return {
    scene: () => ({ rings, crate: null, showDropZone: false }),
    hud: () => ({
      title: 'SORTIE 1 · RING RUN',
      lines: [`Rings: ${rings.filter((r) => r.state === 'passed').length} / 8`,
              `Next ring: ${Math.max(0, Math.round(prevZ - (rings.find((r) => r.state === 'next')?.z ?? prevZ)))} m ahead`],
      score, clock: fmtClock(time),
    }),
    update(dt) {
      if (done) return;
      time += dt;
      const next = rings.find((r) => r.state === 'next');
      if (next && prevZ > next.z && plane.pos.z <= next.z) {
        const miss = Math.hypot(plane.pos.x - next.x, plane.pos.y - next.y);
        if (miss <= next.radius) {
          next.state = 'passed'; score += 150; playRingChime();
          events.toast('RING ' + (next.index + 1) + ' · +150');
        } else {
          next.state = 'missed'; playWarning();
          events.toast('RING MISSED');
        }
        const following = rings.find((r) => r.state === 'waiting');
        if (following) following.state = 'next';
        else finish();
      }
      prevZ = plane.pos.z;
      if (plane.crashed) finish();
    },
    getResult() { return result; },
  };
  function finish() {
    done = true;
    const passed = rings.filter((r) => r.state === 'passed').length;
    const timeBonus = Math.max(0, 500 - Math.round(time) * 4);
    const cleanBonus = plane.damage === 0 && !plane.crashed ? 200 : 0;
    if (!plane.crashed) score += timeBonus + cleanBonus;
    result = {
      success: !plane.crashed && passed >= 5,
      title: plane.crashed ? 'The canyon keeps her' : 'Ring Run complete',
      lines: [
        `Rings threaded: ${passed} of 8`,
        `Time: ${fmtClock(time)} · time bonus +${plane.crashed ? 0 : timeBonus}`,
        `Airframe damage: ${Math.round(plane.damage)}%${cleanBonus ? ' · clean bonus +200' : ''}`,
      ],
      score,
    };
  }
}

// --- Sortie 2: the canyon drop --------------------------------------------------
function createCanyonDrop(plane, events) {
  placeAircraft(plane, SORTIES[1].spawn);
  let time = 0, score = 0, done = false, result = null;
  let crate = null; // { x, y, z, vx, vy, vz, falling, restTimer }
  let warned = false;
  return {
    scene: () => ({ rings: [], crate, showDropZone: true }),
    hud: () => ({
      title: 'SORTIE 2 · CANYON DROP',
      lines: crate
        ? ['Crate away — watch it fall']
        : [`Target: ${Math.round(Math.hypot(plane.pos.x - DROP_ZONE.x, plane.pos.z - DROP_ZONE.z))} m · SPACE to drop`],
      score, clock: fmtClock(time),
    }),
    onDrop() {
      if (crate || done) return;
      crate = {
        x: plane.pos.x, y: plane.pos.y - 4, z: plane.pos.z,
        vx: Math.sin(plane.heading) * plane.speed * 0.92,
        vy: plane.verticalSpeed - 1,
        vz: -Math.cos(plane.heading) * plane.speed * 0.92,
        falling: true, restTimer: 0,
      };
      playDropRelease();
      events.toast('CRATE AWAY');
    },
    update(dt) {
      if (done) return;
      time += dt;
      if (!crate && !warned && plane.fuel < 30) { warned = true; playWarning(); }
      if (crate && crate.falling) {
        crate.vy = Math.max(crate.vy - 9.8 * dt, -10.5); // parachute caps the fall
        crate.vx *= (1 - 0.25 * dt); crate.vz *= (1 - 0.25 * dt);
        crate.x += crate.vx * dt; crate.y += crate.vy * dt; crate.z += crate.vz * dt;
        const ground = terrainHeightAt(crate.x, crate.z) + 2;
        if (crate.y <= ground) {
          crate.y = ground; crate.falling = false;
          const miss = Math.hypot(crate.x - DROP_ZONE.x, crate.z - DROP_ZONE.z);
          if (miss <= 12) { score = 600; events.toast('BULLSEYE · +600'); playTargetHit(); }
          else if (miss <= 34) { score = 400; events.toast('INNER RING · +400'); playTargetHit(); }
          else if (miss <= DROP_ZONE.radius) { score = 250; events.toast('ON THE MESA · +250'); playTargetHit(); }
          else if (miss <= 300) { score = 60; events.toast('ON THE MESA, OFF TARGET · +60'); }
          else { score = 0; events.toast('CRATE LOST IN THE CANYON'); playWarning(); }
        }
      }
      if (crate && !crate.falling) {
        crate.restTimer += dt;
        if (crate.restTimer > 1.4) finish();
      }
      if (plane.crashed) finish();
    },
    getResult() { return result; },
  };
  function finish() {
    done = true;
    result = {
      success: !plane.crashed && score >= 250,
      title: plane.crashed ? 'Down in the canyon' : 'Drop complete',
      lines: [
        `Crate score: +${score}`,
        `Flight time: ${fmtClock(time)}`,
        `Airframe damage: ${Math.round(plane.damage)}%`,
      ],
      score,
    };
  }
}

// --- Sortie 3: the final approach ------------------------------------------------
function createFinalApproach(plane, events) {
  placeAircraft(plane, SORTIES[2].spawn);
  let time = 0, done = false, result = null;
  let wasAirborne = true;
  return {
    scene: () => ({ rings: [], crate: null, showDropZone: false }),
    hud: () => ({
      title: 'SORTIE 3 · FINAL APPROACH',
      lines: [`Runway: ${Math.max(0, Math.round(plane.pos.z - 2150))} m ahead`,
              plane.speed * 1.944 > 90 ? 'Slow down — she floats fast' : 'Aim: slow, centred, gentle'],
      score: 0, clock: fmtClock(time),
    }),
    update(dt) {
      if (done) return;
      time += dt;
      if (wasAirborne && (plane.landed || plane.crashed)) finish();
      wasAirborne = plane.airborne;
    },
    getResult() { return result; },
  };
  function finish() {
    done = true;
    if (plane.crashed) {
      result = { success: false, title: 'A bent aeroplane', lines: ['The strip was right there.', 'The engineer is told nothing.'], score: 0 };
      return;
    }
    if (plane.offField) {
      result = { success: true, title: 'Down, but in the dirt', lines: ['Off-field arrival: she is intact, the schedule is not.', 'Partial credit for walking away.'], score: 120 };
      return;
    }
    const sink = Math.abs(plane.verticalSpeed);
    const knots = plane.speed * 1.944;
    const centre = Math.abs(plane.pos.x);
    let score = 500;
    const lines = [];
    if (sink <= 1.6) { score += 200; lines.push('Touchdown: greased it (+200)'); }
    else if (sink <= 3.2) { score += 110; lines.push('Touchdown: firm and fair (+110)'); }
    else { score += 30; lines.push('Touchdown: the passengers felt that (+30)'); }
    if (knots <= 66) { score += 150; lines.push('Speed: a walking pace (+150)'); }
    else if (knots <= 90) { score += 70; lines.push('Speed: brisk (+70)'); }
    else lines.push('Speed: far too hot (+0)');
    if (centre <= 5) { score += 100; lines.push('Centreline: on the paint (+100)'); }
    else if (centre <= 15) { score += 50; lines.push('Centreline: near enough (+50)'); }
    else lines.push('Centreline: somewhere on the strip (+0)');
    if (plane.damage > 0) { score -= 60; lines.push(`Arrival damage: ${Math.round(plane.damage)}% (−60)`); }
    result = { success: true, title: 'Home for tea', lines, score };
  }
}

const FACTORIES = [createRingRun, createCanyonDrop, createFinalApproach];

export function createSortie(index, plane, events) {
  const inner = FACTORIES[index](plane, events);
  return {
    scene: inner.scene,
    hud: inner.hud,
    update: inner.update,
    onDrop: inner.onDrop ?? (() => {}),
    get done() { return inner.getResult() !== null; },
    get result() { return inner.getResult(); },
  };
}

export function gradeFor(score, max) {
  const ratio = max > 0 ? score / max : 0;
  if (ratio >= 0.9) return 'S';
  if (ratio >= 0.72) return 'A';
  if (ratio >= 0.5) return 'B';
  if (ratio >= 0.28) return 'C';
  return 'D';
}

export const SORTIE_MAX = [1900, 600, 950];
