// main.js — boot, input, the game loop and the screens. Owns the canvas,
// the keyboard, the campaign flow (title → briefing → flying → debrief)
// and the staged ?shot= scenes the screenshots are taken from. The world,
// the physics and the sorties live in their own modules; this file only
// conducts them.

import { createAircraft, placeAircraft, stepAircraft } from './flight-model.js';
import { terrainHeightAt, riverCenterX, RINGS, SPAWNS } from './terrain.js';
import { drawWorld } from './render-world.js';
import { drawAircraft, drawCockpit, drawHud } from './aircraft.js';
import { SORTIES, createSortie, gradeFor, SORTIE_MAX } from './missions.js';
import {
  initAudio, setEngineSound, toggleMute,
  playSuccessJingle, playCrashThud,
} from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const els = {
  title: document.getElementById('title-screen'),
  briefing: document.getElementById('briefing-screen'),
  briefingTitle: document.getElementById('briefing-title'),
  briefingText: document.getElementById('briefing-text'),
  briefingGoals: document.getElementById('briefing-goals'),
  debrief: document.getElementById('debrief-screen'),
  debriefKicker: document.getElementById('debrief-kicker'),
  debriefTitle: document.getElementById('debrief-title'),
  debriefLines: document.getElementById('debrief-lines'),
  debriefScore: document.getElementById('debrief-score'),
  debriefPrompt: document.getElementById('debrief-prompt'),
  pause: document.getElementById('pause-note'),
  toast: document.getElementById('toast'),
};

let W = 1280, H = 800;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W; canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

// --- input ----------------------------------------------------------------------
const keys = new Set();
let toastTimer = 0;
const events = {
  toast(text, ms = 1500) {
    els.toast.textContent = text;
    els.toast.classList.remove('hidden');
    toastTimer = ms / 1000;
  },
};

let screen = 'title'; // title | briefing | flying | debrief
let paused = false;
let sortieIndex = 0;
let sortie = null;
let campaign = [];
let endTimer = -1;
let crashPlayed = false;

const plane = createAircraft();
placeAircraft(plane, SPAWNS.ringRun);

