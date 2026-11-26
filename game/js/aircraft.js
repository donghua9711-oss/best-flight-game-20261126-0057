// aircraft.js — the aeroplane and everything bolted to it that the pilot
// sees: the chase-view bush plane (fuselage, wing, struts, spinning prop,
// navigation lights, damage smoke) and the lit cockpit: four round gauges,
// a throttle quadrant, warning lamps, a compass tape and the mission HUD.
// All of it is drawn on the canvas so a screenshot shows a flown aeroplane,
// instruments included.

import { flightReadouts, STALL_SPEED } from './flight-model.js';

const CREAM = '#f2e3c2';
const ORANGE = '#e86a1e';
const DARK = '#241a12';

// --- the plane -----------------------------------------------------------------
export function drawAircraft(ctx, width, height, plane, time) {
  const buffetX = plane.buffet > 0 ? Math.sin(time * 71) * 5 * plane.buffet : 0;
  const buffetY = plane.buffet > 0 ? Math.cos(time * 83) * 4 * plane.buffet : 0;
  const cx = width / 2 + buffetX;
  const cy = height * 0.545 + buffetY - plane.pitch * height * 0.05;
  const span = Math.min(width * 0.36, 400);
  const unit = span / 100; // the plane is drawn in a 100-unit wingspan space

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.62);
  ctx.scale(unit, unit);
  // Rear-quarter chase view: the tail is nearest the camera (low and wide in
  // the frame), the nose far and small. Everything is foreshortened — the
  // fuselage is drawn short, the wing long, the prop a small disc on top.

  // Fuselage: a short, tapered body from the small nose (top) swelling to
  // the tail cone (bottom, nearest the camera).
  const bodyGrad = ctx.createLinearGradient(0, -20, 0, 30);
  bodyGrad.addColorStop(0, '#cbb184');
  bodyGrad.addColorStop(0.45, CREAM);
  bodyGrad.addColorStop(1, '#a8895a');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-2.6, -19);
  ctx.lineTo(2.6, -19);
  ctx.lineTo(4.6, -2);
  ctx.lineTo(6.4, 16);
  ctx.lineTo(5.2, 29);
  ctx.lineTo(-5.2, 29);
  ctx.lineTo(-6.4, 16);
  ctx.lineTo(-4.6, -2);
  ctx.closePath(); ctx.fill();
  // Cheatline stripe sweeping the tail cone.
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(-6.2, 14); ctx.lineTo(6.2, 14); ctx.lineTo(5.4, 21); ctx.lineTo(-5.4, 21);
  ctx.closePath(); ctx.fill();

  // Tail feathers at the bottom: the stabilizer wide and close, the fin
  // rising from the tail cone toward the wing.
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(-23, 24); ctx.lineTo(23, 24); ctx.lineTo(18.5, 29.5); ctx.lineTo(-18.5, 29.5);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2.8, 27); ctx.lineTo(0, 8); ctx.lineTo(2.8, 27); ctx.lineTo(0, 29.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff2d8';
  ctx.font = '700 3.9px Verdana';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-1', 0, 27.8);

  // Main wing across the middle, tips lifting with dihedral.
  const wingGrad = ctx.createLinearGradient(0, -10, 0, 2);
  wingGrad.addColorStop(0, '#f4e7c6');
  wingGrad.addColorStop(1, '#d9bd8a');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-50, -3.5); ctx.lineTo(-9, -8.5); ctx.lineTo(9, -8.5); ctx.lineTo(50, -3.5);
  ctx.lineTo(50, 1.5); ctx.lineTo(9, -3.5); ctx.lineTo(-9, -3.5); ctx.lineTo(-50, 1.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = ORANGE;
  ctx.fillRect(-50, -3.5, 7.5, 5); ctx.fillRect(42.5, -3.5, 7.5, 5);
  // Wing struts angling down to the lower fuselage.
  ctx.strokeStyle = 'rgba(90,64,32,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-25, -1); ctx.lineTo(-5.4, 17);
  ctx.moveTo(25, -1); ctx.lineTo(5.4, 17);
  ctx.stroke();

  // Canopy: a glasshouse hump just ahead of the wing, seen from behind.
  const glass = ctx.createLinearGradient(0, -17, 0, -7);
  glass.addColorStop(0, '#cfeef8');
  glass.addColorStop(1, '#3f7189');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-3.6, -8);
  ctx.quadraticCurveTo(-3.8, -16.5, 0, -17);
  ctx.quadraticCurveTo(3.8, -16.5, 3.6, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,52,28,0.7)';
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(0, -16.8); ctx.lineTo(0, -8.4); ctx.stroke();

  // Fixed gear: legs splaying from the belly, spatted wheels.
  ctx.strokeStyle = '#6b532f'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4.4, 18); ctx.lineTo(-10.5, 27);
  ctx.moveTo(4.4, 18); ctx.lineTo(10.5, 27);
  ctx.stroke();
  ctx.fillStyle = '#2c2320';
  ctx.beginPath(); ctx.ellipse(-11.5, 29, 2.7, 3.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(11.5, 29, 2.7, 3.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath(); ctx.ellipse(-11.5, 27.8, 2.7, 1.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(11.5, 27.8, 2.7, 1.9, 0, 0, Math.PI * 2); ctx.fill();

  // Propeller at the far nose: a small blurred disc, mostly edge-on.
  ctx.save();
  ctx.translate(0, -20.5);
  ctx.fillStyle = 'rgba(230,225,210,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 11.5, 2.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(plane.propSpin) * 0.9);
  ctx.fillStyle = 'rgba(60,50,40,0.55)';
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 0.95, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#3a3230';
  ctx.beginPath(); ctx.ellipse(0, -20.5, 1.9, 1.4, 0, 0, Math.PI * 2); ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  ctx.fillStyle = '#ff4444';
  ctx.beginPath(); ctx.arc(-49.6, -1, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#39e75f';
  ctx.beginPath(); ctx.arc(49.6, -1, 1.15, 0, Math.PI * 2); ctx.fill();
  if (Math.sin(time * 4.2) > 0.86) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 28.5, 1.5, 0, Math.PI * 2); ctx.fill();
  }

  // Damage smoke: grey puffs boiling off the cowling, trailing back past
  // the tail toward the camera.
  if (plane.damage > 45) {
    for (let i = 0; i < 5; i++) {
      const age = (time * 1.4 + i * 0.37) % 1;
      const px = Math.sin(i * 7.3 + time) * 3.4 * age;
      const py = -16 + age * 46;
      ctx.fillStyle = `rgba(52,48,46,${0.34 * (1 - age)})`;
      ctx.beginPath(); ctx.arc(px, py, 2 + age * 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// --- cockpit instruments ----------------------------------------------------------
function gaugeShell(ctx, cx, cy, r, label) {
  ctx.fillStyle = '#141210';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6f45'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#cdb287';
  ctx.font = `700 ${Math.max(7.5, r * 0.185)}px Verdana`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.70);
}

function needle(ctx, cx, cy, r, angle, color = '#ffb35c') {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.8, cy + Math.sin(angle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();
}

function arcTicks(ctx, cx, cy, r, from, to, count) {
  ctx.strokeStyle = '#e8dfc8';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= count; i++) {
    const a = from + (to - from) * (i / count);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
}

function drawSpeedGauge(ctx, cx, cy, r, knots) {
  gaugeShell(ctx, cx, cy, r, 'AIRSPEED');
  arcTicks(ctx, cx, cy, r, Math.PI * 0.75, Math.PI * 2.25, 10);
  // The stall band, painted red where the wing gives up.
  ctx.strokeStyle = '#d63c2a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, Math.PI * 0.75, Math.PI * 0.75 + (50 / 200) * Math.PI * 1.5); ctx.stroke();
  const a = Math.PI * 0.75 + (Math.min(knots, 200) / 200) * Math.PI * 1.5;
  needle(ctx, cx, cy, r, a);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.max(9, r * 0.3)}px Verdana`;
  ctx.fillText(String(knots), cx, cy + r * 0.42);
}

function drawHorizonGauge(ctx, cx, cy, r, plane) {
  gaugeShell(ctx, cx, cy, r, 'HORIZON');
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#5b93b8';
  ctx.fillRect(-r, -r + pitchPx - r * 0.001, r * 2, r);
  ctx.fillStyle = '#7a5a30';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  // The fixed aircraft symbol.
  ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.5, cy); ctx.lineTo(cx - r * 0.14, cy); ctx.lineTo(cx, cy + r * 0.1);
  ctx.lineTo(cx + r * 0.14, cy); ctx.lineTo(cx + r * 0.5, cy);
  ctx.stroke();
}

function drawAltimeterGauge(ctx, cx, cy, r, feet) {
  gaugeShell(ctx, cx, cy, r, 'ALTIMETER');
  arcTicks(ctx, cx, cy, r, -Math.PI / 2, Math.PI * 1.5, 10);
  const a = -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2;
  needle(ctx, cx, cy, r, a, '#e8dfc8');
  const a2 = -Math.PI / 2 + ((feet % 10000) / 10000) * Math.PI * 2;
  needle(ctx, cx, cy, r * 0.62, a2, '#ffb35c');
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.max(9, r * 0.3)}px Verdana`;
  ctx.fillText(String(feet), cx, cy + r * 0.42);
}

function drawFuelGauge(ctx, cx, cy, r, fuel) {
  gaugeShell(ctx, cx, cy, r, 'FUEL');
  ctx.strokeStyle = '#d63c2a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, Math.PI * 0.8, Math.PI * 1.05); ctx.stroke();
  arcTicks(ctx, cx, cy, r, Math.PI * 0.8, Math.PI * 2.2, 4);
  const a = Math.PI * 0.8 + (fuel / 100) * Math.PI * 1.4;
  needle(ctx, cx, cy, r, a, fuel < 25 ? '#ff5a3c' : '#ffb35c');
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.max(9, r * 0.3)}px Verdana`;
  ctx.fillText(`${Math.round(fuel)}%`, cx, cy + r * 0.42);
}

function warningLamp(ctx, x, y, w, h, label, on, color, time) {
  const lit = on && (color !== '#ff3b26' || Math.sin(time * 9) > -0.25);
  ctx.fillStyle = lit ? color : 'rgba(70,58,44,0.6)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = lit ? '#1d1206' : '#9a8a70';
  ctx.font = `700 ${h * 0.52}px Verdana`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h * 0.72);
}

export function drawCockpit(ctx, width, height, plane, time) {
  const panelH = Math.max(104, height * 0.205);
  const top = height - panelH;
  const grad = ctx.createLinearGradient(0, top, 0, height);
  grad.addColorStop(0, '#3a2a1a');
  grad.addColorStop(0.12, '#241a12');
  grad.addColorStop(1, '#17100a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, width, panelH);
  ctx.fillStyle = '#0f0b07';
  ctx.fillRect(0, top, width, 3);

  const readouts = flightReadouts(plane);
  const r = Math.min(panelH * 0.335, width * 0.052);
  const cy = top + panelH * 0.52;
  // On narrow (phone) screens the throttle quadrant owns the right edge,
  // so the gauge cluster centres in the space left of it.
  const cx0 = width < 760 ? (width - 118) / 2 : width / 2;
  const gap = r * 2.5;
  drawSpeedGauge(ctx, cx0 - gap * 1.5, cy, r, readouts.speedKnots);
  drawHorizonGauge(ctx, cx0 - gap * 0.5, cy, r, plane);
  drawAltimeterGauge(ctx, cx0 + gap * 0.5, cy, r, readouts.altitudeFeet);
  drawFuelGauge(ctx, cx0 + gap * 1.5, cy, r, plane.fuel);

  // Warning lamps along the panel's left shoulder.
  const lampW = Math.max(52, width * 0.052), lampH = 17;
  const lx = 14, ly = top + 12;
  warningLamp(ctx, lx, ly, lampW, lampH, 'STALL', plane.stalled, '#ff3b26', time);
  warningLamp(ctx, lx + lampW + 8, ly, lampW, lampH, 'FUEL', plane.fuel < 25, '#ffb02e', time);
  warningLamp(ctx, lx, ly + lampH + 7, lampW, lampH, 'DAMAGE', plane.damage > 55, '#ff3b26', time);
  warningLamp(ctx, lx + lampW + 8, ly + lampH + 7, lampW, lampH, 'ENGINE', plane.fuel <= 0, '#ff3b26', time);

  // Throttle quadrant on the right shoulder: a slot and a lever knob.
  const tx = width - 118, ty = top + 14;
  ctx.fillStyle = '#100c08';
  ctx.beginPath(); ctx.roundRect(tx, ty, 96, panelH - 28, 8); ctx.fill();
  ctx.strokeStyle = '#8a6f45'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(tx, ty, 96, panelH - 28, 8); ctx.stroke();
  ctx.fillStyle = '#cdb287';
  ctx.font = '700 9px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', tx + 48, ty + 18);
  const slotY0 = ty + 29, slotY1 = ty + panelH - 46;
  ctx.strokeStyle = '#57452a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(tx + 30, slotY0); ctx.lineTo(tx + 30, slotY1); ctx.stroke();
  const leverY = slotY1 - plane.throttle * (slotY1 - slotY0);
  ctx.fillStyle = '#e86a1e';
  ctx.beginPath(); ctx.arc(tx + 30, leverY, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 15px Verdana';
  ctx.fillText(`${readouts.throttlePercent}%`, tx + 66, leverY + 5);
}

// --- HUD text ---------------------------------------------------------------------
export function drawHud(ctx, width, height, plane, hud, time) {
  const readouts = flightReadouts(plane);
  ctx.save();
  ctx.textAlign = 'center';

  // Compass tape across the top centre (drops below the side boxes on a
  // narrow phone screen, where all three would collide).
  const tapeW = Math.min(340, width * 0.4);
  const tx = width / 2 - tapeW / 2, ty = width < 560 ? 68 : 12;
  ctx.fillStyle = 'rgba(23,14,6,0.66)';
  ctx.beginPath(); ctx.roundRect(tx, ty, tapeW, 30, 6); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tx, ty, tapeW, 30, 6); ctx.clip();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 12px Verdana';
  const hdg = readouts.headingDegrees;
  for (let off = -50; off <= 50; off += 5) {
    const deg = ((hdg + off) % 360 + 360) % 360;
    const x = width / 2 + (off / 50) * (tapeW / 2);
    if (deg % 30 === 0) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      ctx.fillText(label, x, ty + 20);
    } else {
      ctx.fillRect(x, ty + 16, 1.6, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb35c';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 6, ty + 30); ctx.lineTo(width / 2 + 6, ty + 30); ctx.lineTo(width / 2, ty + 37);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 13px Verdana';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, width / 2, ty + 52);

  // Mission block, top-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(23,14,6,0.66)';
  const mw = Math.min(330, width * 0.36);
  ctx.beginPath(); ctx.roundRect(12, 12, mw, hud.lines.length * 19 + 34, 8); ctx.fill();
  ctx.fillStyle = '#ffb35c';
  ctx.font = '700 13px Verdana';
  ctx.fillText(hud.title, 24, 33);
  ctx.fillStyle = '#f7ead2';
  ctx.font = '13px Verdana';
  hud.lines.forEach((line, i) => ctx.fillText(line, 24, 56 + i * 19));

  // Score block, top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(23,14,6,0.66)';
  ctx.beginPath(); ctx.roundRect(width - 172, 12, 160, 64, 8); ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '700 17px Verdana';
  ctx.fillText(`${hud.score} pts`, width - 24, 38);
  ctx.font = '12px Verdana';
  ctx.fillStyle = '#f7ead2';
  ctx.fillText(hud.clock, width - 24, 58);
  // Hull bar under the score.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(width - 148, 66, 124, 5);
  ctx.fillStyle = plane.damage > 55 ? '#ff5a3c' : '#58e07a';
  ctx.fillRect(width - 148, 66, 124 * (1 - plane.damage / 100), 5);

  ctx.restore();
}

export { STALL_SPEED };
