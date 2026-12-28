import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { brick, carve, disc, egg, join, limb, skin, ss, stack } from './sculpt.js';

/**
 * Eight motorcycles. Bodywork and castings are sculpted; pipes, spokes, springs
 * and cables are swept. Origin on the ground, nose down -Z. Every point carries
 * `surf`: how much of the owner's paint it takes, roughness, metalness.
 */
export const WHEEL = 0.33, AXLE = { front: -0.72, rear: 0.7 };
const BLACK = 0x101114, SATIN = 0x24272d, ALLOY = 0xa9afb8, CHROME = 0xd9dee6, STEEL = 0x5a616c, GOLD = 0xc8942c, C = new THREE.Color(), V = (p) => new THREE.Vector3(...p);
const PAINT = [1, 0.17, 0.12], GLOSS = [0, 0.2, 0.1], SOFT = [0, 0.72, 0], PLASTIC = [0, 0.5, 0], CAST = [0, 0.42, 0.75], SHINE = [0, 0.13, 0.95], BRUSH = [0, 0.3, 0.9], RUBBER = [0, 0.86, 0];

class Works {
  constructor(fine) { this.L = []; this.k = fine; }
  put(g, color, surf) { if (!g.attributes.position.count) return this; if (!g.index) { const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); } g.deleteAttribute('uv'); C.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3), s = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; s.set(surf, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('surf', new THREE.BufferAttribute(s, 3)); this.L.push(g); return this; }
  clay(f, box, h, color, surf) { return this.put(skin(f, box, h * this.k), color, surf); }
  egg(at, r, color, surf, seg = 14) { const g = new THREE.SphereGeometry(1, Math.max(6, Math.round(seg / this.k)), Math.max(4, Math.round(seg * 0.7 / this.k))); g.scale(...r); g.translate(...at); return this.put(g, color, surf); }
  block(at, half, r, color, surf, tilt = 0, soft = 2) { const g = this.k > 2 || !r ? new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2) : new RoundedBoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2, soft, r); g.rotateX(tilt); g.translate(...at); return this.put(g, color, surf); }
  /** A thin panel: `f(u, v)` for u and v in 0..1 is its outside, `thick` how far in the other face lies. */
  sheet(f, nu, nv, thick, color, surf) {
    nu = Math.max(3, Math.round(nu / this.k)); nv = Math.max(3, Math.round(nv / this.k)); const p = [], n = [], id = [], N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3(), e = 1e-3;
    for (const side of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, a = Math.min(u, 1 - e), b = Math.min(v, 1 - e); O.set(...f(a, b)); A.set(...f(a + e, b)).sub(O); B.set(...f(a, b + e)).sub(O); N.crossVectors(A, B).normalize(); O.set(...f(u, v)).addScaledVector(N, side ? -thick : 0); p.push(...O); if (side) N.negate(); n.push(...N); }
    const w = nu + 1, M = w * (nv + 1); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; id.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); id.push(M + a, M + a + w, M + a + 1, M + a + 1, M + a + w, M + a + w + 1); }
    const rim = (a, b) => id.push(a, M + a, b, b, M + a, M + b); for (let i = 0; i < nu; i++) { rim(i, i + 1); rim(nv * w + i + 1, nv * w + i); } for (let j = 0; j < nv; j++) { rim((j + 1) * w, j * w); rim(j * w + nu, (j + 1) * w + nu); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(id); return this.put(g, color, surf);
  }
  /** A panel through a grid of points: rows from front to back, each from bottom to top. s = -1 is the other side of the bike. */
  panel(rows, s, color, surf, { thick = 0.006, nu = 10, nv = 14 } = {}) {
    const at = (L, t, i) => { const n = L.length - 1, u = Math.min(t, 0.99999) * n, k = u | 0, q = u - k, p = (j) => L[Math.max(0, Math.min(n, j))][i], a = k ? p(k - 1) : 2 * p(k) - p(k + 1), b = p(k), c = p(k + 1), d = k + 2 <= n ? p(k + 2) : 2 * c - b; return b + 0.5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a))); };
    return this.sheet((u, v) => { const w = s > 0 ? 1 - u : u, C2 = rows.map((r) => [at(r, w, 0), at(r, w, 1), at(r, w, 2)]); return [at(C2, v, 0) * s, at(C2, v, 1), at(C2, v, 2)]; }, nu, nv, thick, color, surf);
  }
  /** A guard over a wheel, from angle a0 to a1 (0 is straight up, plus is back). */
  guard(z, r, a0, a1, w0, w1, color, surf) { return this.sheet((u, v) => { const a = a0 + (a1 - a0) * v, t = Math.abs(v * 2 - 1), w = w1 + (w0 - w1) * (1 - t ** 4), q = (u - 0.5) * 2, h = r - q * q * 0.022 - Math.abs(q) ** 6 * 0.014; return [q * w, WHEEL + Math.cos(a) * h, z + Math.sin(a) * h]; }, 12, 22, 0.004, color, surf); }
  /** A tube through points. */
  pipe(pts, r, color, surf, seg = 24, around = 9) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'), Math.max(2, Math.round(seg / this.k)), r, Math.max(4, Math.round(around / this.k))); return this.put(g, color, surf); }
  /** Turned on a lathe, its axis along x. rows: [x, radius] */
  turned(rows, at, color, surf, seg = 28) { const g = new THREE.LatheGeometry(rows.map(([x, r]) => new THREE.Vector2(r, x)), Math.max(8, Math.round(seg / this.k))); g.rotateZ(-Math.PI / 2); g.translate(...at); return this.put(g, color, surf); }
  /** Turned between two points. rows: [share of the way, radius] */
  rod(a, b, rows, color, surf, seg = 14) { const A = V(a), D = V(b).sub(A), l = D.length(), g = new THREE.LatheGeometry(rows.map(([t, r]) => new THREE.Vector2(r, t * l)), Math.max(5, Math.round(seg / this.k))); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())); g.translate(...a); return this.put(g, color, surf); }
  coil(a, b, r, turns, wire, color, surf) { const P = [], A = V(a), B = V(b), d = B.clone().sub(A), u = new THREE.Vector3(1, 0, 0), w = d.clone().normalize().cross(u).normalize(), n = turns * 9; for (let i = 0; i <= n; i++) { const t = i / n, q = t * turns * Math.PI * 2; P.push(A.clone().addScaledVector(d, t).addScaledVector(u, Math.cos(q) * r).addScaledVector(w, Math.sin(q) * r).toArray()); } return this.pipe(P, wire, color, surf, n * 1.3, 5); }
  done() { const g = mergeGeometries(this.L.map((x) => { for (const n of Object.keys(x.attributes)) if (!['position', 'normal', 'color', 'surf'].includes(n)) x.deleteAttribute(n); return x; })); this.L = []; g.computeBoundingSphere(); return g; }
}
const both = (f) => { f(1); f(-1); }, abs = Math.abs;

