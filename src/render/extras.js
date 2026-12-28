import * as THREE from 'three';
import { Shape } from './shapes.js';
import { RAMP } from '../sim/fun.js';

/** Ramps, and what can be picked up. Rides along `lamps` for its glow. */
const P = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), MOST = 40;
const GLOW = { cash: [1, 0.72, 0.18, 1.1, 0.35], flame: [1, 0.36, 0.08, 2.6, 0.6], heart: [0.3, 1, 0.5, 2.4, 0.5], parcel: [0.2, 0.9, 1, 3, 0.65] };

function ramp() {
  const S = new Shape(), { len: L, h: H, w: W } = RAMP, a = Math.atan(H / L), n = 14, step = Math.hypot(L, H) / n;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; for (const s of [-1, 1]) S.box(W * 0.98, 0.07, step * 1.01, (i >> 1) % 2 ? 0xffb000 : 0x1c1a1c, { at: [s * W * 0.5, H * t - 0.03, -L * t], turn: [a, 0, 0] }); }
  for (const s of [-1, 1]) {
    S.bar([s * W, 0.02, 0], [s * W, H + 0.02, -L], 0.055, 0xff5d4a); S.bar([s * W, 0.05, -L * 0.3], [s * W, 0.05, -L], 0.045, 0x8d949a);
    for (const t of [0.35, 0.55, 0.75, 0.98]) S.bar([s * W, 0, -L * t], [s * W, H * t, -L * t], 0.045, 0x8d949a); for (const t of [0.35, 0.55, 0.75]) S.bar([s * W, 0.05, -L * (t + 0.22)], [s * W, H * t, -L * t], 0.03, 0x6d747a);
  }
  S.bar([-W, H * 0.5, -L * 0.98], [W, H * 0.5, -L * 0.98], 0.04, 0x8d949a); return S.done();
}
const SHAPES = {
  cash: () => new Shape().tube(0.34, 0.34, 0.07, 0xffc02a, { turn: [Math.PI / 2, 0, 0] }, 22).tube(0.25, 0.25, 0.09, 0xffe08a, { turn: [Math.PI / 2, 0, 0] }, 22).box(0.24, 0.04, 0.1, 0xc07a08, { at: [0, 0.1, 0] }).box(0.24, 0.04, 0.1, 0xc07a08, { at: [0, 0.02, 0] }).box(0.05, 0.22, 0.1, 0xc07a08, { at: [0.02, -0.06, 0], turn: [0, 0, 0.6] }).done(),
  flame: () => new Shape().tube(0.2, 0.2, 0.62, 0xe8431a, {}, 18).ball(0.2, 0xe8431a, { at: [0, 0.31, 0], scale: [1, 0.7, 1] }, 18, 10).ball(0.2, 0x2a2c32, { at: [0, -0.31, 0], scale: [1, 0.4, 1] }, 18, 8).tube(0.07, 0.07, 0.16, 0xd9dee6, { at: [0, 0.48, 0] }, 12).tube(0.206, 0.206, 0.1, 0xffc02a, { at: [0, 0.12, 0] }, 18).tube(0.206, 0.206, 0.04, 0xffc02a, { at: [0, -0.12, 0] }, 18).done(),
  heart: () => new Shape().box(0.62, 0.5, 0.26, 0xf6f4ee).box(0.36, 0.12, 0.3, 0x18a85a).box(0.12, 0.36, 0.3, 0x18a85a).box(0.2, 0.06, 0.08, 0x2a2c32, { at: [0, 0.29, 0] }).done(),
  parcel: () => new Shape().box(0.7, 0.52, 0.52, 0xb98248, { shade: 0.15 }).box(0.14, 0.54, 0.54, 0x27b3a4).box(0.72, 0.1, 0.54, 0x27b3a4).done(),
};
export class Extras {
  constructor(scene, race, theme) {
    this.race = race; this.t = 0; this.night = !!theme.night; const lit = this.night ? 0.55 : 0.18, skin = () => { const x = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }); x.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${lit.toFixed(2)};`); }; x.customProgramCacheKey = () => 'extras' + lit; return x; };
    const inst = (g, n) => { const I = new THREE.InstancedMesh(g, this.mat, n); I.frustumCulled = false; I.castShadow = true; I.receiveShadow = true; I.count = 0; scene.add(I); return I; }; this.mat = skin();
    if (race.ramps.length) { this.ramps = inst(ramp(), race.ramps.length); race.ramps.forEach((r, i) => { race.track.place(r.s, r.d, P); this.ramps.setMatrixAt(i, m.compose(v.set(P.x, P.y + 0.03, P.z), q.setFromEuler(e.set(Math.atan(P.g), -P.h, 0)), one)); }); this.ramps.count = race.ramps.length; this.ramps.receiveShadow = false; }
    this.sets = {}; for (const k of new Set(race.items.map((o) => o.kind))) this.sets[k] = inst(SHAPES[k](), MOST);
  }
  update(dt, lamps) {
    this.t += dt; const R = this.race, s = R.player.s; for (const k in this.sets) this.sets[k].count = 0;
    for (const o of R.items) { if (o.got || o.s < s - 12) continue; if (o.s > s + 260) break; const I = this.sets[o.kind]; if (I.count >= MOST) continue; if (o.x === undefined) { R.track.place(o.s, o.d, P); o.x = P.x; o.y = P.y + o.h; o.z = P.z; }
      const y = o.y + Math.sin(this.t * 3 + o.s) * 0.07; I.setMatrixAt(I.count++, m.compose(v.set(o.x, y, o.z), q.setFromEuler(e.set(0, this.t * 2.6 + o.s * 0.2, 0)), one)); const G = GLOW[o.kind]; if (o.s < s + 170) lamps.push({ x: o.x, y, z: o.z, size: G[3], r: G[0], g: G[1], b: G[2], a: G[4] * (this.night ? 1 : 0.6) }); }
    for (const k in this.sets) { const I = this.sets[k]; I.visible = I.count > 0; I.instanceMatrix.needsUpdate = true; }
    const on = 0.35 + 0.35 * Math.sin(this.t * 7); for (const r of R.ramps) if (r.s > s - 10 && r.s < s + 320) for (const z of [-1, 1]) { R.track.place(r.s, r.d + z * r.w, P); lamps.push({ x: P.x, y: P.y + 0.25, z: P.z, size: 1.5, r: 1, g: 0.55, b: 0.1, a: on + 0.2 }); }
  }
  dispose() { this.mat.dispose(); }
}
