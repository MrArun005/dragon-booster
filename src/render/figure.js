import { face as humanFace, HAIR } from './folk.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brick, carve, cl, disc, egg, join, limb, ln, skin, ss, stack } from './sculpt.js';

/**
 * A rider, sculpted once and bent by a skeleton. The body (jacket and trousers)
 * is one skin; helmet, hands and boots are solid pieces on the ends of it.
 * What is cloth, armour, zip or stripe is decided per pixel, so edges stay sharp.
 */
const norm = (v) => { const l = ln(...v); return v.map((x) => x / l); }, to = (a, d, l) => a.map((x, i) => x + d[i] * l);
/** The pose it is sculpted in: half way between sitting on a bike and running. Same order as J in people.js. */
export const REST = (() => {
  const s = [0.19, 0.5, 0], h = [0.1, -0.02, 0], e = to(s, norm([0.42, -0.66, -0.62]), 0.3), w = to(e, norm([0.02, -0.18, -1]), 0.28), k = to(h, norm([0.24, -0.42, -0.88]), 0.43), f = to(k, norm([0, -1, 0.06]), 0.44), L = (v) => [-v[0], v[1], v[2]];
  return [[0, 0, 0], [0, 0.5, 0], [0, 0.765, -0.1], L(s), s, L(e), e, L(w), w, L(h), h, L(k), k, L(f), f];
})();
const [, , , , S, , E, , W, , H, , K, , F] = REST, sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TORSO = stack([[-0.12, 0.09, -0.06, 0.11, 2.2], [-0.05, 0.152, -0.095, 0.142, 2.4], [0.03, 0.163, -0.105, 0.128, 2.4], [0.13, 0.148, -0.11, 0.1, 2.4], [0.25, 0.166, -0.122, 0.108, 2.5], [0.37, 0.19, -0.13, 0.122, 2.6], [0.46, 0.185, -0.112, 0.118, 2.5], [0.52, 0.12, -0.075, 0.092, 2.2], [0.57, 0.072, -0.06, 0.07, 2], [0.64, 0.062, -0.066, 0.052, 2]]);
const ARMR = [0.074, 0.066, 0.064, 0.058, 0.053], FORER = [0.055, 0.056, 0.052, 0.044, 0.039], THIGHR = [0.1, 0.1, 0.09, 0.077, 0.066], SHINR = [0.064, 0.062, 0.06, 0.054, 0.05, 0.05];
const armD = (x, y, z) => join(limb(x, y, z, S, E, ARMR), limb(x, y, z, E, W, FORER), 0.03), legD = (x, y, z) => join(limb(x, y, z, H, K, THIGHR), limb(x, y, z, K, F, SHINR), 0.035);
function body(x, y, z) {
  x = Math.abs(x); let t = TORSO(x, z, y); t = join(t, egg(x, y, z, 0.085, 0.36, -0.095, 0.085, 0.075, 0.045), 0.06); t = join(t, egg(x, y, z, 0.1, 0.4, 0.09, 0.085, 0.1, 0.04), 0.06); t = join(t, egg(x, y, z, 0.13, 0.52, 0.015, 0.1, 0.05, 0.06), 0.06); t = join(t, egg(x, y, z, 0.075, -0.05, 0.075, 0.09, 0.1, 0.08), 0.06);
  // Raised aero protector tapering into the spine and a padded shoulder yoke.
  t = join(t, egg(x, y, z, 0, 0.39, 0.105, 0.096, 0.155, 0.081), 0.027);
  t = join(t, egg(x, y, z, 0.161, 0.478, 0.02, 0.104, 0.079, 0.108), 0.034);
  const hem = 0.011 * ss(0.012, 0.022, y); t -= hem; t -= 0.007 * (1 - ss(0.02, 0.035, Math.abs(y - 0.585)));        // the jacket stands off the belt; a collar
  let a = armD(x, y, z); a = join(a, egg(x, y, z, S[0] + 0.035, S[1] + 0.005, S[2] - 0.01, 0.079, 0.075, 0.085), 0.03); a = join(a, egg(x, y, z, E[0] + 0.012, E[1] - 0.012, E[2] + 0.022, 0.05, 0.06, 0.045), 0.025);
  let l = legD(x, y, z); l = join(l, egg(x, y, z, K[0] + 0.002, K[1] + 0.012, K[2] - 0.028, 0.058, 0.078, 0.052), 0.022); l = join(l, egg(x, y, z, K[0], K[1] - 0.13, K[2] + 0.034, 0.052, 0.1, 0.048), 0.04);
  const down = (K[1] - y) / 0.44; l -= 0.009 * ss(0.52, 0.55, down); return join(join(t, a, 0.055), l, 0.05);
}
const along = (p, a, b) => { const d = sub(b, a); return dot(sub(p, a), d) / Math.sqrt(dot(d, d)); };
/** 3 bones a point: 0 pelvis 1 chest 2,3 upper arms 4,5 forearms 6,7 thighs 8,9 shins 10 neck (left first). */
export function bodySkin(h) {
  const g = skin(body, [-0.5, -0.92, -0.75, 0.5, 0.66, 0.22], h), P = g.attributes.position, n = P.count, bone = new Float32Array(n * 3), wt = new Float32Array(n * 3), lim = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x0 = P.getX(i), x = Math.abs(x0), y = P.getY(i), z = P.getZ(i), p = [x, y, z], side = x0 < 0 ? 0 : 1, t = TORSO(x, z, y), a = armD(x, y, z), l = legD(x, y, z), ma = 1 / (1 + Math.exp(cl((a - Math.min(t, l)) / 0.016, -30, 30))), ml = 1 / (1 + Math.exp(cl((l - Math.min(t, a)) / 0.02, -30, 30))), w = new Array(11).fill(0);
    const sa = along(p, S, E), fa = along(p, E, W), bendA = ss(-0.05, 0.05, dot(sub(p, E), norm(sub(W, S)))), sl = along(p, H, K), bendL = ss(-0.06, 0.06, dot(sub(p, K), norm(sub(F, H))));
    const A = ma * ss(-0.03, 0.09, sa), G = ml * ss(-0.04, 0.11, sl), T = Math.max(0, 1 - A - G), up = ss(0.06, 0.4, y), nk = ss(0.53, 0.64, y);
    w[2 + side] += A * (1 - bendA); w[4 + side] += A * bendA; const lr = ss(-0.03, 0.03, x0); w[6] += G * (1 - bendL) * (1 - lr); w[7] += G * (1 - bendL) * lr; w[8 + side] += G * bendL; w[0] += T * (1 - up); w[1] += T * up * (1 - nk); w[10] += T * up * nk;
    const best = w.map((v, k) => [v, k]).sort((q, r) => r[0] - q[0]).slice(0, 3), sum = best.reduce((q, r) => q + r[0], 0); best.forEach(([v, k], j) => { bone[i * 3 + j] = k; wt[i * 3 + j] = v / sum; });
    lim[i * 2] = ma > 0.5 || A > 0.02 ? ma * Math.max(0, bendA > 0.5 ? 0.3 + fa : sa) : 0; lim[i * 2 + 1] = ml * Math.max(0, bendL > 0.5 ? 0.43 + along(p, K, F) : sl);
  }
  g.setAttribute('bone', new THREE.BufferAttribute(bone, 3)); g.setAttribute('wt', new THREE.BufferAttribute(wt, 3)); g.setAttribute('lim', new THREE.BufferAttribute(lim, 2)); return g;
}