function pilotInput() {
  return {
    pitch: (keys.has('ArrowUp') ? 1 : 0) + (keys.has('ArrowDown') ? -1 : 0),
    roll: (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
        + (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0),
    throttleDelta: (keys.has('KeyW') ? 1 : 0) + (keys.has('KeyS') ? -1 : 0),
  };
}

// The title screen's ghost pilot: steers down the river so the canyon
// scrolls past behind the menu.
function autopilotInput() {
  const aheadZ = plane.pos.z - 520;
  const targetX = riverCenterX(aheadZ);
  const targetY = terrainHeightAt(targetX, aheadZ) + 105;
  const desired = Math.atan2(targetX - plane.pos.x, -(aheadZ - plane.pos.z));
  let err = desired - plane.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  return {
    pitch: Math.max(-0.7, Math.min(0.9, (targetY - plane.pos.y) * 0.006)),
    roll: Math.max(-1, Math.min(1, err * 1.6)),
    throttleDelta: plane.throttle < 0.68 ? 0.4 : plane.throttle > 0.74 ? -0.4 : 0,
  };
}

function showOnly(el) {
  for (const e of [els.title, els.briefing, els.debrief]) e.classList.add('hidden');
  if (el) el.classList.remove('hidden');
}

function setActionVisible(v) {
  const b = document.getElementById('btn-action');
  if (b) b.style.visibility = v ? 'visible' : 'hidden';
}

function openBriefing() {
  setActionVisible(true);
  const s = SORTIES[sortieIndex];
  els.briefingTitle.textContent = s.title;
  els.briefingText.textContent = s.briefing;
  els.briefingGoals.innerHTML = s.goals.map((g) => `<li>· ${g}</li>`).join('');
  showOnly(els.briefing);
  screen = 'briefing';
}

function startSortie() {
  plane.fuel = 100;
  plane.damage = 0;
  plane.offField = false;
  sortie = createSortie(sortieIndex, plane, events);
  setActionVisible(false);
  endTimer = -1;
  crashPlayed = false;
  paused = false;
  els.pause.classList.add('hidden');
  showOnly(null);
  screen = 'flying';
}

function openDebrief() {
  setActionVisible(true);
  const result = sortie.result;
  campaign[sortieIndex] = result.score;
  els.debriefKicker.textContent = 'Sortie debrief';
  els.debriefTitle.textContent = result.title;
  els.debriefLines.innerHTML = result.lines.map((l) => `<li>${l}</li>`).join('');
  els.debriefScore.textContent =
    `Sortie score: ${result.score} pts · Grade ${gradeFor(result.score, SORTIE_MAX[sortieIndex])}`;
  els.debriefPrompt.innerHTML = sortieIndex < 2
    ? 'Press <b>ENTER</b> for the next sortie'
    : 'Press <b>ENTER</b> for the day\'s tally';
  showOnly(els.debrief);
  screen = 'debrief';
  if (result.success) playSuccessJingle();
}

function openCampaignEnd() {
  setActionVisible(true);
  const total = campaign.reduce((a, b) => a + (b ?? 0), 0);
  const max = SORTIE_MAX.reduce((a, b) => a + b, 0);
  els.debriefKicker.textContent = 'End of the flying day';
  els.debriefTitle.textContent = 'The Canyon Courier rests';
  els.debriefLines.innerHTML = SORTIES.map((s, i) =>
    `<li>${s.title}: ${campaign[i] ?? 0} pts · Grade ${gradeFor(campaign[i] ?? 0, SORTIE_MAX[i])}</li>`).join('');
  els.debriefScore.textContent = `Campaign total: ${total} of ${max} pts · Overall grade ${gradeFor(total, max)}`;
  els.debriefPrompt.innerHTML = 'Press <b>ENTER</b> to fly the day again';
  showOnly(els.debrief);
  screen = 'campaignEnd';
}

// One advance action for the menu screens, shared by the Enter key, a tap
// on the panel itself and the touch ENTER button.
function advanceScreen() {
  if (screen === 'title') { sortieIndex = 0; campaign = []; openBriefing(); }
  else if (screen === 'briefing') startSortie();
  else if (screen === 'debrief') {
    if (sortieIndex < 2) { sortieIndex++; openBriefing(); }
    else openCampaignEnd();
  } else if (screen === 'campaignEnd') {
    campaign = []; sortieIndex = 0;
    placeAircraft(plane, SPAWNS.ringRun);
    showOnly(els.title);
    screen = 'title';
  }
}

window.addEventListener('keydown', (e) => {
  initAudio();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyM') events.toast(toggleMute() ? 'SOUND OFF' : 'SOUND ON', 800);
  if (e.code === 'Enter') advanceScreen();
  else if (screen === 'flying') {
    if (e.code === 'Space') sortie?.onDrop();
    if (e.code === 'KeyP') {
      paused = !paused;
      els.pause.classList.toggle('hidden', !paused);
    }
    if (e.code === 'KeyR') startSortie();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('pointerdown', initAudio);

// --- touch controls -------------------------------------------------------------
// On a phone there is no keyboard, so the title's "press ENTER" is a dead
// end and a long press just selects text. These buttons feed the same key
// set the keyboard uses, and the menu panels advance on a tap.
function bindHold(id, code) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (e) => { e.preventDefault(); initAudio(); keys.add(code); };
  const off = (e) => { e.preventDefault(); keys.delete(code); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindHold('btn-bank-left', 'ArrowLeft');
bindHold('btn-bank-right', 'ArrowRight');
bindHold('btn-pitch-up', 'ArrowUp');
bindHold('btn-pitch-down', 'ArrowDown');
bindHold('btn-thr-up', 'KeyW');
bindHold('btn-thr-dn', 'KeyS');
document.getElementById('btn-drop')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); initAudio();
  if (screen === 'flying') sortie?.onDrop();
});
document.getElementById('btn-action')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); initAudio(); advanceScreen();
});
for (const panel of [els.title, els.briefing, els.debrief]) {
  panel.addEventListener('pointerdown', () => { initAudio(); advanceScreen(); });
}
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
  document.getElementById('touch-controls')?.classList.remove('hidden');
  const startPrompt = document.getElementById('start-prompt');
  if (startPrompt) startPrompt.innerHTML = 'Tap <b>ENTER</b> (or tap here) to brief the first sortie';
  const briefingPrompt = document.getElementById('briefing-prompt');
  if (briefingPrompt) briefingPrompt.innerHTML = 'Tap <b>ENTER</b> to start the engine';
  const controlsLine = document.getElementById('controls-line');
  if (controlsLine) controlsLine.textContent = '◀ ▶ bank · ▲ ▼ pitch · THR throttle · DROP drops the crate';
}

