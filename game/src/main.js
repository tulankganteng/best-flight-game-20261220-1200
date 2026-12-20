// Sky Courier — Paket Terakhir. Chase-view courier flight over a dusk
// archipelago: throttle, bank, climb, drop parcels into glowing rings,
// dodge storm cells and birds, then flare onto the home runway.
import { WORLD, buildVillages, buildBirds, project, projectAir, distanceTo, bearingTo, seededRandom } from './world.js';
import { drawAircraft } from './aircraft.js';
import { drawHud } from './hud.js';
import { startAudio, setEngine, sfx } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const view = { w: canvas.width, h: canvas.height };
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const houses = buildVillages(7);
const birds = buildBirds(11);
const rand = seededRandom(99);
const clouds = Array.from({ length: 15 }, () => ({ x: rand(), y: rand() * 0.30, s: 0.45 + rand() * 0.9, drift: 0.002 + rand() * 0.006 }));
const stars = Array.from({ length: 90 }, () => ({ x: rand(), y: rand() * 0.36, r: rand() * 1.6 + 0.4 }));

const keys = new Set();
let mouseSteer = null;
let state = 'title';
let time = 0;
let last = performance.now();
let shake = 0;
let flash = 0;
let parcels = [];
let particles = [];
let floaters = [];
let deliveryIndex = 0;
let score = 0;
let combo = 0;
let elapsed = 0;
let reloadTimer = 0;
let message = '';
let messageTimer = 0;

const pilot = freshPilot();
function freshPilot() {
  return {
    x: 0, y: -1250, alt: 130, heading: 0, pitch: 0, bank: 0,
    speed: 46, throttle: 0.66, fuel: 100, hull: 100,
    parcelLoaded: true, warning: '',
  };
}

function resetSortie() {
  Object.assign(pilot, freshPilot());
  parcels = []; particles = []; floaters = [];
  deliveryIndex = 0; score = 0; combo = 0; elapsed = 0; reloadTimer = 0;
  message = ''; shake = 0; flash = 0;
}

function currentTarget() {
  return deliveryIndex < WORLD.deliveries.length ? WORLD.deliveries[deliveryIndex] : WORLD.runway;
}

function missionInfo() {
  if (state === 'title') return null;
  const target = currentTarget();
  const dist = Math.round(distanceTo(pilot, target));
  if (deliveryIndex < WORLD.deliveries.length) {
    return {
      text: `📦 Delivery ${deliveryIndex + 1}/3 — ${target.name}`,
      sub: `${dist} m ahead · wind ${target.wind > 0 ? '→' : '←'} ${Math.abs(target.wind).toFixed(1)} · X / SPACE to drop over the ring`,
    };
  }
  return { text: '🛬 Return home — land on the runway', sub: `${dist} m · slow below 74 kt, flare gently, line up with the strip` };
}

addEventListener('keydown', (e) => {
  keys.add(e.code);
  startAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space')) beginSortie();
  else if ((state === 'win' || state === 'crash') && e.code === 'Enter') { resetSortie(); state = 'title'; }
  else if (state === 'playing' && (e.code === 'KeyX' || e.code === 'Space')) dropParcel();
  if (e.code === 'KeyP' && state === 'playing') state = 'paused';
  else if (e.code === 'KeyP' && state === 'paused') state = 'playing';
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouseSteer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
});
canvas.addEventListener('pointerdown', () => {
  startAudio();
  if (state === 'title') beginSortie();
  else if (state === 'playing') dropParcel();
  else if (state === 'win' || state === 'crash') { resetSortie(); state = 'title'; }
});

function beginSortie() {
  resetSortie();
  state = 'playing';
  message = 'Three villages are waiting. Fly safe, courier.';
  messageTimer = 3.4;
}

