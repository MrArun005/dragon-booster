import { clamp, lerp, rng, smooth, fbm } from '../core/math.js';

/**
 * A road, as arrays sampled every STEP metres. Everything on it is placed by
 * `s` (metres along) and `d` (metres right of the middle), so the rules never
 * need the 3D world. Heading 0 looks down -Z and grows to the right.
 */
export const STEP = 2, HALF = 7, START = 70, TAIL = 900;
/** Traffic keeps left: lanes 0 and 1 go your way, 2 and 3 come at you. */
export const LANES = [{ d: -5.2, v: 19, dir: 1 }, { d: -1.75, v: 25, dir: 1 }, { d: 1.75, v: 25, dir: -1 }, { d: 5.2, v: 19, dir: -1 }];

export class Track {
  constructor({ seed = 1, length = 5000, theme = 'coast', curve = 1, hill = 1 }) {
    Object.assign(this, { seed, length, theme, start: START, finish: START + length }); this.total = this.finish + TAIL;
    const n = this.n = Math.ceil(this.total / STEP) + 2, r = rng(seed * 7919 + 13);
    for (const k of ['x', 'y', 'z', 'h', 'k', 'g']) this[k] = new Float32Array(n);
    /* bends: ease in, hold, ease out; the heading is always brought back, so a road never crosses itself */
    let h = 0, at = START + 160;
    while (at < this.total - 200) {
      const len = 130 + r() * 230, home = Math.abs(h) > 0.55, side = home ? -Math.sign(h) : r() < 0.5 ? -1 : 1, bend = side * curve * (0.0012 + r() * 0.0032);
      let turned = 0; for (let s = at; s < at + len; s += STEP) { const i = Math.floor(s / STEP), k = bend * smooth(0, 55, s - at) * smooth(0, 55, at + len - s); if (i < n) this.k[i] = k; turned += k * STEP; }
      h += turned; at += len + 30 + r() * 150;
    }
    /* hills, and now and then a short crest that throws a fast bike into the air */
    const add = (from, len, high) => { for (let s = from; s < from + len; s += STEP) { const i = Math.floor(s / STEP); if (i >= 0 && i < n) this.y[i] += high * (0.5 - 0.5 * Math.cos((s - from) / len * Math.PI * 2)); } };
    for (let s = START + 200; s < this.total - 500; s += 180 + r() * 260) add(s, 260 + r() * 320, (r() - 0.3) * 24 * hill);
    this.jumps = []; for (let s = START + 520; s < this.finish - 300; s += 520 + r() * 700) { add(s, 84, 2.7 * clamp(hill, 0.75, 1.2)); this.jumps.push(s + 42); }
    let low = Infinity; for (let i = 0; i < n; i++) low = Math.min(low, this.y[i]); for (let i = 0; i < n; i++) this.y[i] += 9 - low;
    h = 0; let x = 0, z = 0;
    for (let i = 0; i < n; i++) { this.h[i] = h; this.x[i] = x; this.z[i] = z; h += this.k[i] * STEP; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; }
    for (let i = 0; i < n; i++) this.g[i] = (this.y[Math.min(n - 1, i + 1)] - this.y[Math.max(0, i - 1)]) / (STEP * 2);
  }
  /** Position, heading `h`, bend `k` (1/m, right +) and gradient `g` at `s`. */
  at(s, out = {}) {
    const f = clamp(s / STEP, 0, this.n - 1.001), i = f | 0, t = f - i;
    for (const k of ['x', 'y', 'z', 'h', 'k', 'g']) out[k] = lerp(this[k][i], this[k][i + 1], t); return out;
  }
  bend(s) { return this.k[clamp(Math.round(s / STEP), 0, this.n - 1)]; }
  grade(s) { const f = clamp(s / STEP, 0, this.n - 1.001), i = f | 0; return lerp(this.g[i], this.g[i + 1], f - i); }
  /** World place of (s, d) on the ground. */
  place(s, d, out = {}) { this.at(s, out); out.x += Math.cos(out.h) * d; out.z += Math.sin(out.h) * d; out.y += this.rise(s, d, out); return out; }
  /** How far the land beside the road is above it. */
  rise(s, d, p = this.at(s)) {
    const a = Math.abs(d); if (a < HALF + 2.5) return 0;
    const t = smooth(HALF + 2.5, 70, a), n = fbm(s * 0.011 + this.seed, d * 0.013) - 0.42, w = SHAPE[this.theme] ?? SHAPE.country;
    return t * (n * w.rough) + w.side(d, a, p.y, s);
  }
}

const SHAPE = {
  miami: { rough: 0, side: (d, a, y) => (d > 0 ? -(y - 6.1) * smooth(14, 44, a) : 0) },
  coast: { rough: 16, side: (d, a, y) => (d > 0 ? -(y + 7) * smooth(16, 74, a) : 20 * smooth(24, 190, a)) },
  dawn: { rough: 13, side: (d, a, y) => (d > 0 ? -(y + 7) * smooth(16, 74, a) : 9 * smooth(24, 190, a)) },
  desert: { rough: 20, side: () => 0 },
  mountain: { rough: 26, side: (d, a) => (d < 0 ? 62 * smooth(12, 120, a) : -46 * smooth(13, 120, a)) },
  neon: { rough: 0, side: (d, a, y) => (d > 0 ? -(y - 6.1) * smooth(14, 44, a) : 0) },
  snow: { rough: 26, side: (d, a) => (d < 0 ? 62 * smooth(12, 120, a) : -46 * smooth(13, 120, a)) },
  city: { rough: 0, side: () => 0 },
  country: { rough: 15, side: () => 0 },
};
