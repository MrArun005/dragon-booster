/** Small maths used everywhere. Randomness is always seeded, so a race can be replayed and tested. */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Move `a` towards `b`, the same at any frame rate. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  /** Where the sequence stands, so that two machines can be brought together. */
  next.where = (at) => { if (at !== undefined) a = at | 0; return a | 0; };
  return next;
}

const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise, 0..1. */
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

/** A value on a spring: overshoots a little and settles. */
export class Spring {
  constructor(stiff = 120, damping = 14) { this.k = stiff; this.c = damping; this.x = 0; this.v = 0; }
  update(target, dt) { for (let t = Math.min(dt, 0.1); t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); this.v += ((target - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}
