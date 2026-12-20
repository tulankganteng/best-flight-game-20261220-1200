// The courier plane, drawn from behind in chase view: fuselage, wing, tail,
// spinning propeller arc, navigation lights and the parcel slung underneath.

export function drawAircraft(ctx, view, pilot, time) {
  const cx = view.w / 2;
  const cy = view.h * 0.73 + Math.sin(time * 2.1) * 3;
  const bank = pilot.bank;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.55);
  ctx.scale(1, 0.82); // chase-view foreshortening: seen from behind-above, not top-down
  const s = (view.h / 720) * 0.80;

  // Soft shadow of the plane on the sea far below, offset by altitude.
  ctx.save();
  ctx.rotate(-bank * 0.55);
  ctx.globalAlpha = Math.max(0.05, 0.3 - pilot.alt / 900);
  ctx.fillStyle = '#0b1c33';
  ctx.beginPath();
  ctx.ellipse(26 * s, (150 + pilot.alt * 0.22) * s, 120 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Main wing with aileron shading and wingtip lights.
  const wing = ctx.createLinearGradient(-260 * s, 0, 260 * s, 0);
  wing.addColorStop(0, '#d96f4e');
  wing.addColorStop(0.5, '#f2a65a');
  wing.addColorStop(1, '#d96f4e');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-268 * s, 26 * s);
  ctx.quadraticCurveTo(-120 * s, -6 * s, -34 * s, 2 * s);
  ctx.lineTo(34 * s, 2 * s);
  ctx.quadraticCurveTo(120 * s, -6 * s, 268 * s, 26 * s);
  ctx.quadraticCurveTo(150 * s, 44 * s, 40 * s, 38 * s);
  ctx.lineTo(-40 * s, 38 * s);
  ctx.quadraticCurveTo(-150 * s, 44 * s, -268 * s, 26 * s);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.fillRect(-268 * s, 22 * s, 96 * s, 7 * s);
  ctx.fillRect(172 * s, 22 * s, 96 * s, 7 * s);

  // Tailplane and fin.
  ctx.fillStyle = '#c95d43';
  ctx.beginPath();
  ctx.moveTo(-96 * s, 96 * s); ctx.lineTo(96 * s, 96 * s); ctx.lineTo(64 * s, 116 * s); ctx.lineTo(-64 * s, 116 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8835a';
  ctx.beginPath();
  ctx.moveTo(-8 * s, 104 * s); ctx.quadraticCurveTo(0, 34 * s, 26 * s, 40 * s);
  ctx.quadraticCurveTo(30 * s, 84 * s, 14 * s, 108 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.font = `bold ${17 * s}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SC', 7 * s, 86 * s);

  // Fuselage tapering toward the nose, warm cream with a courier stripe.
  const body = ctx.createLinearGradient(0, -70 * s, 0, 120 * s);
  body.addColorStop(0, '#fff1d6');
  body.addColorStop(0.55, '#f6c177');
  body.addColorStop(1, '#d98a52');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -86 * s);
  ctx.quadraticCurveTo(40 * s, -52 * s, 42 * s, 8 * s);
  ctx.quadraticCurveTo(40 * s, 78 * s, 16 * s, 112 * s);
  ctx.lineTo(-16 * s, 112 * s);
  ctx.quadraticCurveTo(-40 * s, 78 * s, -42 * s, 8 * s);
  ctx.quadraticCurveTo(-40 * s, -52 * s, 0, -86 * s);
  ctx.fill();
  ctx.fillStyle = '#b8543f';
  ctx.fillRect(-42 * s, 30 * s, 84 * s, 13 * s);

  // Canopy glass with dusk reflection.
  const glass = ctx.createLinearGradient(0, -64 * s, 0, -6 * s);
  glass.addColorStop(0, '#bfe6ff');
  glass.addColorStop(0.6, '#4d7fa8');
  glass.addColorStop(1, '#274b6b');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -34 * s, 27 * s, 34 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath();
  ctx.ellipse(-10 * s, -48 * s, 8 * s, 16 * s, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Propeller blur disc ahead of the nose.
  ctx.save();
  ctx.translate(0, -92 * s);
  ctx.globalAlpha = 0.16 + pilot.throttle * 0.14;
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath(); ctx.ellipse(0, 0, 74 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#3a2c28';
  ctx.lineWidth = 5 * s;
  const a = time * (18 + pilot.throttle * 40);
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(a + off) * 70 * s, Math.sin(a + off) * 11 * s);
    ctx.lineTo(-Math.cos(a + off) * 70 * s, -Math.sin(a + off) * 11 * s);
    ctx.stroke();
  }
  ctx.restore();

  // Parcel slung under the belly while one is loaded.
  if (pilot.parcelLoaded) {
    ctx.fillStyle = '#a9744f';
    ctx.fillRect(-24 * s, 62 * s, 48 * s, 34 * s);
    ctx.strokeStyle = '#6e4a2f'; ctx.lineWidth = 3 * s;
    ctx.strokeRect(-24 * s, 62 * s, 48 * s, 34 * s);
    ctx.beginPath();
    ctx.moveTo(0, 62 * s); ctx.lineTo(0, 96 * s);
    ctx.moveTo(-24 * s, 79 * s); ctx.lineTo(24 * s, 79 * s);
    ctx.stroke();
    ctx.fillStyle = '#fff8e6';
    ctx.fillRect(4 * s, 68 * s, 16 * s, 11 * s);
  }

  // Navigation lights: red left, green right, strobe on the tail.
  const blink = (time % 1.2) < 0.12;
  glow(ctx, -268 * s, 28 * s, 9 * s, '#ff4d4d');
  glow(ctx, 268 * s, 28 * s, 9 * s, '#51ff8a');
  if (blink) glow(ctx, 0, 108 * s, 12 * s, '#ffffff');
  ctx.restore();
}

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
}