const kind = (g, k) => { g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };
/* kinds: 0 shell 1 shell with a visor 2 skin 3 hair 4 black 5 lens */
const shellOut = (x, y, z) => { x = Math.abs(x); let d = egg(x, y, z, 0, 0.035, 0.012, 0.128, 0.142, 0.158); d = join(d, egg(x, y, z, 0, -0.058, -0.052, 0.094, 0.066, 0.102), 0.07); d = join(d, egg(x, y, z, 0.05, -0.05, 0.04, 0.076, 0.085, 0.095), 0.05); return d; };
const eye = (x, y, z) => brick(x, y - 0.012 + Math.abs(x) * 0.1, z, 0, 0.03, -0.15, 0.116, 0.047, 0.135, 0.035);
function fullShell(x, y, z) {
  let d = shellOut(x, y, z); d = join(d, brick(x, y, z, 0, 0.125, 0.1, 0.05, 0.012, 0.06, 0.012), 0.03); 
  // Chin guard, side pivots and the lip above the visor.
  d = join(d, brick(x, y, z, 0, -0.067, -0.109, 0.084, 0.046, 0.065, 0.039), 0.024);
  d = join(d, egg(Math.abs(x), y, z, 0.125, 0.03, -0.012, 0.011, 0.024, 0.024), 0.005);
  d = join(d, egg(x, y, z, 0, 0.091, -0.091, 0.105, 0.014, 0.059), 0.009);
  d = carve(d, egg(x, y, z, 0, -0.15, 0.01, 0.085, 0.09, 0.1), 0.02); return Math.max(d, -0.128 - y);
}
export const helmet = (h) => kind(skin(fullShell, [-0.16, -0.15, -0.19, 0.16, 0.2, 0.2], h), 1);
/** An open helmet, goggles, and the face in it. `beard` for those who have one. */
export function openHelmet(h, beard, visible = false, slim = false) {
  const face = (x, y, z) => { x = Math.abs(x); let d = egg(x, y, z, 0, 0.01, 0.0, 0.082, 0.115, 0.1); d = join(d, egg(x, y, z, 0, -0.062, -0.05, 0.05, 0.045, 0.05), 0.045); d = join(d, egg(x, y, z, 0.045, -0.018, -0.062, 0.028, 0.024, 0.03), 0.03); d = join(d, limb(x, y, z, [0, 0.03, -0.092], [0, -0.014, -0.122], [0.011, 0.013, 0.017]), 0.014); d = join(d, egg(x, y, z, 0.011, -0.018, -0.108, 0.009, 0.008, 0.011), 0.008); d = join(d, egg(x, y, z, 0, -0.044, -0.096, 0.026, 0.0065, 0.012), 0.01); d = join(d, egg(x, y, z, 0, -0.055, -0.094, 0.021, 0.0065, 0.012), 0.008); return join(d, limb(x, y, z, [0, -0.06, 0.02], [0, -0.15, 0.03], 0.052), 0.03); };
  const shell = (x, y, z) => { let d = egg(x, y, z, 0, 0.04, 0.014, 0.124, 0.138, 0.15); d = join(d, egg(Math.abs(x), y, z, 0.07, -0.02, 0.04, 0.054, 0.08, 0.08), 0.05); d = carve(d, brick(x, y, z, 0, -0.05, -0.12, 0.2, 0.107, 0.115, 0.05), 0.012); d = carve(d, egg(x, y, z, 0, -0.03, 0, 0.099, 0.15, 0.115), 0.01); return join(d, stackPeak(x, y, z), 0.012); };
  const stackPeak = (x, y, z) => brick(x, y + (z + 0.13) * -0.25 + x * x * 1.6, z, 0, 0.078, -0.155, 0.085, 0.005, 0.05, 0.005);
  const strap = (x, y, z) => Math.max(Math.abs(egg(x, y, z, 0, 0.04, 0.012, 0.128, 0.143, 0.155)) - 0.004, Math.abs(y - 0.034) - 0.014, -z - 0.04), frame = (x, y, z) => { const a = Math.abs(x); let d = egg(a, y, z, 0.037, 0.027, -0.092, 0.043, 0.032, 0.03); d = join(d, brick(a, y, z, 0.06, 0.03, -0.055, 0.03, 0.014, 0.035, 0.01), 0.015); return d; };
  if (visible) {
    const head = humanFace(h * .51, slim).translate(0, -1.628, -.009);
    head.deleteAttribute('rig');
    const lid = skin(shell, [-.16,-.14,-.24,.16,.20,.19], h);
    const liner = skin((x,y,z) => {
      const a = Math.abs(x);
      const ear = egg(a,y,z,.086,-.012,.008,.022,.067,.06);
      const strap = limb(a,y,z,[.083,-.032,-.014],[.046,-.107,-.05],.009);
      return join(ear,join(strap,limb(a,y,z,[.046,-.107,-.05],[0,-.11,-.053],.009),.01),.012);
    },[-.13,-.14,-.09,.13,.09,.09],h*.8);
    return mergeGeometries([kind(head,8),kind(lid,0),kind(liner,4)]);
  }
  const L = [kind(skin(face, [-0.12, -0.17, -0.15, 0.12, 0.14, 0.12], h * 0.72), 2), kind(skin(shell, [-0.16, -0.14, -0.24, 0.16, 0.2, 0.19], h), 0), kind(skin((x, y, z) => join(strap(x, y, z), frame(x, y, z), 0.01), [-0.15, -0.02, -0.14, 0.15, 0.08, 0.18], h * 0.8), 4), kind(skin((x, y, z) => egg(Math.abs(x), y, z, 0.036, 0.027, -0.104, 0.034, 0.023, 0.024), [-0.09, -0.01, -0.14, 0.09, 0.07, -0.06], h * 0.7), 5)];
  if (beard) L.push(kind(skin((x, y, z) => { x = Math.abs(x); let d = egg(x, y, z, 0, -0.082, -0.055, 0.066, 0.056, 0.06) + 0.004 * Math.sin(x * 190) * Math.sin(y * 150 + z * 90); d = join(d, egg(x, y, z, 0.058, -0.04, -0.03, 0.03, 0.05, 0.045), 0.025); d = join(d, limb(x, y, z, [0, -0.031, -0.112], [0.042, -0.046, -0.088], [0.0105, 0.012, 0.007]), 0.008); return carve(d, egg(x, y, z, 0, -0.05, -0.112, 0.022, 0.01, 0.022), 0.006); }, [-0.11, -0.16, -0.14, 0.11, 0.02, 0.03], h * 0.7), 3)); return mergeGeometries(L);
}
// Unhelmeted speakers share the same face rig as the racers.
export function speakerHead(style) {
  const [cut, bounds] = HAIR[style==="tank"?"short":style];
  const head=humanFace(.0036,style==='long').translate(0,-1.628,-.009);
  head.deleteAttribute('rig');
  // Adjust the jaw, cheekbones and nose independently of the eye line.
  const pos=head.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const jaw=ss(.018,.085,-y), cheek=Math.exp(-(((Math.abs(x)-.045)/.021)**2+((y+.012)/.023)**2));
    const bridge=Math.exp(-((x/.014)**2+((y+.012)/.037)**2));
    pos.setXYZ(i,x*(1+jaw*(style==='long'?-.095:style==='cap' ? .09:.035)),y-.004*jaw,
      z-ss(.035,.083,-z)*(.004*cheek+bridge*(style==='quiff' ? .005:.002)));
  }
  head.computeVertexNormals();
  if(style==='tank')head.scale(1.14,1.025,1);
  const locks=skin(cut,bounds,.007).translate(0,-1.628,-.009);
  if(style==='tank')locks.scale(1.14,1.025,1);
  const pieces=[kind(head,8),kind(locks,style==='cap'?0:3)];
  if(style==='cap'||style==='tank'){
    const beard=skin((x,y,z)=>{
      x=Math.abs(x);
      let d=egg(x,y,z,0,-.082,-.06,.054,.04,.055);
      d=join(d,limb(x,y,z,[.066,-.013,-.04],[.039,-.08,-.062],[.012,.026]),.022);
      d=join(d,limb(x,y,z,[.002,-.04,-.107],[.036,-.055,-.089],[.008,.011]),.01);
      return carve(d,egg(x,y,z,0,-.052,-.11,.023,.013,.023),.006)+.0016*Math.sin(x*355+z*156);
    },[-.105,-.15,-.15,.105,.015,.005],.0045);
    if(style==='tank') beard.scale(1.15,1.07,1.035);
    pieces.push(kind(beard,3));
  }
  return mergeGeometries(pieces);
}
/** Hair out of the back of a helmet, down the neck. */
export const hair = (h) => kind(skin((x, y, z) => { let d = limb(x, y, z, [0, -0.09, 0.08], [0, -0.3, 0.17], [0.045, 0.055, 0.045, 0.012]); return d + 0.006 * Math.sin(x * 160 + y * 20); }, [-0.09, -0.36, 0, 0.09, 0, 0.26], h), 3);

