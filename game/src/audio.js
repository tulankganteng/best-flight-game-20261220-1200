// Tiny WebAudio synth: engine hum tied to throttle, parcel whistle, chime on
// a good drop, thud on damage. Starts on first user gesture; silent in shots.

let ctx = null;
let engine = null;
let engineGain = null;

export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 72;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}

export function setEngine(throttle, flying) {
  if (!ctx || !engine) return;
  engine.frequency.setTargetAtTime(58 + throttle * 74, ctx.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.035 : 0, ctx.currentTime, 0.12);
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

export const sfx = {
  drop() { tone(880, 0.55, 'sine', 0.07, 240); },
  perfect() { tone(880, 0.16); setTimeout(() => tone(1318, 0.28), 110); },
  good() { tone(659, 0.22); },
  miss() { tone(196, 0.35, 'triangle', 0.1, 130); },
  thud() { tone(82, 0.3, 'square', 0.14, 48); },
  thunder() { tone(55, 0.8, 'sawtooth', 0.08, 34); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34), i * 140)); },
};
