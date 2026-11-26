// audio.js — every sound is synthesized with WebAudio: a piston engine that
// follows the throttle, wind that follows the airspeed, and small chimes for
// rings, cargo and outcomes. No audio files, so the game stays self-contained.
// The context opens on the first user gesture, as browsers require.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let windSource = null;
let windGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Engine: a low sawtooth through a muffling filter.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 58;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(master);
  engineOsc.start();

  // Wind: looped white noise through a band-pass.
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  windSource = ctx.createBufferSource();
  windSource.buffer = noiseBuffer;
  windSource.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 640;
  windFilter.Q.value = 0.6;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSource.connect(windFilter).connect(windGain).connect(master);
  windSource.start();
}

export function setEngineSound(throttle, speed, running) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = running ? 52 + throttle * 52 + speed * 0.22 : 30;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
  engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.075 : 0.012, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.16, speed * speed * 0.000028), t, 0.15);
}

function tone(freq, at, dur, type = 'sine', gain = 0.16) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const start = ctx.currentTime + at;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(g).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

export function playRingChime() { tone(880, 0, 0.16); tone(1318, 0.07, 0.24); }
export function playDropRelease() { tone(220, 0, 0.12, 'triangle', 0.2); tone(147, 0.06, 0.2, 'triangle', 0.18); }
export function playTargetHit() { tone(523, 0, 0.14); tone(659, 0.09, 0.14); tone(784, 0.18, 0.3); }
export function playWarning() { tone(196, 0, 0.14, 'square', 0.07); tone(196, 0.2, 0.14, 'square', 0.07); }
export function playSuccessJingle() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.34, 'triangle', 0.16)); }
export function playCrashThud() {
  if (!ctx) return;
  tone(64, 0, 0.5, 'sine', 0.4);
  tone(41, 0.05, 0.7, 'sine', 0.34);
}

export function toggleMute() {
  muted = !muted;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.03);
  return muted;
}