/* ------------------------------------------------------------- shared parts */
function wheel(k, { spokes = 'alloy', color = SATIN, rear = false } = {}) {
  const W = new Works(k), w = rear ? 0.09 : 0.06, t = [], n = 12; for (let i = 0; i <= n; i++) { const a = -1.32 + 2.64 * i / n; t.push([Math.sin(a) * w, WHEEL - 0.078 + Math.cos(a) * 0.078]); }
  W.turned([[-w * 0.78, 0.236], ...t, [w * 0.78, 0.236]], [0, 0, 0], 0x15161a, RUBBER, 44); for (const s of [-1, 1]) W.turned([[s * w * 0.42 - 0.003, WHEEL - 0.0035], [s * w * 0.42, WHEEL - 0.012], [s * w * 0.42 + 0.003, WHEEL - 0.0035]], [0, 0.0015, 0], 0x050506, RUBBER, 36);
  W.turned([[-w * 0.74, 0.243], [-w * 0.8, 0.25], [-w * 0.66, 0.247], [-w * 0.4, 0.218], [w * 0.4, 0.218], [w * 0.66, 0.247], [w * 0.8, 0.25], [w * 0.74, 0.243]], [0, 0, 0], spokes === 'wire' ? CHROME : color, spokes === 'wire' ? SHINE : [0, 0.32, 0.55], 40); W.turned([[-w * 0.4, 0.222], [-w * 0.4, 0.2], [w * 0.4, 0.2], [w * 0.4, 0.222]], [0, 0, 0], spokes === 'wire' ? CHROME : color, [0, 0.35, 0.5], 40);
  W.turned([[-0.09, 0], [-0.09, 0.024], [-0.062, 0.028], [-0.055, 0.05], [-0.03, 0.036], [0.03, 0.036], [0.055, 0.05], [0.062, 0.028], [0.09, 0.024], [0.09, 0]], [0, 0, 0], ALLOY, BRUSH, 20);
  if (spokes === 'wire') for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, b = a + (i % 4 < 2 ? 0.42 : -0.42), s = i % 2 ? 1 : -1; W.pipe([[s * 0.05, Math.cos(a) * 0.045, Math.sin(a) * 0.045], [s * 0.01, Math.cos(b) * 0.21, Math.sin(b) * 0.21]], 0.0027, CHROME, SHINE, 2, 4); }
  else { const N = spokes === 'five' ? 5 : 7; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, at = (r, q) => [0, Math.cos(q) * r, Math.sin(q) * r]; for (const s of N === 5 ? [-0.16, 0.16] : [0]) W.rod(at(0.035, a + s * 2.2), at(0.21, a + s), [[0, 0.0], [0, 0.02], [0.4, 0.0125], [0.85, 0.013], [1, 0.021]], color, [0, 0.32, 0.55], 8); } }
  // Pinstripes, machined rim shoulders and six valve-side fasteners.
  if (k<1.5) both(s=>{
    const x=s*w*.8;
    W.turned([[x-.002,.239],[x,.246],[x+.002,.239]],[0,0,0],GOLD,BRUSH,52);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      W.turned([[-.006,0],[-.006,.006],[.006,.006],[.006,0]],
        [s*.056,.039*Math.cos(a),.039*Math.sin(a)],GOLD,BRUSH,6);
    }
  });
  /* discs with a ring of holes drawn as dark dots of their own */
  const D = rear ? [1] : [-1, 1]; for (const s of D) { const r = rear ? 0.112 : 0.168, x = s * (w + 0.018); W.turned([[x - 0.0025, r - 0.036], [x - 0.0025, r], [x + 0.0025, r], [x + 0.0025, r - 0.036], [x - 0.0025, r - 0.036]], [0, 0, 0], 0xb9bec6, [0, 0.25, 0.95], 36); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; W.rod([x, Math.cos(a) * 0.036, Math.sin(a) * 0.036], [x, Math.cos(a + 0.35) * (r - 0.034), Math.sin(a + 0.35) * (r - 0.034)], [[0, 0.007], [0.9, 0.0055], [1, 0.009], [1, 0]], 0x1a1b1f, [0, 0.4, 0.6], 6); } if (k < 1.5) for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, q = r - 0.011 - (i % 2) * 0.014; W.turned([[-0.0034, 0], [-0.0034, 0.0042], [0.0034, 0.0042], [0.0034, 0]], [x, Math.cos(a) * q, Math.sin(a) * q], 0x0b0c0e, SOFT, 6); } }
  if (rear) { W.turned([[-0.098, 0.03], [-0.098, 0.094], [-0.102, 0.1], [-0.106, 0.094], [-0.106, 0.03]], [0, 0, 0], STEEL, CAST, 30); } return W.done();
}
/** Fork, bars, controls and what turns with them. */
function front(k, o) {
  const W = new Works(k), gold = o.usd ? GOLD : CHROME; both((s) => {
    const x = s * 0.095, a = [x, WHEEL, AXLE.front + 0.012], b = [x, 0.985, -0.455]; W.rod(a, b, o.usd ? [[0, 0.02], [0.02, 0.026], [0.09, 0.027], [0.1, 0.017], [0.38, 0.017], [0.385, 0.03], [0.42, 0.031], [0.43, 0.027], [1, 0.026], [1.02, 0]] : [[0, 0.02], [0.02, 0.027], [0.4, 0.028], [0.42, 0.031], [0.44, 0.018], [1, 0.018], [1.02, 0]], gold, o.usd ? [0, 0.28, 0.8] : SHINE); if (!o.usd) W.rod([x, 0.62, -0.603], [x, 0.80, -0.53], [[0, 0.02], [0.04, 0.027], [0.12, 0.022], [0.2, 0.028], [0.3, 0.022], [0.4, 0.029], [0.5, 0.023], [0.6, 0.03], [0.7, 0.024], [0.8, 0.031], [0.96, 0.03], [1, 0.02]], BLACK, RUBBER);
    W.block([x + s * 0.002, WHEEL + 0.12, AXLE.front + 0.085], [0.022, 0.05, 0.026], 0.012, o.usd ? 0xb3261e : SATIN, [0, 0.3, 0.3]);
    const B = o.clip ? [[s * 0.1, 0.985, -0.452], [s * 0.2, 1.0, -0.43], [s * 0.385, 1.03, -0.342]] : [[0, 1.015, -0.45], [s * 0.09, 1.03, -0.452], [s * 0.19, 1.052, -0.42], [s * 0.385, 1.032, -0.34]]; W.pipe(B, 0.0125, o.clip ? BLACK : CHROME, o.clip ? PLASTIC : SHINE, 14, 8);
    W.rod([s * 0.27, 1.0335, -0.375], [s * 0.4, 1.0325, -0.334], [[0, 0.013], [0.02, 0.024], [0.06, 0.024], [0.08, 0.0178], [0.3, 0.0188], [0.6, 0.0178], [0.9, 0.0195], [0.93, 0.015], [1.0, 0.017], [1.04, 0.012], [1.05, 0]], 0x0c0d0f, RUBBER); W.block([s * 0.25, 1.036, -0.385], [0.024, 0.02, 0.018], 0.01, BLACK, PLASTIC);
    W.pipe([[s * 0.245, 1.03, -0.402], [s * 0.3, 1.027, -0.428], [s * 0.35, 1.024, -0.421], [s * 0.405, 1.028, -0.39]], 0.0055, ALLOY, BRUSH, 10, 6); W.pipe([[s * 0.24, 1.03, -0.405], [s * 0.2, 0.99, -0.52], [s * 0.1, 0.86, -0.55], [s * 0.06, 0.7, -0.5]], 0.0048, BLACK, RUBBER, 12, 5);
    if (!o.clip || o.barMirror) { W.pipe([[s * 0.27, 1.045, -0.39], [s * 0.3, 1.12, -0.42], [s * 0.35, 1.19, -0.43]], 0.0055, BLACK, GLOSS, 8, 5); W.egg([s * 0.36, 1.205, -0.432], [0.064, 0.041, 0.018], BLACK, GLOSS); W.egg([s * 0.36, 1.205, -0.419], [0.056, 0.034, 0.008], 0xaebfd0, [0, 0.03, 1]); }
    if (!o.fairing) { W.pipe([[s * 0.06, 0.88, -0.53], [s * 0.17, 0.87, -0.55]], 0.006, BLACK, GLOSS, 4, 5); W.egg([s * 0.185, 0.87, -0.553], [0.024, 0.02, 0.026], 0xff8a14, [0, 0.15, 0]); }
  });
  for (const [y, z] of [[0.972, -0.462], [0.8, -0.532]]) W.block([0, y, z], [0.118, 0.013, 0.034], 0.01, o.usd ? SATIN : ALLOY, BRUSH);
  /* mudguard: hugs the tyre */
  W.guard(AXLE.front, 0.362, o.classic ? -1.0 : -0.85, o.classic ? 1.35 : 0.95, 0.076, 0.05, o.classic ? CHROME : 0xffffff, o.classic ? SHINE : PAINT);
  if (o.lamp === 'round') { W.rod([0, 0.885, -0.525], [0, 0.885, -0.66], [[0, 0], [0.02, 0.03], [0.2, 0.068], [0.5, 0.09], [0.78, 0.096], [0.82, 0.104], [0.95, 0.104], [1, 0.098], [0.97, 0.09]], CHROME, SHINE, 26); W.egg([0, 0.885, -0.65], [0.091, 0.091, 0.026], 0xfff4d8, [0, 0.05, 0.2], 20); both((s) => W.rod([s * 0.04, 1.0, -0.515], [s * 0.04, 1.018, -0.45], [[0, 0], [0, 0.037], [0.9, 0.037], [1, 0.032], [1.0, 0]], CHROME, SHINE, 18)); }
  return W.done();
}
/** Engine, frame, exhaust, tank, seat, tail: everything that leans with the rider. */
function machine(k, o) {
  const W = new Works(k), F = o.frame ?? SATIN;
  /* frame and swinging arm */
  both((s) => {
    if (o.twinspar) W.panel([[[0.07, 0.83, -0.42], [0.085, 0.88, -0.42], [0.07, 0.935, -0.42]], [[0.135, 0.76, -0.2], [0.155, 0.81, -0.19], [0.14, 0.865, -0.18]], [[0.15, 0.62, 0.06], [0.168, 0.67, 0.08], [0.152, 0.725, 0.1]], [[0.135, 0.44, 0.24], [0.152, 0.5, 0.28], [0.138, 0.56, 0.31]], [[0.125, 0.33, 0.27], [0.142, 0.37, 0.31], [0.128, 0.42, 0.35]]], s, F, [0, 0.34, 0.7], { nu: 6, nv: 16, thick: 0.02 });
    else { W.pipe([[0, 0.93, -0.44], [s * 0.06, 0.8, -0.38], [s * 0.115, 0.42, -0.29], [s * 0.115, 0.245, -0.18], [s * 0.115, 0.24, 0.14], [s * 0.125, 0.36, 0.3], [s * 0.1, 0.8, 0.28]], 0.0165, F, [0, 0.3, 0.3], 34, 8); W.pipe([[0, 0.94, -0.42], [s * 0.06, 0.86, -0.2], [s * 0.1, 0.8, 0.26], [s * 0.1, 0.83, 0.6], [s * 0.08, 0.86, 0.78]], 0.0145, F, [0, 0.3, 0.3], 24, 8); }
    W.pipe([[s * 0.1, 0.8, 0.28], [s * 0.115, 0.6, 0.42], [s * 0.11, 0.83, 0.64]], 0.011, F, [0, 0.3, 0.3], 12, 7);
    W.clay((x, y, z) => { const t = (z - 0.28) / 0.44; return join(brick(x, y - (0.4 - 0.07 * t), z, s * 0.128, 0, 0.48, 0.017, 0.03 - 0.008 * t, 0.22, 0.012), disc(x, y, z, s * 0.128, WHEEL, AXLE.rear, 0.036, 0.016, 0.006), 0.02); }, [s < 0 ? -0.17 : 0.085, 0.27, 0.23, s < 0 ? -0.085 : 0.17, 0.47, 0.77], 0.0165, o.classic ? F : ALLOY, o.classic ? [0, 0.3, 0.3] : BRUSH);
    W.rod([s * 0.2, 0.374, 0.34], [s * 0.125, 0.374, 0.34], [[0, 0], [0, 0.015], [1, 0.012]], BLACK, RUBBER, 10); W.rod([s * 0.255, 0.374, 0.34], [s * 0.15, 0.374, 0.34], [[0, 0], [0.02, 0.014], [0.9, 0.0135], [1, 0.02]], 0x1c1d21, RUBBER, 10); W.pipe([[s * 0.15, 0.37, 0.34], [s * 0.165, 0.35, 0.24], [s * 0.185, 0.355, 0.17]], 0.008, ALLOY, BRUSH, 8, 6); W.block([s * 0.142, 0.42, 0.34], [0.006, 0.055, 0.04], 0.005, ALLOY, BRUSH);
    if (o.classic) { W.rod([s * 0.15, 0.4, 0.64], [s * 0.125, 0.79, 0.52], [[0, 0], [0, 0.015], [0.3, 0.018], [0.31, 0.012], [0.7, 0.012], [0.72, 0.03], [0.98, 0.03], [1, 0]], CHROME, SHINE, 12); if (k < 1.5) W.coil([s * 0.147, 0.45, 0.625], [s * 0.128, 0.72, 0.543], 0.026, 9, 0.0048, CHROME, SHINE); }
  });
  if (!o.classic) { W.rod([0, 0.44, 0.36], [0, 0.72, 0.24], [[0, 0], [0, 0.02], [0.9, 0.018], [1, 0]], GOLD, BRUSH, 10); if (k < 1.5) W.coil([0, 0.47, 0.35], [0, 0.69, 0.255], 0.036, 6, 0.0075, 0xd42a1e, GLOSS); }
  /* the chain, over both sprockets */
  { const P = [], n = 34, A = [0.24, 0.385, 0.045], B = [AXLE.rear, WHEEL, 0.096]; for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, c = Math.sin(a) < 0 ? A : B; P.push([c[0] + Math.sin(a) * c[2], c[1] + Math.cos(a) * c[2]]); } W.sheet((u, v) => { const q = v * n, i = Math.min(n - 1, q | 0), f = q - i; return [-0.108 + u * 0.012, P[i][1] + (P[i + 1][1] - P[i][1]) * f, P[i][0] + (P[i + 1][0] - P[i][0]) * f]; }, 1, 60, 0.01, 0x7f868f, CAST); }
  /* engine: case, covers, cylinders with fins */
  const box = [-0.235, 0.2, -0.36, 0.235, 0.56, 0.33]; W.clay((x, y, z) => { let d = join(brick(x, y, z, 0, 0.375, 0.09, 0.115, 0.115, 0.2, 0.045), disc(x, y, z, 0, 0.36, -0.09, 0.125, 0.12, 0.03), 0.04); d = join(d, brick(x, y, z, 0, 0.268, 0.02, 0.085, 0.045, 0.2, 0.03), 0.04); return d; }, box, 0.022, o.engine ?? 0x3a3e45, CAST);
  both((s) => { for (const [z, y, r, out] of [[-0.085, 0.36, 0.102, 0.176], [0.11, 0.385, 0.076, 0.162]]) W.turned([[s * 0.1, r], [s * (out - 0.02), r], [s * (out - 0.006), r - 0.006], [s * out, r - 0.02], [s * out, r - 0.034], [s * (out - 0.007), r - 0.037], [s * (out - 0.007), r - 0.045], [s * out, r - 0.049], [s * (out + 0.003), 0]].map(([x, q]) => [x, q]).sort((p, q) => s * 0 + 0), [0, y, z], o.classic ? CHROME : o.cover ?? 0x71787f, o.classic ? SHINE : BRUSH, 30); });
  if (k < 1.5) both((s) => { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; W.turned([[-0.004, 0], [-0.004, 0.0062], [0.004, 0.0062], [0.004, 0]], [s * 0.175, 0.36 + Math.cos(a) * 0.086, -0.085 + Math.sin(a) * 0.086], BLACK, CAST, 6); } });
  const cyl = (tilt, z0, tall, wide) => { const c = Math.cos(tilt), q = Math.sin(tilt), at = (y) => [0, 0.44 + y * c, z0 + y * q], col = o.fins ? 0x8b9199 : o.engine ?? 0x3a3e45; W.block(at(tall * 0.42), [wide * 0.72, tall * 0.42, 0.064], 0.025, col, CAST, tilt); W.block(at(tall * 0.84), [wide * 0.94, 0.036, 0.084], 0.02, o.fins ? CHROME : col, o.fins ? SHINE : CAST, tilt, 3); if (o.fins) for (let y = 0.03; y < tall * 0.7; y += 0.0215) W.block(at(y), [wide * (0.9 + 0.1 * Math.sin(y * 14)), 0.0042, 0.092], 0, 0x9aa1aa, CAST, tilt); both((s) => W.rod([s * wide * 0.8, 0.44 + tall * 0.8 * c, z0 + tall * 0.8 * q + 0.03], [s * wide * 0.99, 0.44 + tall * 0.8 * c, z0 + tall * 0.8 * q + 0.03], [[0, 0], [0, 0.012], [0.9, 0.012], [1, 0.006]], 0xefeae0, GLOSS, 8)); };
  for (const [tilt, z, tall, wide] of o.cyl) cyl(tilt, z, tall, wide);
  for (const [z, x] of o.carbs ?? []) W.turned([[-0.03, 0], [-0.03, 0.03], [0.03, 0.03], [0.03, 0]], [x, 0.63, z], ALLOY, BRUSH, 14);
  if (o.radiator) { W.block([0, 0.55, -0.36], [0.15, 0.13, 0.018], 0.006, 0x17191d, CAST, 0.28); if (k < 1.5) for (let i = 0; i < 9; i++) W.block([0, 0.445 + i * 0.026, -0.383 - (i - 4) * 0.0075], [0.143, 0.002, 0.004], 0, 0x4c525b, CAST, 0.28); }
  /* exhaust */
  for (const p of o.pipes) { W.pipe(p.header, 0.0205, p.color ?? CHROME, p.color ? [0, 0.3, 0.9] : SHINE, 34, 10); if (p.can) W.rod(p.can[0], p.can[1], p.rows, p.canColor ?? CHROME, p.canColor ? [0, 0.35, 0.6] : SHINE, 20); }
  if (k < 1.5) {
    for (const {can} of o.pipes) if (can) {
      const radius=o.classic ? .047:.046;
      W.rod(...can,[[.45,radius],[.46,radius+.003],[.51,radius+.003],[.52,radius]],STEEL,BRUSH,24);
      W.rod(...can,[[.95,0],[.96,o.classic ? .022:.026],[.99,o.classic ? .023:.027]],0x09090b,SOFT,24);
      W.rod(...can,[[.97,.031],[.99,.037],[1.012,.036],[1.012,.027]],o.classic?CHROME:0x907558,SHINE,24);
    }
    both(s=>{
      // Leather tool rolls with brass catches on the vintage twin.
      if (o.classic) {
        W.block([s*.165,.683,.677],[.064,.094,.132],.038,0x40231a,SOFT,-.12);
        W.block([s*.177,.725,.674],[.059,.057,.134],.025,0x603521,SOFT,-.12);
        for(const z of [.61,.733]){
          W.pipe([[s*.136,.777,z],[s*.207,.787,z],[s*.237,.754,z],[s*.237,.665,z],[s*.221,.61,z]],.011,0x1f1513,SOFT,10,6);
          W.block([s*.241,.687,z],[.006,.017,.014],.003,GOLD,BRUSH);
        }
      } else {
        // Twin swept side vanes on the tail, with a contrasting edge.
        const y=o.tail[0];
        W.panel([[[.105,y-.114,.43],[.125,y-.067,.43]],[[.142,y-.094,.61],[.149,y-.012,.61]],[[.08,y-.03,.85],[.09,y+.011,.85]]],s,0xffffff,PAINT,{nu:4,nv:10});
        W.pipe([[s*.126,y-.067,.43],[s*.15,y-.012,.61],[s*.09,y+.012,.85]],.005,GOLD,BRUSH,14,5);
      }
    });
  }
  o.extra?.(W, k);
  W.clay(o.seat, [-0.17, 0.72, -0.02, 0.17, 1.02, 0.92], 0.019, o.seatColor ?? 0x17171a, SOFT); for (const [f, bx, h, c, s] of o.body) typeof bx === 'number' ? f(W) : W.clay(f, bx, h * 1.3, c ?? 0xffffff, s ?? PAINT);
  /* tail light, plate, indicators */
  const [ty, tz] = o.tail; W.egg([0, ty, tz], [0.062, 0.02, 0.02], 0xff2416, [0, 0.12, 0]); W.block([0, ty - 0.125, tz + 0.03], [0.088, 0.052, 0.003], 0.0025, 0xf0e2ac, PLASTIC, -0.3); W.pipe([[0, ty - 0.02, tz - 0.05], [0, ty - 0.09, tz + 0.012]], 0.011, BLACK, PLASTIC, 4, 6); both((s) => { W.pipe([[0, ty - 0.03, tz - 0.03], [s * 0.115, ty - 0.035, tz - 0.02]], 0.005, BLACK, GLOSS, 3, 5); W.egg([s * 0.125, ty - 0.035, tz - 0.018], [0.022, 0.016, 0.022], 0xff8a14, [0, 0.15, 0]); });
  if (k<1.5) {
    W.block([0,ty,tz-.004],[.085,.029,.019],.014,BLACK,GLOSS);
    for(let j=-4;j<=4;j++) W.block([j*.017,ty+.0008*j*j,tz+.02],[.007,.012,.005],.003,0xff2416,[-1,.23,0]);
    W.block([0,ty-.125,tz+.035],[.091,.056,.004],.003,BLACK,PLASTIC,-.3);
    W.block([0,ty-.125,tz+.041],[.083,.047,.003],.002,0xddd4af,[-2,.55,0],-.3);
    both(s=>W.egg([s*.068,ty-.096,tz+.038],[.005,.005,.005],STEEL,BRUSH,8));
  }
  return W.done();
}

