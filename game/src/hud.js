// Lit cockpit instruments drawn over the chase view: altitude tape, airspeed,
// heading ribbon, throttle, fuel and hull, plus mission banner and warnings.

export function drawHud(ctx, view, pilot, mission) {
  const s = view.h / 720;
  ctx.save();
  drawHeadingRibbon(ctx, view, pilot, s);
  drawTape(ctx, 86 * s, view.h * 0.52, s, 'ALT', Math.round(pilot.alt * 3.28), 'ft', pilot.alt < 45);
  drawTape(ctx, view.w - 86 * s, view.h * 0.52, s, 'SPD', Math.round(pilot.speed * 1.94), 'kt', pilot.speed < 24);
  drawGauge(ctx, 92 * s, view.h - 92 * s, s, 'THR', pilot.throttle, '#f2a65a');
  drawGauge(ctx, 196 * s, view.h - 92 * s, s, 'FUEL', pilot.fuel / 100, pilot.fuel < 22 ? '#ff5d5d' : '#7ee2a8');
  drawGauge(ctx, view.w - 92 * s, view.h - 92 * s, s, 'HULL', pilot.hull / 100, pilot.hull < 35 ? '#ff5d5d' : '#8fd0ff');
  drawMissionBanner(ctx, view, mission, s);
  if (pilot.warning) drawWarning(ctx, view, pilot.warning, s);
  ctx.restore();
}

function panel(ctx, x, y, w, h, s) {
  ctx.fillStyle = 'rgba(10,18,36,.62)';
  ctx.strokeStyle = 'rgba(160,220,255,.55)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10 * s);
  ctx.fill(); ctx.stroke();
}

function drawHeadingRibbon(ctx, view, pilot, s) {
  const w = 420 * s, x = view.w / 2 - w / 2, y = 18 * s;
  panel(ctx, x, y, w, 44 * s, s);
  const deg = ((pilot.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6 * s, y, w - 12 * s, 44 * s); ctx.clip();
  ctx.fillStyle = '#dff3ff';
  ctx.font = `bold ${17 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -90; d <= 90; d += 15) {
    const heading = ((Math.round((deg + d) / 15) * 15) % 360 + 360) % 360;
    const px = view.w / 2 + (heading - deg + ((heading - deg > 180) ? -360 : (heading - deg < -180) ? 360 : 0)) * 2.2 * s;
    ctx.fillRect(px - 1 * s, y + 30 * s, 2 * s, 9 * s);
    if (names[heading]) ctx.fillText(names[heading], px, y + 24 * s);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(view.w / 2 - 8 * s, y + 44 * s);
  ctx.lineTo(view.w / 2 + 8 * s, y + 44 * s);
  ctx.lineTo(view.w / 2, y + 32 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.font = `bold ${15 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(deg)).padStart(3, '0')}°`, view.w / 2, y + 62 * s);
}

function drawTape(ctx, cx, cy, s, label, value, unit, danger) {
  panel(ctx, cx - 58 * s, cy - 74 * s, 116 * s, 148 * s, s);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `bold ${14 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy - 48 * s);
  ctx.fillStyle = danger ? '#ff7b7b' : '#ffffff';
  ctx.font = `bold ${34 * s}px "Trebuchet MS", sans-serif`;
  ctx.fillText(String(value), cx, cy + 4 * s);
  ctx.fillStyle = '#cfe9ff';
  ctx.font = `${14 * s}px "Trebuchet MS", sans-serif`;
  ctx.fillText(unit, cx, cy + 30 * s);
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = i === 0 ? '#ffd166' : 'rgba(200,230,255,.55)';
    ctx.fillRect(cx - 34 * s, cy + 46 * s + i * 11 * s, i === 0 ? 68 * s : 34 * s, 2.4 * s);
  }
}

function drawGauge(ctx, cx, cy, s, label, fraction, color) {
  panel(ctx, cx - 46 * s, cy - 52 * s, 92 * s, 104 * s, s);
  ctx.strokeStyle = 'rgba(200,230,255,.35)';
  ctx.lineWidth = 9 * s;
  ctx.beginPath(); ctx.arc(cx, cy + 4 * s, 30 * s, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy + 4 * s, 30 * s, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0, Math.min(1, fraction))));
  ctx.stroke();
  ctx.fillStyle = '#dff3ff';
  ctx.font = `bold ${13 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 44 * s);
  ctx.font = `bold ${16 * s}px "Trebuchet MS", sans-serif`;
  ctx.fillText(`${Math.round(fraction * 100)}%`, cx, cy + 10 * s);
}

function drawMissionBanner(ctx, view, mission, s) {
  if (!mission) return;
  const text = mission.text;
  ctx.font = `bold ${21 * s}px "Trebuchet MS", sans-serif`;
  const w = ctx.measureText(text).width + 120 * s;
  panel(ctx, view.w / 2 - w / 2, 84 * s, w, 46 * s, s);
  ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center';
  ctx.fillText(text, view.w / 2, 115 * s);
  if (mission.sub) {
    ctx.fillStyle = 'rgba(230,245,255,.92)';
    ctx.font = `${16 * s}px "Trebuchet MS", sans-serif`;
    ctx.fillText(mission.sub, view.w / 2, 152 * s);
  }
}

function drawWarning(ctx, view, text, s) {
  ctx.fillStyle = 'rgba(120,16,16,.72)';
  const w = 360 * s;
  ctx.beginPath(); ctx.roundRect(view.w / 2 - w / 2, view.h * 0.30, w, 44 * s, 10 * s); ctx.fill();
  ctx.fillStyle = '#ffe1e1';
  ctx.font = `bold ${21 * s}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, view.w / 2, view.h * 0.30 + 30 * s);
}
