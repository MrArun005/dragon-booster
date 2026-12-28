import * as THREE from 'three';
/**
 * Clay. A shape is a function giving the distance to its surface (negative
 * inside); shapes are pressed together with a soft join, and `skin` lays a
 * mesh over the result. Nothing here is a box or a cylinder unless asked.
 */
export const ln = (x, y, z) => Math.sqrt(x * x + y * y + z * z), cl = (x, a, b) => (x < a ? a : x > b ? b : x), ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Join, with a fillet of about k. */
export const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Take b away from a, with a soft edge. */
export const carve = (a, b, k) => -join(-a, b, k);
export const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => { const px = x - cx, py = y - cy, pz = z - cz, k = ln(px / rx, py / ry, pz / rz), g = ln(px / (rx * rx), py / (ry * ry), pz / (rz * rz)); return g < 1e-6 ? -Math.min(rx, ry, rz) : k * (k - 1) / g; };
export const brick = (x, y, z, cx, cy, cz, hx, hy, hz, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r; return ln(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
/** A disc on an axle along x. */
export const disc = (x, y, z, cx, cy, cz, r, hw, e) => { const a = Math.hypot(y - cy, z - cz) - r + e, b = Math.abs(x - cx) - hw + e; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - e; };
/** A smooth curve through evenly spaced values. */
export const curve = (L, t) => { const n = L.length - 1, u = cl(t, 0, 1) * n, i = Math.min(n - 1, u | 0), f = u - i, b = L[i], c = L[i + 1], a = L[i - 1] ?? 2 * b - c, d = L[i + 2] ?? 2 * c - b; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
/** A limb from A to B whose thickness follows `R`. */
export const limb = (x, y, z, A, B, R) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], t = cl((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return ln(px - bx * t, py - by * t, pz - bz * t) - (R.length ? curve(R, t) : R); };
/** Cross-sections stacked along one axis. rows: [at, halfWidth, low, high, squareness]; u is across, v up, w along. */
export function stack(rows) {
  const n = rows.length; return (u, v, w) => {
    let i = 0; while (i < n - 2 && w > rows[i + 1][0]) i++; const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n - 1, i + 2)], L = c[0] - b[0], t = cl((w - b[0]) / L, 0, 1);
    const at = (k, z = 0) => { const B = b[k] ?? z, C = c[k] ?? z, m0 = i === 0 ? C - B : (C - (a[k] ?? z)) / (c[0] - a[0]) * L, m1 = i === n - 2 ? C - B : ((d[k] ?? z) - B) / (d[0] - b[0]) * L, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * B + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * C + (t3 - t2) * m1; };
    const W = Math.max(0.004, at(1)), lo = at(2), hi = Math.max(lo + 0.008, at(3)), H = (hi - lo) / 2, p = Math.max(1.4, at(4, 2.4)), x = Math.abs(u) / W, y = Math.abs(v - (lo + hi) / 2) / H, k = (x ** p + y ** p) ** (1 / p), side = (k - 1) * Math.min(W, H), end = Math.max(rows[0][0] - w, w - rows[n - 1][0]);
    return end > 0 ? Math.hypot(Math.max(side, 0), end) : Math.max(side, end * 1.0);
  };
}

/** Surface nets over `f` inside `box` [x0,y0,z0,x1,y1,z1] with cells of `h`. */
export function skin(f, box, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((box[i + 3] - box[i]) / h) + 1), [X, Y, Z] = n, v = new Float32Array(X * Y * Z), at = (i, j, k) => i + X * (j + Y * k), B = 4;
  for (let k = 0; k < Z; k += B) for (let j = 0; j < Y; j += B) for (let i = 0; i < X; i += B) {
    const c = f(box[0] + (i + 1.5) * h, box[1] + (j + 1.5) * h, box[2] + (k + 1.5) * h), far = Math.abs(c) > h * 5.2; for (let c2 = k; c2 < Math.min(k + B, Z); c2++) for (let b = j; b < Math.min(j + B, Y); b++) for (let a = i; a < Math.min(i + B, X); a++) v[at(a, b, c2)] = far ? c : f(box[0] + a * h, box[1] + b * h, box[2] + c2 * h);
  }
  const id = new Int32Array(v.length).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let m = 0, x = 0, y = 0, z = 0; for (let e = 0; e < 12; e++) { const ax = e >> 2, p = e & 1, q = (e >> 1) & 1, o = ax === 0 ? [0, p, q] : ax === 1 ? [p, 0, q] : [p, q, 0], s = v[at(i + o[0], j + o[1], k + o[2])], t = v[at(i + o[0] + (ax === 0), j + o[1] + (ax === 1), k + o[2] + (ax === 2))]; if (s < 0 === t < 0) continue; const r = s / (s - t); x += o[0] + (ax === 0 ? r : 0); y += o[1] + (ax === 1 ? r : 0); z += o[2] + (ax === 2 ? r : 0); m++; }
    if (!m) continue; let px = box[0] + (i + x / m) * h, py = box[1] + (j + y / m) * h, pz = box[2] + (k + z / m) * h, gx, gy, gz; const E = h * 0.35;
    for (let s = 0; s < 2; s++) { gx = f(px + E, py, pz) - f(px - E, py, pz); gy = f(px, py + E, pz) - f(px, py - E, pz); gz = f(px, py, pz + E) - f(px, py, pz - E); const g = ln(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g; if (!s) { const d = cl(f(px, py, pz), -h * 0.4, h * 0.4); px -= gx * d; py -= gy * d; pz -= gz * d; } }
    id[at(i, j, k)] = pos.length / 3; pos.push(px, py, pz); nor.push(gx, gy, gz);
  }
  const quad = (a, b, c, d, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const s = v[at(i, j, k)] < 0; if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