/* -------------------------------------------------------------- the machines */
const T = stack, can = [[0, 0], [0, 0.03], [0.06, 0.042], [0.12, 0.046], [0.86, 0.046], [0.92, 0.04], [1, 0.036], [1, 0.028], [0.94, 0.026], [0.94, 0]], pea = [[0, 0], [0, 0.0215], [0.12, 0.026], [0.42, 0.045], [0.55, 0.047], [0.9, 0.034], [1, 0.03], [1, 0.024], [0.95, 0.022], [0.95, 0]], up = (f) => (x, y, z) => f(x, y, z);
/** A tank with hollows for the knees. */
const tank = (rows, kx, ky, kz, r) => { const S = T(rows); return (x, y, z) => { let d = S(x, y, z); d = carve(d, egg(abs(x), y, z, kx, ky, kz, r[0], r[1], r[2]), 0.05); return join(d, disc(y, x, z, rows[2][3] + 0.004, 0, rows[2][0] + 0.02, 0.036, 0.008, 0.004), 0.008); }; };
const pts = (L) => L.map((r) => r.map(([x, y, z]) => [x, y, z]));
const COWL = pts([[[0.012, 0.795, -0.955], [0.016, 0.812, -0.96], [0.016, 0.828, -0.957], [0.012, 0.842, -0.945]], [[0.06, 0.735, -0.87], [0.115, 0.785, -0.885], [0.108, 0.85, -0.868], [0.05, 0.905, -0.835]], [[0.105, 0.69, -0.74], [0.185, 0.775, -0.75], [0.172, 0.895, -0.72], [0.1, 0.982, -0.695]], [[0.145, 0.665, -0.58], [0.232, 0.785, -0.585], [0.214, 0.925, -0.56], [0.152, 1.025, -0.54]], [[0.18, 0.675, -0.43], [0.238, 0.79, -0.43], [0.222, 0.905, -0.43], [0.182, 0.985, -0.43]], [[0.2, 0.735, -0.3], [0.214, 0.79, -0.315], [0.206, 0.845, -0.335], [0.186, 0.885, -0.355]]]);
const SIDE = pts([[[0.13, 0.43, -0.445], [0.205, 0.5, -0.47], [0.222, 0.58, -0.45], [0.2, 0.64, -0.4]], [[0.1, 0.275, -0.33], [0.212, 0.4, -0.35], [0.236, 0.54, -0.335], [0.204, 0.665, -0.285]], [[0.085, 0.218, -0.16], [0.205, 0.325, -0.18], [0.224, 0.44, -0.18], [0.202, 0.54, -0.165]], [[0.08, 0.21, 0.02], [0.186, 0.29, 0.02], [0.2, 0.355, 0.025], [0.186, 0.41, 0.035]], [[0.06, 0.235, 0.17], [0.13, 0.268, 0.19], [0.138, 0.294, 0.195], [0.132, 0.316, 0.2]]]);
const S = {
  bolt: { front: { lamp: 'round', classic: true }, wheel: { spokes: 'wire' }, classic: true, fins: true, cyl: [[-0.12, -0.05, 0.34, 0.12]], carbs: [[0.09, 0.05]], tail: [0.86, 0.875], seatColor: 0x3a2418,
    pipes: [1, -1].map((s) => ({ header: [[s * 0.05, 0.7, -0.14], [s * 0.09, 0.69, -0.27], [s * 0.14, 0.52, -0.35], [s * 0.155, 0.31, -0.27], [s * 0.165, 0.275, -0.05], [s * 0.175, 0.29, 0.2]], can: [[s * 0.175, 0.288, 0.18], [s * 0.19, 0.345, 0.93]], rows: pea })),
    seat: (x, y, z) => { const d = T([[0.08, 0.075, 0.8, 0.865, 2.8], [0.2, 0.125, 0.8, 0.875, 3], [0.42, 0.138, 0.8, 0.88, 3], [0.62, 0.13, 0.82, 0.915, 3], [0.8, 0.1, 0.84, 0.9, 2.8]])(x, y, z); return d + 0.002 * Math.sin(z * 95) * ss(0.83, 0.87, y); },
    body: [[tank([[-0.43, 0.05, 0.83, 0.91, 2.3], [-0.34, 0.115, 0.79, 0.985, 2.4], [-0.2, 0.148, 0.775, 1.015, 2.4], [-0.04, 0.13, 0.78, 0.985, 2.4], [0.08, 0.085, 0.8, 0.92, 2.3], [0.15, 0.05, 0.82, 0.875, 2.2]], 0.205, 0.86, 0.02, [0.09, 0.1, 0.16]), [-0.18, 0.74, -0.47, 0.18, 1.06, 0.18], 0.0145],
      [(x, y, z) => { const a = abs(x); return join(egg(a, y, z, 0.125, 0.66, 0.19, 0.026, 0.085, 0.13), egg(a, y, z, 0.12, 0.62, 0.12, 0.02, 0.05, 0.07), 0.03); }, [-0.17, 0.54, 0.02, 0.17, 0.78, 0.35], 0.013], [(W) => W.guard(AXLE.rear, 0.392, -0.75, 1.2, 0.088, 0.066, 0xffffff, PAINT), 0]] },
  kestrel: { front: { usd: true, clip: true, fairing: true }, wheel: { spokes: 'five', color: 0x23262c }, twinspar: true, frame: 0x8f969f, cyl: [[-0.45, -0.1, 0.3, 0.13]], radiator: true, tail: [0.985, 0.915], fairing: true,
    pipes: [{ header: [[0.06, 0.6, -0.28], [0.08, 0.45, -0.37], [0.08, 0.26, -0.26], [0.09, 0.235, 0.0], [0.15, 0.3, 0.27], [0.185, 0.41, 0.42]], can: [[0.185, 0.405, 0.4], [0.2, 0.56, 0.86]], rows: can, color: 0x9a7a5a, canColor: 0x2b2e34 }, { header: [[-0.06, 0.6, -0.28], [-0.08, 0.45, -0.37], [-0.07, 0.26, -0.26], [0.02, 0.24, 0.0], [0.1, 0.27, 0.2]], color: 0x9a7a5a }] },
  marut: { front: { lamp: 'round', usd: true }, wheel: { spokes: 'seven', color: GOLD }, fins: true, frame: 0x17181c, cyl: [[-0.5, -0.09, 0.33, 0.105], [0.42, 0.07, 0.33, 0.1]], tail: [0.925, 0.84], engine: 0x25282d,
    pipes: [[0.0, 0], [0.09, 1]].map(([dy, i]) => ({ header: i ? [[0.05, 0.66, 0.2], [0.14, 0.62, 0.24], [0.18, 0.5, 0.24], [0.19, 0.42, 0.34]] : [[0.05, 0.62, -0.32], [0.09, 0.5, -0.42], [0.14, 0.33, -0.33], [0.17, 0.28, -0.05], [0.185, 0.3, 0.3]], can: [[0.188, 0.3 + dy * 1.35, 0.27], [0.205, 0.37 + dy * 1.35, 0.9]], rows: can, color: 0x7e6a58, canColor: 0x1b1c20 })),
    seat: (x, y, z) => T([[0.06, 0.07, 0.8, 0.875, 2.6], [0.2, 0.14, 0.78, 0.865, 2.8], [0.38, 0.145, 0.79, 0.88, 2.8], [0.5, 0.12, 0.82, 0.94, 2.6], [0.66, 0.085, 0.86, 0.95, 2.4], [0.74, 0.05, 0.88, 0.935, 2.2]])(x, y, z),
    body: [[tank([[-0.45, 0.07, 0.8, 0.9, 2.5], [-0.35, 0.165, 0.75, 1.0, 2.7], [-0.2, 0.185, 0.735, 1.045, 2.6], [-0.04, 0.14, 0.75, 1.01, 2.5], [0.08, 0.08, 0.78, 0.92, 2.3], [0.14, 0.045, 0.8, 0.875, 2.2]], 0.225, 0.85, 0.05, [0.11, 0.12, 0.17]), [-0.21, 0.7, -0.49, 0.21, 1.09, 0.17], 0.0155],
      [(W) => { both((s) => { W.panel([[[0.11, 0.6, -0.5], [0.15, 0.68, -0.52], [0.14, 0.76, -0.5]], [[0.165, 0.56, -0.4], [0.212, 0.68, -0.41], [0.185, 0.82, -0.4]], [[0.18, 0.64, -0.26], [0.212, 0.72, -0.27], [0.19, 0.82, -0.28]], [[0.172, 0.745, -0.14], [0.186, 0.77, -0.15], [0.178, 0.8, -0.16]]], s, 0xffffff, PAINT, { nu: 9, nv: 12 }); W.panel([[[0.12, 0.5, -0.45], [0.15, 0.56, -0.46], [0.15, 0.61, -0.45]], [[0.15, 0.5, -0.37], [0.19, 0.55, -0.38], [0.185, 0.6, -0.37]]], s, 0x17181c, GLOSS, { nu: 5, nv: 5 }); }); W.block([0, 0.6, -0.4], [0.14, 0.12, 0.016], 0.005, 0x15171b, CAST, 0.25); }, 0], [T([[0.42, 0.06, 0.78, 0.84, 2.6], [0.6, 0.1, 0.81, 0.895, 2.6], [0.76, 0.075, 0.86, 0.94, 2.4], [0.85, 0.035, 0.91, 0.945, 2.2]]), [-0.13, 0.74, 0.38, 0.13, 0.98, 0.9], 0.0135], [(W) => W.guard(AXLE.rear, 0.38, -0.9, 0.75, 0.085, 0.06, BLACK, PLASTIC), 0], [(x, y, z) => { const S2 = T([[-0.42, 0.03, 0.27, 0.36, 2.6], [-0.34, 0.11, 0.2, 0.4, 2.8], [-0.12, 0.13, 0.18, 0.29, 2.8], [0.1, 0.11, 0.18, 0.24, 2.6]]); return S2(x, y, z); }, [-0.16, 0.14, -0.46, 0.16, 0.44, 0.14], 0.0145]] },
};
/** Bodywork of a sports bike: `v` moves the lines about so that no two are the same. */
function sport(o, v) {
  o.seat = T([[0.07, 0.065, 0.79, 0.86, 2.6], [0.18, 0.13, 0.78, 0.862, 2.8], [0.36, 0.14, 0.8, 0.872, 2.8], [0.47, 0.11, 0.83, 0.93, 2.6], [0.52, 0.09, 0.86, 0.95, 2.4]]);
  o.body = [
    [tank([[-0.42, 0.09, 0.84, 0.93, 2.5], [-0.33, 0.155, 0.78, 1.01, 2.7], [-0.2, 0.17, 0.75, 1.045, 2.7], [-0.05, 0.14, 0.75, 1.01, 2.5], [0.07, 0.08, 0.78, 0.915, 2.4], [0.13, 0.05, 0.8, 0.87, 2.2]], 0.215, 0.85, 0.05, [0.1, 0.12, 0.17]), [-0.2, 0.71, -0.46, 0.2, 1.09, 0.17], 0.0155],
    [(W) => {
      const L = (rows, f) => rows.map((r, j) => r.map((p, i) => f(p, i, j))); both((s) => {
        W.panel(COWL, s, 0xffffff, PAINT, { nu: 12, nv: 20 }); W.panel(SIDE.map((r) => r.map(([x, y, z]) => [x, y + (y < 0.3 ? v.low - 0.27 : 0), z])), s, 0xffffff, [1, 0.17, 0.12], { nu: 12, nv: 18 });
        /* a black layer behind the slash between them, and its lip */
        W.panel([[[0.13, 0.55, -0.5], [0.165, 0.64, -0.53], [0.15, 0.72, -0.56]], [[0.165, 0.56, -0.38], [0.196, 0.66, -0.38], [0.19, 0.75, -0.4]], [[0.165, 0.5, -0.2], [0.185, 0.62, -0.2], [0.18, 0.76, -0.25]]], s, 0x121317, [0, 0.45, 0.1], { nu: 5, nv: 7 });
        W.panel([[[0.226, 0.64, -0.47], [0.238, 0.652, -0.475], [0.226, 0.668, -0.47]], [[0.236, 0.672, -0.36], [0.25, 0.684, -0.365], [0.236, 0.7, -0.36]], [[0.21, 0.72, -0.22], [0.222, 0.728, -0.225], [0.21, 0.738, -0.22]]], s, 0x16171b, GLOSS, { nu: 4, nv: 8 });
        W.egg([s * 0.29, 1.085, -0.6], [0.07, 0.03, 0.034], 0x17181c, GLOSS, 16); W.egg([s * 0.29, 1.085, -0.576], [0.062, 0.025, 0.014], 0xaebfd0, [0, 0.03, 1], 16);
        for (const [y, z, x] of [[0.84, -0.4, 0.236], [0.72, -0.47, 0.213], [0.36, -0.25, 0.213], [0.3, 0.06, 0.18], [0.56, -0.36, 0.236]]) W.egg([s * x, y, z], [0.004, 0.0075, 0.0075], 0xb9bec6, BRUSH, 8);
      });
      /* across the middle: beak, chin, belly */
      const bridge = (i, k) => COWL.slice(0, 4).map((r) => { const [x, y, z] = r[i]; return [[x, y, z], [x * 0.5, y + k, z], [0, y + k * 1.3, z], [-x * 0.5, y + k, z], [-x, y, z]]; }); W.panel(bridge(3, 0.012), -1, 0xffffff, PAINT, { nu: 10, nv: 12 }); W.panel(bridge(0, -0.012), 1, 0x121317, PLASTIC, { nu: 6, nv: 8 });
      W.panel(SIDE.slice(1).map((r) => { const [x, y0, z] = r[0], y = y0 + v.low - 0.27; return [[x, y, z], [x * 0.5, y - 0.012, z], [0, y - 0.016, z], [-x * 0.5, y - 0.012, z], [-x, y, z]]; }), 1, 0x121317, PLASTIC, { nu: 6, nv: 10 }); W.block([0, 0.86, -0.56], [0.09, 0.045, 0.02], 0.01, 0x0b0c0e, [0, 0.12, 0.1], -0.5); void L;
    }, 0],
    [T([[0.4, 0.055, 0.81, 0.865, 1.9], [0.52, 0.092, 0.85, 0.94, 1.7], [0.66, 0.088, 0.915, 1.0, 1.55], [0.8, 0.058, 0.972, 1.03 + v.tail, 1.5], [0.93, 0.014, 1.012, 1.032 + v.tail, 1.6]]), [-0.13, 0.76, 0.36, 0.13, 1.1, 0.97], 0.0135], [T([[0.36, 0.05, 0.74, 0.82, 2.4], [0.55, 0.062, 0.79, 0.88, 2.4], [0.74, 0.05, 0.88, 0.95, 2.4], [0.87, 0.02, 0.96, 0.99, 2.2]]), [-0.1, 0.7, 0.32, 0.1, 1.0, 0.92], 0.0145, 0x141518, PLASTIC],
    [(W) => {
      W.sheet((u, q) => { const a = (u - 0.5) * 2 * (1.12 + q * 0.1), w = 0.155 + q * 0.035, z = -0.8 + q * 0.34, y = 0.985 + q * 0.215 + Math.sin(q * 3.14) * 0.028; return [Math.sin(a) * w, y - (1 - Math.cos(a)) * 0.11 - (abs(u - 0.5) * 2) ** 6 * q * 0.03, z + (1 - Math.cos(a)) * 0.12]; }, 16, 10, 0.004, 0x1b2733, [0, 0.04, 0.4]); }, 0],
  ]; o.extra = (W) => { both((s) => W.pipe([[s * 0.13, 1.02, -0.62], [s * 0.24, 1.08, -0.6]], 0.008, BLACK, GLOSS, 4, 6)); if (v.wings) both((s) => { W.sheet((u, q) => [s * (0.19 + (s > 0 ? u : 1 - u) * 0.09), 0.775 - (s > 0 ? u : 1 - u) * 0.03 + Math.sin(q * 3.14) * 0.01, -0.79 + q * 0.12], 5, 5, 0.006, 0x17181c, GLOSS); }); W.guard(AXLE.rear, 0.372, -1.1, 0.3, 0.08, 0.06, BLACK, PLASTIC); }; return o;
}
sport(S.kestrel, { n: 0, low: 0.27, vent: 0.09, eye: 0, tail: 0.0 });
S.tandav = sport({ front: { usd: true, clip: true, fairing: true }, wheel: { spokes: 'seven', color: 0x15161a }, twinspar: true, frame: 0x1b1c20, cover: 0xa87a2a, cyl: [[-0.45, -0.1, 0.3, 0.14]], radiator: true, tail: [1.01, 0.925], fairing: true,
  pipes: [1, -1].map((s) => ({ header: [[s * 0.06, 0.6, -0.28], [s * 0.08, 0.45, -0.37], [s * 0.08, 0.26, -0.26], [s * 0.09, 0.24, 0.0], [s * 0.13, 0.4, 0.28], [s * 0.1, 0.72, 0.5]], can: [[s * 0.095, 0.71, 0.48], [s * 0.11, 0.86, 0.94]], rows: can, color: 0x8a7ab0, canColor: 0xb9bec8 })) }, { n: 0.035, low: 0.235, vent: 0.055, eye: 0.01, tail: 0.02, wings: true });