/** A gloved fist round a bar along x. Fingers wrap away from the arm, which comes from -y; the back of it is -z. */
export function fist(h, s) {
  const X = [-0.031, -0.0105, 0.0105, 0.031], f = (x0, y, z) => {
    const x = x0 * s; let d = brick(x, y, z, 0, -0.03, -0.03, 0.043, 0.04, 0.017, 0.015); d = join(d, limb(x, y, z, [0, -0.05, -0.02], [0, -0.13, -0.004], [0.032, 0.034, 0.04, 0.047]), 0.02);
    for (const q of X) { let g = limb(x, y, z, [q, 0.004, -0.036], [q, 0.036, -0.02], [0.013, 0.0125]); g = join(g, limb(x, y, z, [q, 0.036, -0.02], [q, 0.039, 0.013], [0.0125, 0.011]), 0.005); g = join(g, limb(x, y, z, [q, 0.039, 0.013], [q, 0.012, 0.035], [0.011, 0.0095]), 0.005); d = join(d, g, 0.006); }
    d = join(d, limb(x, y, z, [-0.046, -0.045, -0.008], [-0.045, -0.008, 0.03], [0.017, 0.0135]), 0.012); d = join(d, limb(x, y, z, [-0.045, -0.008, 0.03], [-0.014, 0.012, 0.047], [0.0135, 0.011]), 0.006); return d;
  }, pad = (x, y, z) => join(egg(x, y, z, 0, 0.0, -0.045, 0.045, 0.014, 0.011), brick(x, y, z, 0, -0.045, -0.047, 0.026, 0.02, 0.006, 0.005), 0.006), cuff = (x, y, z) => Math.max(limb(x, y, z, [0, -0.09, -0.012], [0, -0.17, -0.002], [0.043, 0.048, 0.054]), Math.abs(y + 0.128) - 0.036);
  return mergeGeometries([kind(skin(f, [-0.08, -0.16, -0.07, 0.08, 0.065, 0.075], h), 4), kind(skin(pad, [-0.07, -0.08, -0.07, 0.07, 0.03, -0.02], h), 1.5), kind(skin(cuff, [-0.08, -0.18, -0.08, 0.08, -0.08, 0.075], h * 1.4), 4)]);
}
/** A boot: ankle at the origin, leg up +y, toe to -z. */
export function boot(h) {
  const up = (x, y, z) => { const a = Math.abs(x); let d = egg(x, y, z, 0, -0.034, 0.018, 0.04, 0.044, 0.058); d = join(d, egg(x, y, z, 0.002, -0.036, -0.075, 0.044, 0.034, 0.105), 0.05); d = join(d, egg(x, y, z, 0, -0.048, -0.145, 0.043, 0.026, 0.052), 0.03); d = join(d, limb(x, y, z, [0, -0.02, 0.012], [0, 0.05, 0.006], [0.043, 0.049, 0.053]), 0.045); d = join(d, egg(a, y, z, 0.043, 0.004, 0.012, 0.012, 0.024, 0.024), 0.012); return Math.max(d, -0.07 - y); }, S2 = stack([[-0.198, 0.026, -0.088, -0.056, 2.6], [-0.15, 0.046, -0.09, -0.06, 3], [-0.08, 0.047, -0.088, -0.062, 3], [-0.01, 0.036, -0.082, -0.06, 3], [0.03, 0.041, -0.095, -0.06, 3], [0.074, 0.032, -0.095, -0.058, 2.6]]), sole = (x, y, z) => S2(x, y, z), strap = (x, y, z) => Math.min(Math.max(limb(x, y, z, [0, -0.02, 0.012], [0, 0.08, 0.005], [0.047, 0.053, 0.057]), Math.abs(y - 0.048) - 0.011), brick(x, y, z, 0.054, 0.048, 0.004, 0.008, 0.013, 0.014, 0.004), Math.max(egg(x, y, z, 0.002, -0.034, -0.075, 0.049, 0.039, 0.112), Math.abs(z + 0.075 + y * 0.3) - 0.011, -0.06 - y));
  const box = [-0.08, -0.11, -0.22, 0.08, 0.145, 0.1]; return mergeGeometries([kind(skin(up, box, h), 6), kind(skin(sole, box, h), 7), kind(skin(strap, box, h * 0.8), 1.5)]);
}

