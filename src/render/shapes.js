import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Building things out of simple solids, coloured per vertex and merged into one geometry. */
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export class Shape {
  constructor() { this.list = []; }
  add(geo, color, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], shade = 0 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...scale))); C.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3), y = g.attributes.position; g.computeBoundingBox(); const lo = g.boundingBox.min.y, hi = Math.max(lo + 1e-3, g.boundingBox.max.y);
    for (let i = 0; i < n; i++) { const k = 1 - shade * (1 - (y.getY(i) - lo) / (hi - lo)); c[i * 3] = C.r * k; c[i * 3 + 1] = C.g * k; c[i * 3 + 2] = C.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.list.push(g); return this;
  }
  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  tube(r1, r2, len, color, o, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r2, len, seg), color, o); }
  ball(r, color, o, a = 12, b = 8) { return this.add(new THREE.SphereGeometry(r, a, b), color, o); }
  /** A bar between two points. */
  bar(a, b, r, color, r2 = r, seg = 7) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return this.add(g, color, { at: A.add(B).multiplyScalar(0.5).toArray() });
  }
  lathe(points, color, o, seg = 12) { return this.add(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg), color, o); }
  /** Cross-sections along Z joined into a smooth hull: [z, halfWidth, bottom, top, roundness]. */
  hull(rows, color, o = {}, seg = 14) {
    const pos = [], idx = []; for (const [z, w, lo, hi, r = 2.6] of rows) for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c) * Math.abs(c) ** (2 / r) * w, (lo + hi) / 2 + Math.sign(s) * Math.abs(s) ** (2 / r) * (hi - lo) / 2, z); }
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < seg; i++) { const a = k * seg + i, b = k * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
    for (const [k, f] of [[0, 1], [rows.length - 1, 0]]) { const at = pos.length / 3, [z, , lo, hi] = rows[k]; pos.push(0, (lo + hi) / 2, z); for (let i = 0; i < seg; i++) { const a = k * seg + i, b = k * seg + (i + 1) % seg; f ? idx.push(at, a, b) : idx.push(at, b, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return this.add(g, color, o);
  }
  done() { const g = mergeGeometries(this.list); for (const x of this.list) x.dispose(); this.list = []; g.computeBoundingSphere(); return g; }
}