// Workshop builds sharing the original four chassis and their attachment points.
S.bison = {...S.bolt, classic:false, wheel:{spokes:'seven',color:GOLD},
  frame:0x43372a, engine:0x181a20, cyl:S.marut.cyl, pipes:S.marut.pipes,
  extra(W){
    both(s=>{
      W.pipe([[s*.13,.74,-.32],[s*.255,.61,-.36],[s*.25,.29,-.24],[s*.14,.25,.08]],.024,STEEL,BRUSH);
      W.block([s*.155,.658,.58],[.05,.092,.15],.035,0xffffff,PAINT,-.14);
      W.rod([s*.146,.42,.64],[s*.135,.8,.5],[[0,.023],[1,.022]],GOLD,BRUSH);
    });
    W.block([0,.99,.735],[.104,.115,.041],.04,BLACK,SOFT,-.21);
  }};
S.swift = {...S.kestrel, wheel:{spokes:'seven',color:0xd4dadc}, frame:0xe1e2dc,
  extra(W){
    S.kestrel.extra(W);
    both(s=>{
      for(let j=0;j<3;j++) W.block([s*.229,.47+j*.038,-.32],[.012,.01,.092],.007,BLACK,GLOSS,-.24);
      W.pipe([[s*.15,.64,.12],[s*.158,.77,.33],[s*.11,.895,.68]],.015,0xffffff,PAINT);
    });
  }};