function dropParcel() {
  if (!pilot.parcelLoaded || deliveryIndex >= WORLD.deliveries.length) return;
  pilot.parcelLoaded = false;
  parcels.push({
    x: pilot.x, y: pilot.y, alt: pilot.alt - 4,
    vx: Math.sin(pilot.heading) * pilot.speed * 0.82,
    vy: Math.cos(pilot.heading) * pilot.speed * 0.82,
    vz: -2, spin: 0,
  });
  sfx.drop();
}

function update(dt) {
  time += dt;
  for (const c of clouds) { c.x += c.drift * dt; if (c.x > 1.15) c.x = -0.15; }
  for (const b of birds) {
    b.x += Math.sin(time * 0.4 + b.phase) * b.speed * dt;
    b.y += Math.cos(time * 0.31 + b.phase) * b.speed * 0.6 * dt;
  }
  shake = Math.max(0, shake - dt * 2.4);
  flash = Math.max(0, flash - dt * 3);
  messageTimer = Math.max(0, messageTimer - dt);
  updateParticles(dt);
  updateFloaters(dt);

  if (state === 'title') {
    pilot.heading = Math.sin(time * 0.08) * 0.14;
    pilot.bank = Math.sin(time * 0.08 + 0.6) * 0.16;
    pilot.x = Math.sin(time * 0.05) * 60;
    pilot.y = -420 + Math.sin(time * 0.11) * 30;
    pilot.alt = 145 + Math.sin(time * 0.5) * 6;
    return;
  }
  if (state !== 'playing') { setEngine(0, false); return; }
  if (shotMode) return; // composed screenshot scene: hold the sortie still

  elapsed += dt;
  // Controls: W/S throttle, A/D or arrows bank, Up/Down pitch, mouse steers gently.
  if (keys.has('KeyW') || keys.has('ShiftLeft')) pilot.throttle = Math.min(1, pilot.throttle + dt * 0.55);
  if (keys.has('KeyS') || keys.has('ControlLeft')) pilot.throttle = Math.max(0, pilot.throttle - dt * 0.55);
  let bankTarget = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) bankTarget -= 0.72;
  if (keys.has('KeyD') || keys.has('ArrowRight')) bankTarget += 0.72;
  if (mouseSteer && bankTarget === 0) bankTarget = (mouseSteer.x - 0.5) * 1.15;
  pilot.bank += (bankTarget - pilot.bank) * Math.min(1, dt * 3.4);
  let pitchTarget = 0;
  if (keys.has('ArrowUp')) pitchTarget += 0.30;
  if (keys.has('ArrowDown')) pitchTarget -= 0.34;
  if (mouseSteer && pitchTarget === 0) pitchTarget = (0.52 - mouseSteer.y) * 0.55;
  pilot.pitch += (pitchTarget - pilot.pitch) * Math.min(1, dt * 2.6);

  const targetSpeed = 16 + pilot.throttle * 52 - pilot.pitch * 26;
  pilot.speed += (targetSpeed - pilot.speed) * Math.min(1, dt * 0.55);
  pilot.heading += pilot.bank * dt * (0.55 + pilot.speed / 90);
  pilot.alt += Math.sin(pilot.pitch) * pilot.speed * dt + (pilot.speed - 30) * dt * 0.045;
  pilot.alt = Math.min(420, pilot.alt);
  pilot.x += Math.sin(pilot.heading) * pilot.speed * dt;
  pilot.y += Math.cos(pilot.heading) * pilot.speed * dt;
  pilot.fuel = Math.max(0, pilot.fuel - dt * (0.35 + pilot.throttle * 1.15));
  setEngine(pilot.throttle, true);

  pilot.warning = '';
  if (pilot.speed < 24 && pilot.alt > 20) { pilot.warning = '⚠ STALL — nose down, add throttle'; pilot.alt -= dt * 14; shake = Math.max(shake, 0.35); }
  else if (pilot.fuel <= 0) pilot.warning = '⚠ FUEL EMPTY — glide home';
  else if (pilot.alt < 42 && deliveryIndex < 3) pilot.warning = '⚠ LOW ALTITUDE';

  updateParcels(dt);
  updateHazards(dt);
  if (reloadTimer > 0) {
    reloadTimer -= dt;
    if (reloadTimer <= 0 && deliveryIndex < 3) { pilot.parcelLoaded = true; message = 'Spare parcel loaded.'; messageTimer = 2; }
  }
  checkLanding();
}