/* ------------------------------------------------------------------ cloth */
const NOISE = `float hh(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y), mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
vec3 dent(vec3 N, vec3 P, float H){ vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float D = dot(sx, r1); vec3 g = sign(D) * (dFdx(H) * r1 + dFdy(H) * r2); return normalize(abs(D) * N - g); }`;
export const ROW = 40;
const FETCH = `uniform highp sampler2D bones; attribute float who; vec4 tx(float k){ return texelFetch(bones, ivec2(int(k), int(who)), 0); }
mat4 bm(float b){ vec4 a = tx(b*3.), c = tx(b*3.+1.), d = tx(b*3.+2.); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }`;
const BEND = `attribute vec3 bone, wt; attribute vec2 lim; ${FETCH} mat4 sk;`;
export function clothMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 }); m.onBeforeCompile = (s) => {
    s.uniforms.bones = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}\nvarying vec3 vR, vM; varying vec2 vL; flat varying vec4 cJ, cT, cP;`)
      .replace('#include <beginnormal_vertex>', 'sk = bm(bone.x) * wt.x + bm(bone.y) * wt.y + bm(bone.z) * wt.z; cJ = tx(33.); cT = tx(34.); cP = tx(35.); vec3 objectNormal = normalize(mat3(sk) * normal);')
      .replace('#include <begin_vertex>', 'vR = position; vM = normal; vL = lim; vec3 fat = position + normal * cT.w * (lim.x + lim.y < .02 ? 1. : .55); vec3 transformed = (sk * vec4(fat, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec3 vR, vM; varying vec2 vL; flat varying vec4 cJ, cT, cP; float cR, cH;
      float ed(float d){ return smoothstep(.0018, -.0018, d); } float seam(float d){ return smoothstep(.0045, .0015, abs(d)); }`)
      .replace('#include <color_fragment>', `{ vec3 p = vR; float x = abs(p.x), st = cJ.w, arm = vL.x, leg = vL.y; bool front = vM.z < 0.; vec3 J = cJ.rgb, T = cT.rgb, P = cP.rgb, c = J; cR = .52; cH = 0.; vec3 K = vec3(.018, .019, .023);
        bool pants = p.y < .014 || leg > .1;
        if (!pants) {
          float body = step(arm, .001);
          if (st < .5) { float b = p.y - .335 + (front ? 0. : x * .35); c = mix(c, T, ed(abs(b) - .034) * step(arm, .02)); c = mix(c, K, seam(abs(b) - .036) * .6 * step(arm, .02)); }
          else if (st < 1.5) { c = mix(c, T, ed(abs(x - .062) - .017) * step(arm, .02)); }
          else if (st < 2.5) { c = mix(c, T, ed(.40 + x * .35 - p.y) * step(arm, .1)); c = mix(c, K, seam(.40 + x * .35 - p.y) * step(arm, .1)); }
          else if (st < 3.5) { float q = p.y - .28 - p.x * .9; c = mix(c, T, ed(abs(q) - .04) * step(arm, .02)); c = mix(c, T * .55, ed(abs(q + .06) - .008) * step(arm, .02)); }
          else { c = mix(c, T, ed(.13 + .05 * sin(x * 9.) - (p.y > .3 ? 1. : p.y)) * step(arm, .02)); }
          c = mix(c, J * .32 + K * .4, ed(.02 - (abs(vM.x) - .78)) * step(arm, .02) * step(p.y, .42)); // stretch panel under the arm
          c = mix(c, T, ed(max(abs(arm - .075) - .05, .35 - vM.x * sign(p.x))));                           // shoulder cup
          c = mix(c, K, seam(max(abs(arm - .075) - .054, .33 - vM.x * sign(p.x))) * .7);
          float el = length(vec2((arm - .3) * .75, 0.)); if (el < .05 && vM.z + vM.x * sign(p.x) * .4 - vM.y * .3 > .45) { c = K * 2.; cR = .38; cH += smoothstep(.05, .04, el) * .004; }
          c = mix(c, T * .9, ed(abs(arm - .455) - .012)); c = mix(c, K, seam(arm - .19) * .6);
          if (front) { c = mix(c, K, ed(x - .009) * step(p.y, .57)); if (x < .0045 && p.y < .57) { c = vec3(.55); cR = .3; } float pk = max(abs(x - .085) - .034, abs(p.y - .13 - (x - .085) * .5) - .0035); c = mix(c, K, ed(pk)); }
          else c = mix(c, K, seam(x - .1 - .12 * (p.y - .25)) * .55 * step(arm, .02));
          // Ribbed leather at flex points, inset piping and hard shoulder caps.
          float plate = length(vec2((x-.213)*.88, p.y-.494));
          if (plate < .078 && arm < .14) {
            c = mix(K, T, ed(abs(plate-.065)-.005));
            c *= 1. + .17*cos(270.*(p.y+p.z*.35));
            cH += .003 * ed(plate-.059); cR=.32;
          }
          if (arm > .12 && arm < .19 || arm < .01 && p.y < .14 && p.y > .065) {
            float rib = .5+.5*cos(420.*(arm>.1 ? arm : p.y+.14*x));
            c = mix(K, J*.42, rib); cH+=rib*.0018;
          }
          if (!front && p.z>.065 && arm<.015 && p.y>.14) {
            float panel=max(x-.071-.11*(p.y-.3), abs(p.y-.355)-.153+x*.6);
            c = mix(c, K*.65, ed(panel));
            c = mix(c, T, seam(panel+.009));
            cH += .002*ed(panel); cR=.39;
            if (st<0. && panel<-.013) {
              // Slanted racing seven on Ari's spine protector.
              float u=p.x-.19*(p.y-.35);
              float top=max(abs(u)-.047, abs(p.y-.404)-.014);
              float slash=max(abs(u-.36*(p.y-.32))-.015,abs(p.y-.333)-.068);
              c=mix(c,vec3(.98,.88,.65),ed(min(top,slash)));
            }
          }
          if (p.y > .552 && x < .095 && arm < .01) { c = mix(K * 1.6, T, ed(abs(p.y - .60) - .006)); cR = .7; }
          if (p.y < .05) { c = mix(c, K * 1.5, .85); cR = .75; }
        } else {
          c = P; cR = .66; if (leg < .06) { c = K; cR = .42; if (front && x < .024 && p.y > -.01) { c = vec3(.62, .58, .48); cR = .22; } }
          float out_ = vM.x * sign(p.x); c = mix(c, mix(P, T, cP.w), ed((.965 - out_) * .06) * step(.08, leg) * step(leg, .62));
          float kn = length(vec2((leg - .425) * .72, (1. - max(-vM.z, 0.)) * .1)); if (kn < .062 && vM.z < -.05) { c = K * 2.2; cR = .36; cH += smoothstep(.062, .05, kn) * .005; if (kn > .052) c = T * .7; if (abs(fract(kn * 55.) - .5) < .08) c *= .5; }
          c = mix(c, K, seam(leg - .25) * .5); if (leg > .43 + .44 * .53) { c = K * 1.5; cR = .4; if (leg < .43 + .44 * .57) c = T * .8; }
        }
        float w = smoothstep(.13, .0, abs(arm - .3)) * step(.02, arm) + smoothstep(.16, .0, abs(leg - .43)) * step(.05, leg) + smoothstep(.14, .02, abs(p.y - .1)) * step(leg, .1) * .8 + .25;
        cH += (vn(vec3(p.x * 16., (p.y + p.z * .7) * 44., p.z * 18.)) - .5) * .010 * w + (vn(p * 300.) - .5) * .0003; c *= .86 + .28 * vn(p * 9.); c *= mix(.62, 1., smoothstep(-.02, .10, abs(p.y + .06) + leg * .6)); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cR;').replace('#include <normal_fragment_maps>', 'if (length(vViewPosition) < 16.) normal = dent(normal, -vViewPosition, cH);');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { s.uniforms.bones = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', 'sk = bm(bone.x) * wt.x + bm(bone.y) * wt.y + bm(bone.z) * wt.z; vec3 transformed = (sk * vec4(position, 1.)).xyz;'); };
  return { m, depth };
}
/** Helmets, gloves, boots. iA: main colour (w: pattern), iB: second colour, iC: skin (w: visor glow), iD: hair and visor. */
export function gearMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }); m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; attribute vec3 expression; attribute vec4 mood; varying vec4 vMood; varying vec3 vFace; attribute vec4 iA; attribute vec3 iB, iC, iD; varying vec3 vR; flat varying vec4 cA; flat varying vec3 cB, cC, cD; varying float vK;').replace('#include <begin_vertex>',  `vFace=expression; vMood=mood; vR=position; vK=kind; cA=iA; cB=iB; cC=iC; cD=iD;
      vec3 transformed=position;
      if(kind>7.5){
        vec3 p=position;
        float x=abs(p.x);
        float skin=1.-smoothstep(-.074,-.032,p.z);
        float jaw=(1.-smoothstep(-.079,-.046,p.y))*smoothstep(-.14,-.094,p.y);
        float lip=1.-smoothstep(.012,.033,length(vec2(p.x*.75,p.y+.051)));
        float corner=lip*smoothstep(.002,.024,x);
        float cheek=1.-smoothstep(.005,.038,length(vec2(x-.042,p.y+.016)));
        float brow=1.-smoothstep(.005,.021,length(vec2((x-.03)*.5,p.y-.039)));
        float lid=1.-smoothstep(.003,.014,length(vec2((x-.031)*.68,p.y-.02)));
        transformed.y+=skin*(.006*mood.x*corner+.003*cheek*mood.x+.005*brow*mood.y-.003*lid*expression.x-.012*jaw*expression.z);
        transformed.x+=skin*sign(p.x)*(.003*mood.x*corner-.005*mood.w*corner);
        transformed.z+=skin*(jaw*expression.z*.003-.004*mood.w*lip-.002*cheek*mood.x);
      }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec3 vR, vFace; varying vec4 vMood; flat varying vec4 cA; flat varying vec3 cB, cC, cD; varying float vK; float cR, cM, cH; float ed(float d){ return smoothstep(.0014, -.0014, d); }
      float bk(vec3 p, vec3 h, float r){ vec3 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }`)
      .replace('#include <color_fragment>', `{ vec3 p = vR, c = cA.rgb, K = vec3(.017, .018, .022); float x = abs(p.x); cM = 0.; cH = 0.; cR = .5;
        if (vK < 1.2) { cR = .245; float s = cA.w;
          if (s < .5) { c = mix(c, cB, ed(abs(x - .03) - .011) * step(-.02, p.y)); } else if (s < 1.5) { c = mix(c, cB, ed(-.02 + p.z * .5 - p.y)); c = mix(c, K, ed(abs(-.02 + p.z * .5 - p.y) - .003)); } else if (s < 2.5) { c = mix(c, cB, ed(x - .022) * step(.05, p.y)); } else if (s < 3.5) { c = mix(c, cB, ed(.012 - abs(fract((p.z + p.y * .8) * 9.) - .5) * .09) * step(.0, p.z)); }
          if (vK > .6) { float e = bk(vec3(p.x, p.y - .042 + x * .1, p.z + .15), vec3(.123, .052, .135), .035); if (e < 0.) { float sky = smoothstep(.026,.058,p.y + .015*cos(p.x*18.));
            c = mix(cD*.33 + vec3(.003,.006,.01), cD*.5+vec3(.02,.066,.11), sky);
            c += vec3(.12,.16,.18)*ed(abs(p.y-.068+x*.09)-.002);
            cR=.19; cM=.96; } else if (e < .008) { c = K; cR = .7; } cH = -.004 * smoothstep(.002, -.002, e); if (p.y < -.05 && p.z < -.1 && abs(p.y + .07) < .011 && abs(x - .034) < .022) c = K; if (p.y > .12 && p.z < -.03 && abs(x - .045) < .013) c = K; if (e > 0. && x > .1 && length(p.yz - vec2(.03, -.012)) < .021) { float pin=length(p.yz-vec2(.03,-.012));
            c = mix(K,vec3(.32),ed(abs(pin-.014)-.002)); cR=.32; cM=.65; } }
          if (vK>.6 && p.y<-.03 && p.y>-.104) {
            float line=p.y+.091-.25*x;
            c=mix(c,K,ed(line)); c=mix(c,cB,ed(abs(line)-.005));
            if(p.z<-.15 && x<.042 && abs(p.y+.061)<.014) c=K*(.35+step(.7,fract(p.y*125.)));
          }
          if (p.y < -.112) { c = K; cR = .8; } }
        else if (vK < 1.8) { c = cB; cR = .3; }
        else if (vK < 2.5) { c = cC; cR = .52; float lip = length(vec2(p.x * .42, p.y + .0495)); if (p.z < -.07) c = mix(c, cC * vec3(.78, .5, .48), smoothstep(.0125, .009, lip)); c *= .93 + .14 * vn(p * 60.); c = mix(c, c * vec3(1.12, .86, .82), smoothstep(.05, .0, length(vec3(x - .048, p.y + .018, p.z + .08)))); }
        else if (vK < 3.5) { c = cD * (.7 + .6 * vn(vec3(p.x * 260., p.y * 24., p.z * 200.))); cR = .6; }
        else if (vK < 4.5) { c = K * (1.2 + .8 * vn(p * 40.)); cR = .62; cH = (vn(p * 300.) - .5) * .0006; }
        else if (vK < 5.5) { c = vec3(.95, .45, .08) * .5; cR = .04; cM = .7; }
        else if (vK < 6.5) { c = K * 1.5; cR = .4; cH = vn(vec3(p.x * 40., p.y * 90., p.z * 60.)) * .0018; }
        else if (vK < 7.5) { c = K * .8; cR = .85; }
        else {
          c=cC*(.93+.105*vn(p*65.)+.04*vn(p*290.)); cR=.68;
          cH=(vn(p*440.)-.5)*.00009;
          c*=.87+.13*smoothstep(.0,.083,-p.z);
          c*=.45+.55*smoothstep(-.10,-.047,p.y);
          if (p.y<-.124) c=mix(K,c,smoothstep(-.158,-.124,p.y));
          if(p.z<-.048){
            float cheek = length((vec2(x,p.y)-vec2(.043,-.018))/vec2(.023,.018));
            c *= mix(vec3(1.07,.79,.72),vec3(1.),smoothstep(.0,1.35,cheek));
            float pores=vn(p*1050.);
            float stubble=smoothstep(.028,.072,-p.y)*(1.-smoothstep(.056,.08,x));
            c*=1.-.16*stubble*smoothstep(.45,.77,pores);
            c*=1.-.25*smoothstep(.72,.87,vn(p*490.))*(1.-smoothstep(.48,1.12,cheek));
            c*=1.-.18*exp(-pow(abs(x-.015)*215.,2.)-pow(abs(p.y+.021)*110.,2.));
            vec2 eye=vec2(x-.031,p.y-.0195-.06*(x-.031));
            c *= .66+.34*smoothstep(.006,.026,length(eye));
            eye.y-=.0008*sin(eye.x*160.);
            float lid = (.0053-.0052*vFace.x)*(1.-.45*vMood.z)*max(0.,1.-pow(abs(eye.x)/.0145,1.6));
            float crease=abs(eye.y-lid-.0032);
            c*=1.-.19*(1.-smoothstep(.0002,.0014,crease))*(1.-smoothstep(.009,.019,abs(eye.x)));
            c*=1.-.14*(1.-smoothstep(.002,.008,abs(eye.y+.008)))*(1.-smoothstep(.008,.02,abs(eye.x)));
            if(abs(eye.x)<.0145){
              float gap=abs(eye.y)-lid;
              if(gap<0.){
                c=vec3(.32,.28,.25)*(.49+.51*smoothstep(.0,.003,-gap)); cR=.49;
                vec2 iris=eye-vec2(sign(p.x)*vFace.y*.002,.0006);
                float radius=length(iris);
                if(radius<.0057)c=mix(vec3(.097,.045,.017)*(.78+.4*vn(iris.xyx*1900.)),K,smoothstep(.004,.0056,radius));
                if(radius<.0032)c=K*.22;
                if(length(iris-vec2(sign(p.x)*.002,.0018))<.00085)c=vec3(.61);
              } else if(gap<.0013 && eye.y>0.) c=cD*.4;
            }
            float arch=.036+.005*sin(x*71.-1.3)+vMood.y*(.0035-.095*eye.x)+.001*sign(p.x)*vMood.y;
            float brow=length(vec2(eye.x/.022,(p.y-arch)/(.0034-.044*eye.x)));
            float wrinkle=abs(p.y-.051-.002*sin(p.x*86.));
            c*=1.-.12*max(0.,vMood.y)*(1.-smoothstep(.0002,.0016,wrinkle))*(1.-smoothstep(.016,.052,x));
            c=mix(c,cD*(.38+.56*vn(p*vec3(680.,1220.,430.))),1.-smoothstep(.67,1.24,brow));
            if(length(vec2((x-.009)*.7,p.y+.025))<.0028 && p.z<-.10)c*=.24;
            float mouth=p.y+.0515-(.001+.002*vFace.z+.0035*vMood.x)*smoothstep(.008,.022,x);
            float width=.023+.003*vMood.x-.006*vMood.w;
            float cup=.0015*exp(-pow(abs(x-.006)*160.,2.));
            float aperture=(.0007+.0048*vFace.z)*(1.-smoothstep(width*.32,width,x));
            c*=1.-.13*(1.-smoothstep(.001,.007,abs(x-.017+(.027+p.y)*.4)))*smoothstep(-.062,-.04,p.y)*(1.-smoothstep(-.03,-.018,p.y));
            c*=1.-.21*(1.-smoothstep(.001,.009,abs(p.y+.066)))*(1.-smoothstep(.007,.025,x));
            float lip=length(vec2(p.x*.008/width,mouth-cup*.52));
            c=mix(c,cC*vec3(.83,.43,.41),1.-smoothstep(.006,.009,lip));
            if(abs(mouth)<aperture){
              c=vec3(.031,.004,.003);
              if(mouth>aperture-.002 && vFace.z>.32 && x<width*.66) c=vec3(.41,.35,.29)*smoothstep(.32,.66,vFace.z);
            }
            float fold=abs(x-.024+.38*(p.y+.051));
            c*=1.-.17*max(vMood.x,0.)*(1.-smoothstep(.0,.0032,fold))*(1.-smoothstep(.002,.021,abs(mouth)));
            c*=1.-.32*smoothstep(.035,.065,p.y);
          }
        }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cM;').replace('#include <normal_fragment_maps>', 'if (length(vViewPosition) < 12.) normal = dent(normal, -vViewPosition, cH);');
  }; return m;
}
export { along, carve, disc };