S.atlas = {...S.marut, wheel:{spokes:'wire'}, frame:0x1d3028,
  extra(W){
    both(s=>{
      W.pipe([[s*.1,.79,-.3],[s*.242,.69,-.32],[s*.25,.32,-.2],[s*.125,.26,.13]],.016,ALLOY,BRUSH);
      W.block([s*.21,.741,.658],[.093,.124,.19],.026,0x384247,CAST);
      W.block([s*.21,.858,.658],[.098,.029,.193],.013,ALLOY,BRUSH);
      for(const z of [.535,.78]) W.block([s*.303,.739,z],[.008,.132,.014],.006,BLACK,RUBBER);
      W.block([s*.21,.754,.849],[.065,.017,.006],.004,0xe93c18,[-1,.23,0]);
      W.egg([s*.155,.795,-.57],[.052,.047,.04],0xffdb75,GLOSS);
    });
    W.block([0,1.075,-.523],[.128,.133,.012],.012,0x304858,SHINE,-.35);
  }};
S.nova = {...S.tandav, wheel:{spokes:'five',color:0xb79656},frame:0x942030,
  extra(W){
    S.tandav.extra(W);
    both(s=>{
      for(let j=0;j<2;j++) W.sheet((u,v)=>[s*(.17+.15*u),.65+j*.071-.056*u+.014*Math.sin(v*Math.PI),-.69+.19*v+.08*u],6,8,.01,BLACK,GLOSS);
      W.pipe([[s*.07,.946,.48],[s*.125,1.035,.72],[s*.101,1.06,.91]],.016,0xffffff,PAINT);
    });
    W.block([0,1.058,.898],[.159,.012,.044],.009,0x14171b,GLOSS,.12);
  }};