// --- staged scenes for the screenshots (?shot=cover|approach|drop|debrief) -------
const shotParam = new URLSearchParams(location.search).get('shot');
let shotScene = null;
function setupShot(name) {
  showOnly(null);
  screen = 'shot';
  if (name === 'cover') {
    placeAircraft(plane, { x: RINGS[2].x - 58, y: RINGS[2].y + 17, z: RINGS[2].z + 300, heading: 0.13, speed: 57, throttle: 0.78 });
    plane.roll = 0.3; plane.pitch = 0.02;
    const rings = RINGS.map((r, i) => ({ ...r, state: i < 2 ? 'passed' : i === 2 ? 'next' : 'waiting' }));
    shotScene = {
      scene: { rings, crate: null, showDropZone: false },
      hud: { title: 'SORTIE 1 · RING RUN', lines: ['Rings: 2 / 8', 'Next ring: 300 m ahead'], score: 300, clock: '0:47' },
    };
  } else if (name === 'approach') {
    placeAircraft(plane, { x: 4, y: 56, z: 2845, heading: 0, speed: 36, throttle: 0.33 });
    plane.pitch = -0.04;
    shotScene = {
      scene: { rings: [], crate: null, showDropZone: false },
      hud: { title: 'SORTIE 3 · FINAL APPROACH', lines: ['Runway: 695 m ahead', 'Aim: slow, centred, gentle'], score: 0, clock: '0:38' },
    };
  } else if (name === 'drop') {
    placeAircraft(plane, { x: -430, y: 305, z: -950, heading: -0.33, speed: 55, throttle: 0.72 });
    plane.roll = -0.3;
    shotScene = {
      scene: {
        rings: [], showDropZone: true,
        crate: { x: -585, y: 262, z: -1160, falling: true },
      },
      hud: { title: 'SORTIE 2 · CANYON DROP', lines: ['Crate away — watch it fall'], score: 0, clock: '1:12' },
    };
  } else if (name === 'debrief') {
    placeAircraft(plane, { x: 2, y: 14.2, z: 2210, heading: 0, speed: 0, throttle: 0 });
    plane.landed = true;
    campaign = [1450, 600, 920];
    shotScene = { scene: { rings: [], crate: null, showDropZone: false }, hud: null };
    openCampaignEnd();
    screen = 'shot';
  }
}
if (shotParam) setupShot(shotParam);

// --- the loop ----------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const time = now / 1000;
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) els.toast.classList.add('hidden'); }

  if (screen === 'shot') {
    plane.propSpin += dt * 9;
    drawWorld(ctx, W, H, plane, shotScene.scene, time);
    drawAircraft(ctx, W, H, plane, time);
    if (shotScene.hud) { drawCockpit(ctx, W, H, plane, time); drawHud(ctx, W, H, plane, shotScene.hud, time); }
    return;
  }

  if (screen === 'title') {
    stepAircraft(plane, autopilotInput(), dt, terrainHeightAt);
    if (plane.crashed || plane.landed) placeAircraft(plane, SPAWNS.ringRun);
    drawWorld(ctx, W, H, plane, { rings: [], crate: null, showDropZone: false }, time);
    drawAircraft(ctx, W, H, plane, time);
    setEngineSound(0.4, plane.speed, false);
    return;
  }

  if (screen === 'flying' && sortie) {
    if (!paused) {
      stepAircraft(plane, pilotInput(), dt, terrainHeightAt);
      sortie.update(dt);
      if (plane.crashed && !crashPlayed) { crashPlayed = true; playCrashThud(); events.toast('CRASHED', 2200); }
      if (sortie.done && endTimer < 0) endTimer = 1.6;
      if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0) { openDebrief(); } }
    }
    const scene = sortie.scene();
    drawWorld(ctx, W, H, plane, scene, time);
    drawAircraft(ctx, W, H, plane, time);
    drawCockpit(ctx, W, H, plane, time);
    drawHud(ctx, W, H, plane, sortie.hud(), time);
    setEngineSound(plane.throttle, plane.speed, true);
    return;
  }

  // Briefing / debrief / campaign end: keep the world turning slowly behind.
  drawWorld(ctx, W, H, plane, sortie ? sortie.scene() : { rings: [], crate: null, showDropZone: false }, time);
  drawAircraft(ctx, W, H, plane, time);
  setEngineSound(0, 0, false);
}
requestAnimationFrame(frame);