function updateParcels(dt) {
  const target = WORLD.deliveries[deliveryIndex];
  for (const p of parcels) {
    p.vz -= 22 * dt;
    p.vx += (target ? target.wind : 0) * dt * 0.55;
    p.x += p.vx * dt; p.y += p.vy * dt; p.alt += p.vz * dt; p.spin += dt * 3;
    if (p.alt <= 0 && !p.done) {
      p.done = true;
      const d = target ? Math.hypot(p.x - target.x, p.y - target.y) : 9999;
      burst(p.x, p.y, d < 120 ? '#ffd166' : '#bcd6ea', d < 120 ? 34 : 14);
      if (d < 48) {
        combo += 1;
        const pts = 300 + combo * 100;
        score += pts;
        floater(`PERFECT DROP +${pts}`, '#ffd166');
        sfx.perfect();
        deliveryIndex += 1;
        pilot.parcelLoaded = deliveryIndex < 3;
        message = deliveryIndex < 3 ? 'The village lamps flare — parcel received!' : 'All parcels delivered. Bring her home.';
        messageTimer = 3.2;
      } else if (d < 125) {
        combo = 0; score += 160;
        floater('GOOD DROP +160', '#a8ecb0');
        sfx.good();
        deliveryIndex += 1;
        pilot.parcelLoaded = deliveryIndex < 3;
        message = 'Delivered, a little wide of the ring.';
        messageTimer = 3;
      } else {
        combo = 0;
        floater('MISS — parcel in the sea', '#ffb3b3');
        sfx.miss();
        reloadTimer = 3.5;
        message = 'Missed. A spare parcel is being winched up…';
        messageTimer = 3;
      }
    }
  }
  parcels = parcels.filter((p) => !p.done);
}

function updateHazards(dt) {
  for (const storm of WORLD.storms) {
    storm.x += Math.sin(time * storm.drift * 60) * dt * 4;
    const d = distanceTo(pilot, storm);
    if (d < storm.r && pilot.alt < 300) {
      pilot.hull -= dt * 7;
      shake = Math.max(shake, 0.8);
      pilot.warning = '⛈ STORM CELL — get out of it';
      if (Math.random() < dt * 0.7) { flash = 0.85; sfx.thunder(); }
      if (Math.random() < dt * 6) burst(pilot.x, pilot.y, '#cfe6ff', 3);
    }
  }
  for (const b of birds) {
    if (Math.hypot(b.x - pilot.x, b.y - pilot.y) < 26 && Math.abs(b.alt - pilot.alt) < 22 && !b.hit) {
      b.hit = true;
      pilot.hull -= 12;
      shake = 1;
      floater('BIRD STRIKE −12 HULL', '#ffb3b3');
      sfx.thud();
    }
  }
  if (pilot.hull <= 0) endSortie(false, 'The little courier could not stay airborne.');
}

