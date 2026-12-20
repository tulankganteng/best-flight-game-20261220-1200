// Archipelago world: islands, villages, target rings, runway, storm cells.
// World units are metres; x east, y north, altitude handled by the pilot state.

export const WORLD = {
  runway: { x: 0, y: -900, heading: 0, length: 620, width: 46 },
  islands: [
    { x: 0, y: -900, r: 520, name: 'Home Field', hue: 96 },
    { x: -650, y: 350, r: 430, name: 'Kampung Senja', hue: 104 },
    { x: 780, y: 1150, r: 500, name: 'Teluk Lampu', hue: 88 },
    { x: -420, y: 2050, r: 470, name: 'Bukit Angin', hue: 112 },
    { x: 1250, y: 300, r: 340, name: 'Pulau Kecil', hue: 98 },
    { x: -1350, y: 1400, r: 380, name: 'Tanjung Kabut', hue: 92 },
    { x: 420, y: 2950, r: 540, name: 'Ujung Utara', hue: 100 },
    { x: -1100, y: -350, r: 300, name: 'Karang Barat', hue: 90 },
    { x: 1500, y: 2100, r: 420, name: 'Laguna Timur', hue: 108 },
  ],
  deliveries: [
    { x: -650, y: 350, name: 'Kampung Senja', wind: 2.2 },
    { x: 780, y: 1150, name: 'Teluk Lampu', wind: -3.4 },
    { x: -420, y: 2050, name: 'Bukit Angin', wind: 4.6 },
  ],
  storms: [
    { x: 180, y: 700, r: 260, drift: 0.012 },
    { x: -80, y: 1620, r: 300, drift: -0.009 },
    { x: 620, y: 2550, r: 280, drift: 0.01 },
  ],
};

export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Houses are generated once per island so villages look settled, not random noise.
export function buildVillages(seed = 7) {
  const rand = seededRandom(seed);
  const houses = [];
  for (const island of WORLD.islands) {
    const count = island.r > 450 ? 26 : 15;
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * island.r * 0.72;
      const hx = island.x + Math.cos(a) * d;
      const hy = island.y + Math.sin(a) * d;
      // Keep the runway strip and the delivery rings clear of houses.
      if (Math.abs(hx - WORLD.runway.x) < 120 && Math.abs(hy - WORLD.runway.y) < 420) continue;
      if (WORLD.deliveries.some((t) => Math.hypot(hx - t.x, hy - t.y) < 150)) continue;
      houses.push({
        x: hx,
        y: hy,
        w: 14 + rand() * 18,
        lit: rand() > 0.28,
        roof: ['#b8543f', '#8f4a56', '#c97b4a', '#6e5a7e'][Math.floor(rand() * 4)],
      });
    }
  }
  return houses;
}

export function buildBirds(seed = 11) {
  const rand = seededRandom(seed);
  return Array.from({ length: 14 }, (_, i) => ({
    x: -900 + rand() * 1800,
    y: 200 + rand() * 2400,
    alt: 90 + rand() * 130,
    phase: rand() * Math.PI * 2,
    speed: 6 + rand() * 5,
    id: i,
  }));
}

// Project a world point into chase-view screen space.
// Returns null behind the camera; scale shrinks with distance for painter order.
export function project(pilot, point, view) {
  const dx = point.x - pilot.x;
  const dy = point.y - pilot.y;
  const sin = Math.sin(pilot.heading);
  const cos = Math.cos(pilot.heading);
  const ahead = dx * sin + dy * cos;
  const side = dx * cos - dy * sin;
  if (ahead < 12) return null;
  const focal = view.h * 0.92;
  const horizon = view.h * 0.40 - pilot.pitch * view.h * 0.55;
  const groundY = horizon + (pilot.alt * focal) / ahead;
  return {
    x: view.w / 2 + (side * focal) / ahead,
    y: groundY,
    ahead,
    side,
    scale: focal / ahead,
  };
}

export function projectAir(pilot, point, view) {
  const p = project(pilot, point, view);
  if (!p) return null;
  const focal = view.h * 0.92;
  p.y -= ((point.alt ?? 0) * focal) / p.ahead;
  return p;
}

export function distanceTo(pilot, point) {
  return Math.hypot(point.x - pilot.x, point.y - pilot.y);
}

export function bearingTo(pilot, point) {
  const world = Math.atan2(point.x - pilot.x, point.y - pilot.y);
  let rel = world - pilot.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return rel;
}