void up;

const MADE = {};
/** The parts of one machine, built once a visit. far: fewer points. */
export function bikeParts(id, far = false) { const key = id + far; return MADE[key] ??= (() => { const o = S[id] ?? S.bolt, k = far ? 2.4 : 1.4; return { body: machine(k, o), fork: front(k, { ...o.front, classic: o.classic }), front: wheel(far ? 2.8 : 1.1, o.wheel), rear: wheel(far ? 2.8 : 1.1, { ...o.wheel, rear: true }) }; })(); }
export { Works, both };
export const MODELS = Object.keys(S);
let NAMES = null;
/** What is written on the side of each. */
function names() { if (NAMES) return NAMES; const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; [['Bolt', 'italic 700 104px Georgia, serif'], ['KESTREL', 'italic 900 98px "Arial Black", Bahnschrift, sans-serif'], ['MARUT', '800 104px Bahnschrift, sans-serif'], ['TANDAV', 'italic 900 100px "Arial Black", Bahnschrift, sans-serif'], ...['BISON','SWIFT','ATLAS','NOVA'].map(n=>[n,'italic 900 100px sans-serif'])].forEach(([t, f], i) => { g.font = f; g.fillText(t, 256, 64 + i * 128, 490); }); NAMES = new THREE.CanvasTexture(c); NAMES.anisotropy = 4; return NAMES; }
/** One material for all of it. The paint takes the rider's colour and a stripe of `trim` in the machine's own pattern. */
export function bikeMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }); m.onBeforeCompile = (s) => {
    s.uniforms.names = { value: names() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iWear; varying float vWear; attribute vec3 color, surf, iTrim; attribute vec4 iPaint; varying vec3 vR, vCol, vS, vN; flat varying vec4 cP; flat varying vec3 cT;').replace('#include <begin_vertex>', 'vWear=iWear; vR = position; vCol = color; vS = surf; vN = normal; cP = iPaint; cT = iTrim; vec3 transformed = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR, vCol, vS, vN; flat varying vec4 cP; flat varying vec3 cT; varying float vWear; uniform sampler2D names; float bR, bM; vec3 glow; float ed(float d){ return smoothstep(.0013, -.0013, d); } float gr(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }')
      .replace('#include <color_fragment>', `{ vec3 c = vCol; bR = vS.y; bM = vS.z; glow = vec3(0.); float x = abs(vR.x), y = vR.y, z = vR.z, w = mod(cP.w,4.), sd = vR.x > 0. ? -1. : 1.;
          vec4 R = w < .5 ? vec4(-.17, .905, .2, 0.) : w < 1.5 ? vec4(-.225, .475, .235, -.42) : w < 2.5 ? vec4(-.2, .93, .22, 0.) : vec4(-.225, .475, .225, -.42); vec2 q2 = vec2((z - R.x), y - R.y - (z - R.x) * -R.w); vec2 uv = vec2(sd * q2.x / R.z + .5, q2.y / (R.z * .25) + .5); float ink = 0.; if (true) { vec2 g = clamp(uv, 0., 1.); ink = texture2D(names, vec2(g.x, (g.y + 7. - floor(cP.w + .5)) * .125)).r; if (uv != g) ink = 0.; }
          if (vS.x > .5) { c = cP.rgb; bR = .2; bM = .3; float fl = gr(floor(vR * 900.)); c *= .9 + .22 * fl;
          if (w < .5) { if (y > .7 && z < .2) { float r = length(vec2((z + .17) * .5, y - .9)); c = mix(c, vec3(.55, .56, .58), ed(max(y - .865 + z * .06, -z - .36)) * .0); c = mix(c, cT, ed(abs(y - .845 - (z + .17) * (z + .17) * .8) - .0028)); c = mix(c, cT, ed(abs(x - .03) - .0025)); } if (y < .75 && z > -.05 && z < .4) c = mix(c, cT, ed(abs(y - .6) - .002)); if (z > .4) c = mix(c, cT, ed(abs(x - .055) - .0025)); c = mix(c, cT, ink); }
          else if (w < 1.5 || w > 2.5) { bool v2 = w > 2.; if (z < -.3 && y > .68) { float q = y - .71 - (z + .95) * .33; c = mix(c, vec3(.012), ed(q)); c = mix(c, cT, ed(abs(q - .007) - .0045)); } if (y < .68 && z < .25) { float q = y - .33 + (z + .1) * .42; c = mix(c, vec3(.012), ed(q)); c = mix(c, cT, ed(abs(q - .02) - .006)); if (v2) c = mix(c, vec3(.012), ed(abs(q - .16) - .02)); c = mix(c, cT, ink); } if (z > .4) c = mix(c, vec3(.012), ed(y - .9 - (z - .5) * .3)); if (z > -.42 && z < .15 && y > .72 && x < .2) { c = mix(c, vec3(.012), ed(x - .045) * step(.9, y)); c = mix(c, cT, ed(abs(x - .05) - .003) * step(.9, y)); }
            if (z < -.7 && y < .88) { float q = y - .782 - (x - .03) * (v2 ? .62 : .42), ends = max(.032 - x, x - .152); float lens = max(abs(q) - .021 + max(0., x - .09) * .12, ends); if (lens < .0035) { c = vec3(.01); bR = .25; bM = 0.; } if (lens < 0.) { c = vec3(.03, .035, .045); bR = .04; bM = .5; float led = max(abs(q + .012) - .0035, ends + .006); glow = vec3(1., .97, .9) * 2.2 * ed(led); float d = length(vec2(x - .075, q - .003)); glow += vec3(.95, .97, 1.) * (ed(d - .0095) * 1.6); } if (x < .021 && y < .835) { c = vec3(.01); bR = .8; bM = 0.; } } }
          else { c = mix(c, vec3(.014), ed(x - .058) * step(.8, y)); c = mix(c, cT, ed(abs(x - .064) - .003) * step(.8, y)); if (y < .5) c = vec3(.014); if (y < .8 && z < 0.) c = mix(c, cT, ed(abs(y - .665 - z * .1) - .003)); c = mix(c, cT, ink * step(.8, y)); } }
          else if (vS.y > .85 && vS.z < .01 && y > -.4 && length(vec2(y, z)) > .2 && length(vec2(y, z)) < .34 && x < .1) { /* tyre: grooves on the crown, wear in the middle */
            float a = atan(z, y), r = length(vec2(y, z)); if (r > .285) { float t = fract(a * 4.456 + x * 7.), g = ed((abs(t - .5) - .045) * .05) * step(.012, x) * step(x, .058); t = fract(a * 4.456 + .5 - x * 5.); g = max(g, ed((abs(t - .5) - .03) * .05) * step(.03, x)); c *= 1. - .75 * g; bR = mix(.72, .95, g); c *= 1. + .35 * smoothstep(.02, .0, x); } else { float l = abs(fract(r * 160.) - .5); c *= .9 + .25 * l; } }
          if(vS.x< -1.5){
            float base=w<.5?.86:w<1.5?.985:w<2.5?.925:1.01;
            vec2 p=vec2(vR.x,y-base+.125);
            // Stencilled 07 and two vertical race stripes.
            float ring=abs(length(vec2(p.x+.024,p.y*.76))-.017)-.004;
            float seven=min(max(abs(p.x-.024)-.018,abs(p.y-.021)-.004),max(abs(p.x-.024-p.y*.5)-.005,abs(p.y)-.023));
            c=mix(c,vec3(.008),ed(min(ring,seven))); if(x>.055)c=cP.rgb;
          }else if(vS.x<-.5) glow=vec3(1.,.02,.003)*1.65;
          if(vWear>0. && vS.x>.5 && x>.075) {
            float mark=gr(floor(vec3(vR.x*16.,(y+z*.31)*390.,z*11.)));
            float scratch=smoothstep(.96-vWear*.26,1.,mark);
            c=mix(c,vec3(.42,.4,.37),scratch); bR+=.28*scratch;
          }
          float dirt = smoothstep(.62, .2, y) * step(.0, y) * (.35 + .65 * gr(floor(vR * 260.))) * .32; c = mix(c, vec3(.10, .085, .065), dirt * (vS.z > .8 ? .35 : .6)); bR = mix(bR, .8, dirt * .5);
        diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  }; return m;
}
/** Every bike of a race. Only the machines that are riding are built. */
export class Garage {
  constructor(scene, ids, most) {
    this.mat = bikeMaterial(); this.sets = {}; for (const id of new Set(ids.map((x) => (S[x] ? x : 'bolt')))) this.sets[id] = [false, true].map((far) => { const P = bikeParts(id, far), o = {}; for (const k in P) { const g = new THREE.InstancedBufferGeometry(); g.index = P[k].index; for (const a in P[k].attributes) g.setAttribute(a, P[k].attributes[a]); for (const [a, z] of [['iPaint', 4], ['iTrim', 3], ['iWear',1]]) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(most * z), z).setUsage(THREE.DynamicDrawUsage)); const I = new THREE.InstancedMesh(g, this.mat, most); I.count = 0; I.frustumCulled = false; I.castShadow = !far; I.receiveShadow = false; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(I); o[k] = I; } return o; });
  }
  begin() { for (const id in this.sets) for (const o of this.sets[id]) for (const k in o) o[k].count = 0; }
  draw(bike, look, lod, body, fork, front, rear) { const id = this.sets[bike.id] ? bike.id : Object.keys(this.sets)[0], o = this.sets[id][lod], style = MODELS.indexOf(id), m = { body, fork, front, rear }; for (const k in o) { const I = o[k], i = I.count++; I.setMatrixAt(i, m[k]); I.geometry.attributes.iWear.setX(i,(bike.wear||0)/100); C.set(bike.paint).multiplyScalar(0.72); I.geometry.attributes.iPaint.setXYZW(i, C.r, C.g, C.b, style); C.set(look.trim ?? 0xffffff); if (bike.paint === look.trim) C.set(look.jacket); I.geometry.attributes.iTrim.setXYZ(i, C.r, C.g, C.b); } }
  end() { for (const id in this.sets) for (const o of this.sets[id]) for (const k in o) { const I = o[k]; I.visible = I.count > 0; if (!I.count) continue; I.geometry.instanceCount = I.count; I.instanceMatrix.needsUpdate = true; I.geometry.attributes.iWear.needsUpdate = I.geometry.attributes.iPaint.needsUpdate = I.geometry.attributes.iTrim.needsUpdate = true; } }
}
/** For the model viewer. */
export function showBike(scene, id, x, trim = 0xffffff, far = false) {
  const n = MODELS[id], paint = [0x9c1d14, 0x1552b0, 0x3a4048, 0x3b1478,0xe47125,0x00ac9a,0x789a42,0xee244d][id], P = bikeParts(n, far), mat = bikeMaterial(); let tri = 0; for (const [k, z, y] of [['body', 0, 0], ['fork', 0, 0], ['front', AXLE.front, WHEEL], ['rear', AXLE.rear, WHEEL]]) { const g = new THREE.InstancedBufferGeometry(); g.index = P[k].index; for (const a in P[k].attributes) g.setAttribute(a, P[k].attributes[a]); C.set(paint); g.setAttribute('iWear', new THREE.InstancedBufferAttribute(new Float32Array(1),1)); g.setAttribute('iPaint', new THREE.InstancedBufferAttribute(new Float32Array([C.r, C.g, C.b, id]), 4)); C.set(trim); g.setAttribute('iTrim', new THREE.InstancedBufferAttribute(new Float32Array([C.r, C.g, C.b]), 3)); g.instanceCount = 1; const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.frustumCulled = false; scene.add(m); tri += g.index.count / 3; if (k === 'body') console.log(n, k, g.index.count / 3); } return tri;
}