function checkLanding() {
  if (pilot.alt > 6) return;
  const r = WORLD.runway;
  const onStrip = Math.abs(pilot.x - r.x) < r.width && Math.abs(pilot.y - r.y) < r.length / 2;
  const aligned = Math.abs(((pilot.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) < 0.5 ||
    Math.abs(((pilot.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI * 2) < 0.5;
  if (deliveryIndex >= 3 && onStrip && aligned && pilot.speed < 42) {
    const smooth = pilot.speed < 34 && Math.abs(pilot.pitch) < 0.16;
    score += smooth ? 500 : 260;
    score += Math.round(pilot.fuel * 4 + pilot.hull * 3);
    endSortie(true, smooth ? 'A feather landing as the lamps come on.' : 'Down in one piece — the villages are fed.');
  } else if (onStrip && pilot.speed < 42) {
    pilot.alt = 6; pilot.speed *= 0.985; // rolling on the strip
    if (pilot.speed < 18) { pilot.speed = 18; pilot.alt = 14; message = 'Take off again — deliveries remain.'; messageTimer = 2.4; }
  } else {
    endSortie(false, 'The sea is not a runway, courier.');
  }
}

function endSortie(won, text) {
  if (state !== 'playing') return;
  state = won ? 'win' : 'crash';
  message = text;
  if (won) sfx.win(); else { sfx.thud(); shake = 1.2; }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    particles.push({ x, y, alt: 4 + Math.random() * 22, vx: (Math.random() - 0.5) * 36, vy: (Math.random() - 0.5) * 36, vz: 8 + Math.random() * 20, life: 0.9 + Math.random() * 0.7, color });
  }
}
function updateParticles(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.alt += p.vz * dt; p.vz -= 26 * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
}
function floater(text, color) { floaters.push({ text, color, life: 2.1 }); }
function updateFloaters(dt) { for (const f of floaters) f.life -= dt; floaters = floaters.filter((f) => f.life > 0); }

// ---------- rendering ----------
function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 10);
  drawSky();
  drawSea();
  drawWorldObjects();
  drawParcelsAndParticles();
  drawAircraft(ctx, view, pilot, time);
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(230,242,255,${flash * 0.55})`; ctx.fillRect(0, 0, view.w, view.h); }
  if (state !== 'title') drawHud(ctx, view, pilot, missionInfo());
  drawTargetArrow();
  if (messageTimer > 0 && state === 'playing') banner(message);
  floaters.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(f.text, view.w / 2, view.h * 0.42 - i * 42 - (2.1 - f.life) * 26);
    ctx.globalAlpha = 1;
  });
  if (state === 'title') drawTitle();
  if (state === 'paused') overlay('Paused', 'Press P to keep flying');
  if (state === 'win' || state === 'crash') drawEnd();
}

function drawSky() {
  const horizon = view.h * 0.40 - pilot.pitch * view.h * 0.55;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 80);
  sky.addColorStop(0, '#1d2a5e');
  sky.addColorStop(0.45, '#6a4a8f');
  sky.addColorStop(0.78, '#e2703a');
  sky.addColorStop(1, '#ffb35c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, horizon + 90);
  for (const st of stars) {
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(time + st.x * 9));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(st.x * view.w, st.y * view.h, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Sun low over the sea, slightly left of the nose.
  const sunX = view.w * 0.40 - pilot.heading * 60;
  const sun = ctx.createRadialGradient(sunX, horizon - 26, 4, sunX, horizon - 26, 150);
  sun.addColorStop(0, 'rgba(255,236,190,.98)');
  sun.addColorStop(0.25, 'rgba(255,180,92,.85)');
  sun.addColorStop(1, 'rgba(255,140,66,0)');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(sunX, horizon - 26, 150, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9bb';
  ctx.beginPath(); ctx.arc(sunX, horizon - 26, 34, 0, Math.PI * 2); ctx.fill();
  // Clouds as layered dusk puffs.
  for (const c of clouds) {
    const x = ((c.x - pilot.heading * 0.06) % 1.3) * view.w;
    const y = c.y * view.h - pilot.pitch * 120;
    ctx.fillStyle = 'rgba(255,190,160,.17)';
    for (const [ox, oy, r] of [[0, 0, 46], [42, 8, 34], [-44, 10, 30], [8, -16, 30]]) {
      ctx.beginPath(); ctx.ellipse(x + ox * c.s, y + oy * c.s, r * c.s, r * 0.42 * c.s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(70,52,110,.30)';
    ctx.beginPath(); ctx.ellipse(x, y + 16 * c.s, 58 * c.s, 16 * c.s, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSea() {
  const horizon = view.h * 0.40 - pilot.pitch * view.h * 0.55;
  const sea = ctx.createLinearGradient(0, horizon, 0, view.h);
  sea.addColorStop(0, '#e88a4e');
  sea.addColorStop(0.18, '#7a5a8e');
  sea.addColorStop(0.5, '#274b7a');
  sea.addColorStop(1, '#12294d');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, view.w, view.h - horizon);
  // Sun glitter path and moving wave sparkles.
  ctx.fillStyle = 'rgba(255,205,130,.35)';
  for (let i = 0; i < 46; i++) {
    const yy = horizon + 14 + i * i * 0.34;
    if (yy > view.h) break;
    const wob = Math.sin(time * 2.4 + i * 1.7) * (8 + i * 1.4);
    ctx.fillRect(view.w * 0.40 - pilot.heading * 60 + wob - (16 + i * 2.4), yy, 32 + i * 4.8, 2.4);
  }
  ctx.fillStyle = 'rgba(190,225,255,.20)';
  for (let i = 0; i < 70; i++) {
    const yy = horizon + 24 + ((i * 67 + (time * (18 + pilot.speed)) % 640) % (view.h - horizon - 30));
    const xx = (i * 173) % view.w;
    ctx.fillRect(xx, yy, 14 + (yy - horizon) * 0.06, 1.8);
  }
}

function drawWorldObjects() {
  const items = [];
  for (const island of WORLD.islands) items.push({ kind: 'island', ...island });
  for (const h of houses) items.push({ kind: 'house', ...h });
  items.push({ kind: 'runway', x: WORLD.runway.x, y: WORLD.runway.y });
  WORLD.deliveries.forEach((d, i) => items.push({ kind: 'ring', ...d, index: i }));
  for (const st of WORLD.storms) items.push({ kind: 'storm', ...st });
  for (const b of birds) items.push({ kind: 'bird', ...b });
  const projected = items
    .map((item) => ({ item, p: item.kind === 'bird' ? projectAir(pilot, item, view) : project(pilot, item, view) }))
    .filter((e) => e.p && e.p.ahead < 3400)
    .sort((a, b) => b.p.ahead - a.p.ahead);
  for (const { item, p } of projected) {
    if (item.kind === 'island') drawIsland(item, p);
    else if (item.kind === 'house') drawHouse(item, p);
    else if (item.kind === 'runway') drawRunway(p);
    else if (item.kind === 'ring') drawRing(item, p);
    else if (item.kind === 'storm') drawStorm(item, p);
    else if (item.kind === 'bird') drawBird(item, p);
  }
}

function drawIsland(island, p) {
  const rx = island.r * p.scale;
  const ry = rx * 0.21;
  if (rx < 4) return;
  ctx.fillStyle = '#e8c98f';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  const green = ctx.createRadialGradient(p.x, p.y - ry * 0.4, ry * 0.2, p.x, p.y, rx);
  green.addColorStop(0, `hsl(${island.hue} 42% 38%)`);
  green.addColorStop(1, `hsl(${island.hue} 46% 24%)`);
  ctx.fillStyle = green;
  ctx.beginPath(); ctx.ellipse(p.x, p.y - ry * 0.16, rx * 0.88, ry * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  // Palm / tree canopies as dark dusk blobs.
  ctx.fillStyle = 'rgba(24,64,40,.75)';
  const n = Math.min(22, Math.floor(rx / 16));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / Math.max(1, n)) * 0.78;
    const tx = p.x + Math.cos(a) * rx * d;
    const ty = p.y - ry * 0.16 + Math.sin(a) * ry * 0.66 * d;
    ctx.beginPath(); ctx.ellipse(tx, ty, Math.max(2, rx * 0.045), Math.max(1.4, ry * 0.10), 0, 0, Math.PI * 2); ctx.fill();
  }
  if (p.ahead > 1150 && p.ahead < 1900 && rx > 70) {
    ctx.fillStyle = 'rgba(255,244,214,.92)';
    ctx.font = `bold ${Math.min(21, Math.max(12, rx * 0.055))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(island.name, p.x, p.y + ry + 24);
  }
}

function drawHouse(house, p) {
  const w = house.w * p.scale;
  if (w < 2.4) return;
  const h = w * 0.72;
  ctx.fillStyle = '#f3e2c2';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h - w * 0.42);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath(); ctx.fill();
  if (house.lit && w > 6) {
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(p.x - w * 0.16, p.y - h * 0.62, w * 0.3, h * 0.34);
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.45, w * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawRunway() {
  const r = WORLD.runway;
  const corners = [
    { x: r.x - r.width, y: r.y - r.length / 2 }, { x: r.x + r.width, y: r.y - r.length / 2 },
    { x: r.x + r.width, y: r.y + r.length / 2 }, { x: r.x - r.width, y: r.y + r.length / 2 },
  ].map((c) => project(pilot, c, view));
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = '#333a45';
  ctx.beginPath();
  corners.forEach((c, i) => (i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f5f7fa'; ctx.lineWidth = 3;
  ctx.stroke();
  // Centreline dashes and threshold bars, projected along the strip.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) {
    const y0 = r.y - r.length / 2 + 40 + i * 66;
    const a = project(pilot, { x: r.x, y: y0 }, view);
    const b = project(pilot, { x: r.x, y: y0 + 34 }, view);
    if (a && b) { ctx.lineWidth = Math.max(1.5, 5 * a.scale); ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const lamp = project(pilot, { x: r.x + side * (r.width + 7), y: r.y - r.length / 2 + i * 100 }, view);
      if (!lamp) continue;
      ctx.fillStyle = deliveryIndex >= 3 ? '#7CFC9A' : '#ffd166';
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, 5 * lamp.scale), 0, Math.PI * 2); ctx.fill();
    }
  }
  const label = project(pilot, { x: r.x, y: r.y + r.length / 2 + 60 }, view);
  if (label && label.ahead < 1900) {
    ctx.fillStyle = '#eaffea';
    ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('HOME RUNWAY', label.x, label.y);
  }
}

function drawRing(delivery, p) {
  const active = delivery.index === deliveryIndex && state !== 'title';
  const done = delivery.index < deliveryIndex;
  const rx = 95 * p.scale;
  const ry = rx * 0.30;
  if (rx < 3) return;
  if (active) {
    const beam = ctx.createLinearGradient(0, p.y - 320 * p.scale, 0, p.y);
    beam.addColorStop(0, 'rgba(255,209,102,0)');
    beam.addColorStop(1, 'rgba(255,209,102,.34)');
    ctx.fillStyle = beam;
    ctx.fillRect(p.x - rx * 0.34, p.y - 330 * p.scale, rx * 0.68, 330 * p.scale);
  }
  ctx.strokeStyle = done ? 'rgba(140,255,170,.75)' : active ? '#ffd166' : 'rgba(255,255,255,.45)';
  ctx.lineWidth = Math.max(2, 7 * p.scale);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = active ? 'rgba(255,240,200,.95)' : 'rgba(255,255,255,.3)';
  ctx.lineWidth = Math.max(1.2, 3 * p.scale);
  const pulse = 1 + Math.sin(time * 3.2) * 0.05;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx * 0.55 * pulse, ry * 0.55 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = active ? '#fff3cf' : 'rgba(255,255,255,.75)';
  ctx.font = `bold ${Math.min(22, Math.max(12, rx * 0.16))}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(done ? `✓ ${delivery.name}` : `◎ ${delivery.name}`, p.x, p.y - ry - 14);
}

function drawStorm(storm, p) {
  const rx = storm.r * p.scale * 0.82;
  if (rx < 8) return;
  const baseY = p.y - 190 * p.scale;
  for (const [ox, oy, r, a] of [[0, 0, 1, 0.88], [-0.55, 0.14, 0.72, 0.8], [0.55, 0.12, 0.78, 0.82], [0.1, -0.3, 0.66, 0.9]]) {
    ctx.fillStyle = `rgba(38,42,72,${a})`;
    ctx.beginPath();
    ctx.ellipse(p.x + ox * rx, baseY + oy * rx * 0.4, rx * r, rx * r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,150,220,.20)';
  ctx.beginPath(); ctx.ellipse(p.x, baseY + rx * 0.30, rx * 0.92, rx * 0.30, 0, 0, Math.PI * 2); ctx.fill();
  // Rain curtain under the cell.
  ctx.strokeStyle = 'rgba(180,215,255,.34)';
  ctx.lineWidth = Math.max(1, 2 * p.scale);
  for (let i = 0; i < 26; i++) {
    const rxOff = (i / 25 - 0.5) * rx * 1.6;
    const fall = ((time * 260 + i * 47) % 90) * p.scale;
    ctx.beginPath();
    ctx.moveTo(p.x + rxOff, baseY + rx * 0.34 + fall);
    ctx.lineTo(p.x + rxOff - 12 * p.scale, baseY + rx * 0.34 + fall + 44 * p.scale);
    ctx.stroke();
  }
  if (Math.sin(time * 0.9 + storm.x) > 0.93) {
    ctx.strokeStyle = '#fff7ae'; ctx.lineWidth = Math.max(2, 4 * p.scale);
    ctx.beginPath();
    let lx = p.x, ly = baseY + rx * 0.3;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 5; i++) { lx += (i % 2 ? -16 : 20) * p.scale; ly += rx * 0.16; ctx.lineTo(lx, ly); }
    ctx.stroke();
  }
}

function drawBird(bird, p) {
  const s = Math.max(2.5, 15 * p.scale);
  const flap = Math.sin(time * 11 + bird.phase) * s * 0.55;
  ctx.strokeStyle = 'rgba(20,26,44,.9)';
  ctx.lineWidth = Math.max(1.4, s * 0.16);
  ctx.beginPath();
  ctx.moveTo(p.x - s, p.y - flap);
  ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.22, p.x, p.y);
  ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.22, p.x + s, p.y - flap);
  ctx.stroke();
}

function drawParcelsAndParticles() {
  for (const p of parcels) {
    const s = projectAir(pilot, p, view);
    if (!s) continue;
    const size = Math.max(5, 30 * s.scale);
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(Math.sin(p.spin) * 0.35);
    ctx.fillStyle = '#a9744f';
    ctx.fillRect(-size / 2, -size / 2, size, size * 0.78);
    ctx.strokeStyle = '#6e4a2f'; ctx.lineWidth = 2;
    ctx.strokeRect(-size / 2, -size / 2, size, size * 0.78);
    ctx.beginPath(); ctx.moveTo(0, -size / 2); ctx.lineTo(0, size * 0.28); ctx.stroke();
    // Little parachute canopy so the drop reads clearly.
    ctx.fillStyle = '#ff8c69';
    ctx.beginPath(); ctx.arc(0, -size * 0.72, size * 0.72, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const p of particles) {
    const s = projectAir(pilot, p, view);
    if (!s) continue;
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.6, 6 * s.scale), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawTargetArrow() {
  if (state !== 'playing') return;
  const rel = bearingTo(pilot, currentTarget());
  if (Math.abs(rel) < 0.16) return;
  const x = view.w / 2 + Math.sign(rel) * view.w * 0.34;
  const y = view.h * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sign(rel) * Math.PI / 2);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(0, -26); ctx.lineTo(17, 14); ctx.lineTo(0, 4); ctx.lineTo(-17, 14);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function banner(text) {
  ctx.font = 'bold 24px Georgia, serif';
  const w = ctx.measureText(text).width + 56;
  ctx.fillStyle = 'rgba(16,24,48,.66)';
  ctx.beginPath(); ctx.roundRect(view.w / 2 - w / 2, view.h * 0.80, w, 48, 12); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.textAlign = 'center';
  ctx.fillText(text, view.w / 2, view.h * 0.80 + 32);
}

function overlay(title, sub) {
  ctx.fillStyle = 'rgba(8,12,28,.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 54px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(title, view.w / 2, view.h * 0.46);
  ctx.font = '22px "Trebuchet MS", sans-serif';
  ctx.fillText(sub, view.w / 2, view.h * 0.46 + 46);
}

function drawTitle() {
  const s = view.h / 720;
  ctx.fillStyle = 'rgba(8,12,30,.30)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = `bold ${84 * s}px Georgia, serif`;
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18 * s;
  ctx.fillText('SKY COURIER', view.w / 2, 138 * s);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd9a0';
  ctx.font = `italic ${30 * s}px Georgia, serif`;
  ctx.fillText('— Paket Terakhir · The Last Parcel —', view.w / 2, 184 * s);
  ctx.fillStyle = 'rgba(240,248,255,.96)';
  ctx.font = `${21 * s}px "Trebuchet MS", sans-serif`;
  ctx.fillText('Three island villages wait for their parcels before the storm arrives.', view.w / 2, 232 * s);
  ctx.fillText('W/S throttle · A/D or mouse to bank · ↑/↓ climb & dive · X drop parcel · P pause', view.w / 2, 266 * s);
  const pulse = 0.75 + Math.sin(time * 3) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold ${30 * s}px "Trebuchet MS", sans-serif`;
  ctx.fillText('Press ENTER or click to take off', view.w / 2, view.h - 64 * s);
  ctx.globalAlpha = 1;
}

function starsForScore() {
  if (score >= 1700) return 3;
  if (score >= 1150) return 2;
  return 1;
}

function drawEnd() {
  const won = state === 'win';
  ctx.fillStyle = won ? 'rgba(10,30,24,.52)' : 'rgba(34,10,14,.58)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 62px Georgia, serif';
  ctx.fillText(won ? 'DELIVERED!' : 'SORTIE LOST', view.w / 2, view.h * 0.34);
  ctx.font = '24px "Trebuchet MS", sans-serif';
  ctx.fillText(message, view.w / 2, view.h * 0.34 + 48);
  if (won) {
    const stars = starsForScore();
    ctx.font = '54px Georgia, serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), view.w / 2, view.h * 0.34 + 122);
  }
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.fillText(`Score ${score} · Deliveries ${Math.min(3, deliveryIndex)}/3 · Time ${Math.round(elapsed)}s`, view.w / 2, view.h * 0.34 + 184);
  ctx.font = '21px "Trebuchet MS", sans-serif';
  ctx.fillText('Press ENTER or click to fly again', view.w / 2, view.h * 0.34 + 232);
}

// Screenshot scenes: deterministic, real gameplay state, no overlay tricks.
function setupShot(mode) {
  resetSortie();
  state = 'playing';
  if (mode === 'flight') {
    Object.assign(pilot, { x: -650, y: -560, alt: 175, heading: 0, speed: 52, throttle: 0.72, fuel: 88, hull: 100, parcelLoaded: true });
  } else if (mode === 'drop') {
    deliveryIndex = 1;
    Object.assign(pilot, { x: 780, y: 560, alt: 128, heading: 0, speed: 50, throttle: 0.68, fuel: 74, hull: 92, parcelLoaded: false });
    parcels.push({ x: 780, y: 900, alt: 58, vx: 0, vy: 38, vz: -16, spin: 1.2 });
    score = 400; combo = 1;
  } else if (mode === 'storm') {
    deliveryIndex = 1;
    Object.assign(pilot, { x: 120, y: -60, alt: 165, heading: 0.10, bank: -0.34, speed: 56, throttle: 0.8, fuel: 63, hull: 78, parcelLoaded: true, warning: '⛈ STORM CELL — get out of it' });
    score = 400;
  } else if (mode === 'landing') {
    deliveryIndex = 3;
    Object.assign(pilot, { x: 0, y: -1780, alt: 72, heading: 0, pitch: -0.05, speed: 34, throttle: 0.34, fuel: 31, hull: 86, parcelLoaded: false });
    score = 1250;
  }
  message = '';
}

if (shotMode) setupShot(shotMode);

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
