import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carve, egg, join, limb, skin, ss, stack } from './sculpt.js';
import { clamp, damp, rng } from '../core/math.js';

/**
 * People. Sculpted once standing, arms down; the graphics card bends hips, knees, shoulders and elbows, so a street full
 * of them costs the game almost nothing. Faces, sleeves, hems and prints are painted per pixel from where on the body a
 * pixel is, which is why eight bodies can be a thousand different people.
 */
const ARM = { s: [0.182, 1.395, 0.004], e: [0.262, 1.13, 0.018], w: [0.305, 0.895, -0.018] }, LEG = { h: [0.088, 0.9, 0.008], k: [0.1, 0.5, -0.008], a: [0.1, 0.09, 0.02] };
const FORM = {
  man: [[0.83, 0.14, -0.085, 0.105, 2.2], [0.93, 0.168, -0.104, 0.122, 2.3], [1.06, 0.15, -0.1, 0.094, 2.3], [1.2, 0.166, -0.116, 0.1, 2.4], [1.33, 0.188, -0.12, 0.104, 2.4], [1.415, 0.165, -0.086, 0.088, 2.3], [1.465, 0.085, -0.052, 0.064, 2], [1.51, 0.052, -0.043, 0.053, 2]],
  big: [[0.83, 0.16, -0.1, 0.12, 2.2], [0.93, 0.196, -0.15, 0.135, 2.2], [1.05, 0.2, -0.19, 0.115, 2.1], [1.18, 0.19, -0.172, 0.115, 2.2], [1.33, 0.196, -0.135, 0.112, 2.3], [1.415, 0.17, -0.092, 0.095, 2.3], [1.465, 0.092, -0.056, 0.07, 2], [1.51, 0.06, -0.048, 0.058, 2]],
  woman: [[0.83, 0.15, -0.086, 0.115, 2.2], [0.92, 0.174, -0.1, 0.13, 2.2], [1.07, 0.122, -0.084, 0.08, 2.2], [1.19, 0.138, -0.108, 0.086, 2.2], [1.29, 0.152, -0.128, 0.09, 2.2], [1.4, 0.146, -0.078, 0.08, 2.3], [1.455, 0.075, -0.046, 0.058, 2], [1.51, 0.044, -0.038, 0.047, 2]],
};
FORM.dress = [[0.5, 0.245, -0.17, 0.18, 2.1], [0.56, 0.24, -0.165, 0.178, 2.1], [0.78, 0.2, -0.13, 0.15, 2.1], ...FORM.woman.slice(1)];
const mark = (g, f) => { const p = g.attributes.position, r = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) r.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('rig', new THREE.BufferAttribute(r, 3)); return g; };
function body(form, h) {
  const T = stack(FORM[form]), slim = form === 'woman' || form === 'dress' ? 0.84 : form === 'big' ? 1.14 : 1, thin = h > 0.03 ? 0.013 : 0, R = (L) => L.map((x) => x * slim + thin), torso = (x, y, z) => T(x, z, y);
  const arm = (x, y, z) => { const a = Math.abs(x); let d = join(limb(a, y, z, ARM.s, ARM.e, R([0.054, 0.05, 0.04])), limb(a, y, z, ARM.e, ARM.w, R([0.04, 0.038, 0.026])), 0.02); d = join(d, egg(a, y, z, 0.316, 0.822, -0.03, 0.02 + thin, 0.05, 0.034), 0.03); d = join(d, egg(a, y, z, 0.324, 0.768, -0.038, 0.016 + thin, 0.034, 0.028), 0.02); return join(d, limb(a, y, z, [0.306, 0.84, -0.05], [0.302, 0.795, -0.076], 0.0095), 0.012); };
  const leg = (x, y, z) => { const a = Math.abs(x); return join(limb(a, y, z, LEG.h, LEG.k, R([0.09, 0.083, 0.06])), limb(a, y, z, LEG.k, LEG.a, R([0.057, 0.06, 0.046, 0.037])), 0.03); };
  const g = skin((x, y, z) => { let d = join(torso(x, y, z), arm(x, y, z), 0.035); return join(d, leg(x, y, z), form === 'dress' ? 0.004 : 0.03); }, [-0.4, 0.04, -0.22, 0.4, 1.53, 0.21], h);
  mark(g, (x, y, z) => { const A = ss(-0.015, 0.035, torso(x, y, z) - arm(x, y, z)) * ss(-0.01, 0.03, leg(x, y, z) - arm(x, y, z)), skirt = form === 'dress' && torso(x, y, z) < leg(x, y, z) ? 0.45 : 1; return [A, (1 - A) * ss(0.98, 0.82, y) * skirt, form === 'dress' && skirt < 1 ? 0.5 : 0]; });
  const shoe = skin((x, y, z) => { const a = Math.abs(x); return Math.max(join(egg(a, y, z, 0.102, 0.034, -0.062, 0.044, 0.046, 0.112), egg(a, y, z, 0.1, 0.055, 0.022, 0.04, 0.062, 0.05), 0.03), -y + 0.002); }, [-0.17, -0.02, -0.2, 0.17, 0.14, 0.1], Math.min(h, 0.034)); mark(shoe, () => [0, 1, 3]); const phone = new THREE.BoxGeometry(.083,.018,.153).translate(.298,.768,-.085);
  phone.deleteAttribute('uv');
  mark(phone,()=>[1,0,4]);
  return [g, shoe, phone];
}
export const face = (h, f) => mark(skin((x, y, z) => {
  const a = Math.abs(x); let d = join(egg(x, y, z, 0, 1.668, 0.014, 0.075, 0.093, 0.097), egg(x, y, z, 0, 1.588, -0.034, f ? 0.05 : 0.056, 0.056, 0.06), 0.045); d = join(d, egg(x, y, z, 0, 1.549, -0.068, f ? 0.016 : 0.024, 0.016, 0.018), 0.022); d = join(d, egg(a, y, z, 0.038, 1.612, -0.066, 0.022, 0.02, 0.02), 0.025);
  d = join(d, egg(x, y, z, 0, 1.672, -0.078, 0.048, 0.009, 0.013), 0.02); d = carve(d, egg(a, y, z, 0.031, 1.648, -0.1, 0.019, 0.011, 0.013), 0.014); d = join(d, egg(a, y, z, 0.031, 1.647, -0.078, 0.0135, 0.0125, 0.0125), 0.004); d = join(d, limb(x, y, z, [0, 1.652, -0.084], [0, 1.61, -0.106], f ? [0.007, 0.0105] : [0.009, 0.0135]), 0.013); d = join(d, egg(a, y, z, 0.011, 1.606, -0.094, 0.008, 0.007, 0.009), 0.008);
  d = join(d, egg(x, y, z, 0, 1.581, -0.089, 0.021, 0.0055, 0.01), 0.006); d = join(d, egg(x, y, z, 0, 1.571, -0.087, 0.018, 0.006, 0.01), 0.006); d = join(d, egg(a, y, z, 0.077, 1.632, 0.012, 0.01, 0.029, 0.017), 0.008); return join(d, limb(x, y, z, [0, 1.44, 0.014], [0, 1.57, 0.006], f ? 0.043 : 0.053), 0.03);
}, [-0.11, 1.42, -0.14, 0.11, 1.78, 0.13], h), () => [0, 0, 1]);
const cap = (x, y, z, grow = 0) => Math.max(egg(x, y, z, 0, 1.672, 0.016, 0.084 + grow, 0.101 + grow, 0.106 + grow), 1.655 - y - z * 1.15 - 0.03 * ss(0.045, 0.08, Math.abs(x)));
export const HAIR = {
  short: [(x, y, z) => cap(x, y, z) + 0.0025 * Math.sin(x * 210) * Math.sin(z * 170), [-0.11, 1.52, -0.12, 0.11, 1.8, 0.15]],
  quiff: [(x, y, z) => join(cap(x, y, z), egg(x, y, z, 0, 1.765, -0.05, 0.055, 0.03, 0.055), 0.03) + 0.002 * Math.sin(x * 260 + z * 60), [-0.11, 1.52, -0.13, 0.11, 1.83, 0.15]],
  long: [(x, y, z) => { const a = Math.abs(x); let d = join(cap(x, y, z, 0.003), limb(x, y, z, [0, 1.64, 0.055], [0, 1.3, 0.105], [0.075, 0.088, 0.075, 0.03]), 0.03); d = join(d, limb(a, y, z, [0.074, 1.66, -0.01], [0.092, 1.4, -0.02], [0.022, 0.028, 0.012]), 0.02); return d + 0.003 * Math.sin(x * 190 + y * 12); }, [-0.15, 1.24, -0.13, 0.15, 1.81, 0.2]],
  bun: [(x, y, z) => join(cap(x, y, z), egg(x, y, z, 0, 1.75, 0.105, 0.042, 0.04, 0.04), 0.015), [-0.11, 1.52, -0.12, 0.11, 1.83, 0.17]],
  curls: [(x, y, z) => Math.max(egg(x, y, z, 0, 1.7, 0.03, 0.125, 0.125, 0.125) + 0.008 * Math.sin(x * 95) * Math.sin(y * 95) * Math.sin(z * 95), 1.67 - y - z * 1.7), [-0.16, 1.54, -0.13, 0.16, 1.86, 0.19]],
  cap: [(x, y, z) => join(Math.max(egg(x, y, z, 0, 1.68, 0.012, 0.087, 0.103, 0.107), 1.695 - y + z * 0.1), Math.max(egg(x, y, z, 0, 1.7, -0.105, 0.068, 0.011, 0.078), 0), 0.012), [-0.12, 1.64, -0.21, 0.12, 1.81, 0.15]],
  hat: [(x, y, z) => join(Math.max(egg(x, y, z, 0, 1.69, 0.012, 0.09, 0.11, 0.108), 1.7 - y), egg(x, y, z, 0, 1.703 - 0.9 * z * z, 0.01, 0.2, 0.02, 0.21), 0.02), [-0.23, 1.64, -0.23, 0.23, 1.83, 0.25]],
};
const KINDS = [['man', 'short', 0], ['man', 'quiff', 0], ['big', 'cap', 0], ['woman', 'long', 1], ['dress', 'hat', 1], ['woman', 'bun', 1], ['dress', 'long', 1], ['man', 'curls', 0]];
let KIT = null; export const kit = () => { if (KIT) return KIT; const B = {}, pick = (k, f) => (B[k] ??= f()); return KIT = KINDS.map(([form, hair, f]) => [0, 1].map((far) => { const [H, box] = HAIR[hair], b = pick(form + far, () => body(form, far ? 0.052 : 0.026)), g = mergeGeometries([...b, pick('f' + f + far, () => face(far ? 0.04 : 0.0118, f)), pick(hair + far, () => mark(skin(H, box, far ? 0.044 : 0.0165), () => [0, 0, 2])), ...(hair === 'hat' ? [pick('under' + far, () => mark(skin(HAIR.long[0], HAIR.long[1], far ? 0.044 : 0.019), () => [0, 0, 2.2]))] : [])]); g.computeBoundingSphere(); return g; })); };

const RIG = `attribute vec3 rig; attribute vec4 act; uniform float now;
vec3 rx(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); } vec3 rz(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); } vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
/* act: what they do, when in it they are, how big, how fast. 0 stand 1 walk 2 jog 3 cheer 4 wave 5 clap 6 film 7 chat 8 dance */
void pose(inout vec3 p, inout vec3 n){
  float A = act.x, t = now * act.w + act.y, s = p.x < 0. ? -1. : 1., side = s > 0. ? 0. : 3.14159, S = sin(t + side), C = cos(t + side), hip = 0., knee = .04, up = .04, flex = .22, wide = .06, bob = 0., lean = 0., twist = 0., nod = .04 * sin(t * .37 + act.y);
  if(rig.z>3.5 && abs(A-6.)>.1 && abs(A-14.)>.1 && abs(A-12.)>.1){p=vec3(0.);return;}
  if (A < .5) { hip = .03 * s; twist = .06 * sin(t * .4); flex = .35; } else if (A < 1.5) { hip = .46 * S; knee = .1 + .72 * max(0., C) ; up = -.4 * S; flex = .3 + .15 * max(0., -S); bob = .022 * cos(2. * t); twist = .1 * sin(t); lean = .03; }
  else if (A < 2.5) { hip = .25 + .72 * S; knee = .35 + 1.35 * max(0., C); up = -.62 * S; flex = 1.5; bob = .05 * cos(2. * t); twist = .16 * sin(t); lean = .13; }
  else if (A < 3.5) { up = 2.75 + .22 * sin(t * 2. + s); wide = .2; flex = .35 + .3 * sin(t * 2.); bob = .07 * abs(sin(t)); knee = .1 + .25 * (1. - abs(sin(t))); hip = knee * .5; nod = -.12; } else if (A < 4.5) { if (s > 0.) { up = 2.7; wide = .15 + .3 * sin(t * 1.6); flex = .35; } twist = .08 * sin(t * .5); }
  else if (A < 5.5) { up = .95; wide = -.16 - .17 * sin(t * 2.4); flex = .95; bob = .012 * sin(t * 2.4); } else if (A < 6.5) { up = 1.05+.12*sin(t*.43); wide = -.3; flex = 1.25; twist = .18 * sin(t * .3); nod = .04; } else if (A < 7.5) { up = .35 + .22 * sin(t * .9 + s * 2.); flex = 1.1 + .45 * sin(t * 1.3 + s); hip = .05 * s; twist = .12 * sin(t * .45); nod = .1 * sin(t * 1.1); }
  else if (A > 14.5) {
    // Roadside exercise group, jumping jacks
    float jump=.5+.5*sin(t);
    up=.08;wide=2.68*jump;flex=.12;bob=.105*jump;knee=.3*(1.-jump);hip=.5*knee;
    p.x+=s*.19*jump*rig.y*(1.-smoothstep(.05,.94,p.y));
  }
  else if (A > 13.5) {
    // Kneeling photographer tracking the pack
    hip=1.06;knee=1.97;bob=-.36;lean=.22;up=1.24;flex=1.14;wide=-.25;twist=.37*sin(t*.44);
  }
  else if (A > 12.5) {
    // Shadowboxing with alternating jabs
    float jab=pow(max(0.,S),4.);
    up=1.02+.49*jab;flex=2.19-2.05*jab;wide=-.11;twist=.33*sin(t);knee=.32;hip=.19;bob=.025*cos(2.*t);lean=.1;
  }
  else if (A > 11.5) {
    // Selfie, free hand waving
    up=s>0.?1.88:2.45;flex=s>0. ? .21:.81;wide=s>0. ? .02:.67+.22*sin(t);nod=-.21;twist=.08*sin(t);
  }
  else if (A > 10.5) {
    // Lean forward and shade the eyes with one hand.
    up = s>0. ? 1.2 : .04; flex = s>0. ? 1.85 : .34;
    wide = s>0. ? .33 : .05; lean=.09; twist=.22*sin(.45*t); nod=-.11;
  }
  else if (A > 9.5) {
    // Stretch before jogging, with a slow shift of balance.
    float reach=.5+.5*sin(t*.52);
    up=2.8+.18*reach; flex=.32; wide=.36; lean=.04*reach;
    twist=.34*sin(t*.52); bob=.028*reach; nod=-.18;
  }
  else if (A > 8.5) {
    // A spectator points down the road, then hops up and punches the air.
    float rise = smoothstep(-.45,.55,sin(t));
    up = s > 0. ? 1.46 + 1.36*rise : .54;
    flex = s > 0. ? .15 : 1.42; wide = .15; twist = .22*sin(t*.5);
    bob = .09*rise; knee=.22*(1.-rise); hip=knee*.5; lean=.12*(1.-rise);
  }
  else { hip = .22 * S; knee = .25 + .3 * max(0., C); up = 1.4 + .8 * S; wide = .35; flex = 1.2 + .4 * C; bob = .05 * abs(sin(t)); twist = .3 * sin(t); lean = .05 * S; }
  /* shin, then the whole leg */ vec3 K = vec3(.1 * s, .5, -.008), H = vec3(.088 * s, .92, .008); float w = rig.y * smoothstep(.56, .43, p.y); p = mix(p, K + rx(p - K, -knee), w); n = mix(n, rx(n, -knee), w); w = rig.y; p = mix(p, H + rx(p - H, hip), w); n = mix(n, rx(n, hip), w);
  /* forearm, then the whole arm */ wide -= .12; vec3 E = vec3(.262 * s, 1.13, .018), U = vec3(.176 * s, 1.392, .004); w = rig.x * smoothstep(1.18, 1.06, p.y); p = mix(p, E + rx(p - E, flex), w); n = mix(n, rx(n, flex), w); w = rig.x; p = mix(p, U + rz(rx(p - U, up), wide * s), w); n = mix(n, rz(rx(n, up), wide * s), w);
  if (rig.z > .8 && rig.z < 2.5) { vec3 N = vec3(0., 1.5, .01); p = N + ry(rx(p - N, -nod), sin(t * .31 + act.y * 3.) * .16 + act.z); n = ry(rx(n, -nod), sin(t * .31 + act.y * 3.) * .16 + act.z); }
  if (p.y > .8 || rig.x > .1) { vec3 B = vec3(0., .95, 0.); float k = smoothstep(.85, 1.3, position.y); if (rig.x > .1) k = 1.; p = mix(p, B + ry(rx(p - B, -lean), twist), k); n = mix(n, ry(n, twist), k); } p.y += bob; n = normalize(n);
}`;
const NOISE = 'float hq(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); } float nq(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hq(i), hq(i+vec3(1,0,0)), f.x), mix(hq(i+vec3(0,1,0)), hq(i+vec3(1,1,0)), f.x), f.y), mix(mix(hq(i+vec3(0,0,1)), hq(i+vec3(1,0,1)), f.x), mix(hq(i+vec3(0,1,1)), hq(i+vec3(1,1,1)), f.x), f.y), f.z); }';
const NOW = { value: 0 }; let MAT = null;
function material() {
  if (MAT) return MAT; const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.now = NOW; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}\nattribute vec4 style; attribute vec3 cTop, cBot, cSkin, cHair; varying vec3 vR, vRig, vT, vB, vS, vH; varying vec4 vY;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, P0 = position; pose(P0, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = P0; vR = position; vRig = rig; vT = cTop; vB = cBot; vS = cSkin; vH = cHair; vY = style;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR, vRig, vT, vB, vS, vH; varying vec4 vY; float gRough; ${NOISE}\nfloat el(vec2 p, vec2 c, vec2 r){ return length((p - c) / r); }`).replace('#include <color_fragment>', `
    { vec3 p = vR, c; float k = vRig.z, a = abs(p.x), n1 = nq(p * 9.), n2 = nq(p * 34.); gRough = .82; vec3 skin = vS * (.9 + .14 * n1); vec2 q = vec2(a, p.y);
      if(k>3.5){ c=p.y>.77 ? vec3(.012,.02,.03) : vec3(.08,.26,.43);gRough=.16;} else if (k > 2.5) { c = vY.w < .4 ? vec3(.82) : vY.w < .7 ? vec3(.05) : vec3(.3, .16, .08); if (p.y < .02) c = mix(c, vec3(.75), .7); gRough = .5; }
      else if (k > 1.5) { c = (k > 2.1 ? vec3(.09, .045, .025) : vH) * (.55 + .75 * nq(vec3(p.x * 90., p.y * 7., p.z * 90.))); gRough = .55; }
      else if (k > .8) { c = skin; gRough = .52; if (p.z < -.03) { /* the face */
          c = mix(c, vec3(vS.r * 1.02, vS.g * .72, vS.b * .68), .3 * smoothstep(1.3, .3, el(q, vec2(.043, 1.607), vec2(.022, .016))) + .25 * smoothstep(1.2, .3, el(q, vec2(0., 1.608), vec2(.014, .011)))); c *= 1. - .3 * smoothstep(1.5, .5, el(q, vec2(.031, 1.65), vec2(.023, .013)));
          float e = el(q, vec2(.031, 1.6475), vec2(.0145, .0056)); if (e < 1.) { c = vec3(.56, .53, .5); float i = length(q - vec2(.0305, 1.648)); if (i < .0056) c = mix(vec3(.17, .1, .05), vS * .3, .4); if (i < .0026) c = vec3(.01); if (length(q - vec2(.029, 1.6503)) < .0012) c = vec3(1.); gRough = .12; } c = mix(c, vec3(.05, .03, .025), smoothstep(.35, 0., abs(e - 1.05)) * step(1.647, p.y) * .85);
          float br = el(vec2(a, p.y - .0035 * smoothstep(.02, .045, a)), vec2(.032, 1.6705), vec2(.018, .0036)); c = mix(c, vH * .5, .8 * smoothstep(1.25, .7, br)); float lip = el(q, vec2(0., 1.5765), vec2(.0215, .0085)); c = mix(c, vec3(vS.r * .78, vS.g * .43, vS.b * .42), .8 * smoothstep(1.1, .8, lip)); c *= 1. - .5 * smoothstep(.0014, .0004, abs(p.y - 1.5765)) * step(a, .019);
          if (vY.w > .55 && vY.y < .7) { float b = smoothstep(1.625, 1.59, p.y) * smoothstep(1.52, 1.545, p.y) * step(1.15, lip); c = mix(c, vH * .7, b * (.35 + .5 * nq(p * 260.))); } if (fract(vY.w * 7.3) > .55) { float g = min(el(q, vec2(.032, 1.6465), vec2(.0225, .0165)), step(.006, abs(p.y - 1.652)) * 9. + step(.014, a) * 9.); if (g < 1.) { c = vec3(.015); gRough = .08; } } } }
      else { bool dress = k > .3, sleeve = p.y > vY.x && p.y > .9; float fold = nq(vec3(p.x * 13., p.y * 5., p.z * 13.)); vec3 top = vT, bot = vB; float pt = vY.z;
        if (pt > .8) { float f = nq(p * 17. + 4.), l = nq(p * 23. + 19.); top = mix(top, vec3(1., .93, .8), smoothstep(.62, .68, f)); top = mix(top, vB * 1.2 + .1, smoothstep(.66, .7, l)); } else if (pt > .62) top = mix(top, vec3(.92), step(.5, fract(p.y * 17.))); else if (pt > .5) { top *= .8 + .4 * step(.5, fract(p.y * 13.)) * step(.5, fract((p.x + p.z) * 13.)); } else if (pt > .38 && p.z < 0. && el(vec2(p.x, p.y), vec2(0., 1.27), vec2(.08, .06)) < 1.) top = mix(top, vec3(.95), step(.45, nq(p * 40.)));
        if (vRig.x > .5) { c = sleeve ? top : skin; if (abs(p.y - vY.x) < .008) c *= .7; if (!sleeve) gRough = .55; } else if (p.y > 1.452 - .1 * smoothstep(.07, 0., a) * step(p.z, 0.)) { c = skin; gRough = .55; }
        else if (dress) { c = top; if (abs(p.y - 1.06) < .013) c *= .55; } else if (p.y > .955) { c = top; } else if (p.y > .925 && pt < .5) { c = vec3(.1, .06, .04); gRough = .4; if (a < .02 && p.z < 0.) c = vec3(.7, .6, .35); } else if (p.y > vY.y) { c = bot * (.86 + .22 * n2); if (abs(a - .165) < .003) c *= .75; } else { c = skin; gRough = .55; }
        c *= .72 + .42 * fold; c *= mix(.68, 1., smoothstep(0., .05, abs(vRig.x - .5) * step(p.y, 1.35) + step(1.35, p.y))); c *= mix(.7, 1., smoothstep(0., .035, a + step(.86, p.y) + step(p.y, .5))); }
      diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;');
  }; depth.onBeforeCompile = (s) => { s.uniforms.now = NOW; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', 'vec3 transformed = position, N0 = vec3(0., 1., 0.); pose(transformed, N0);'); }; return MAT = { m, depth };
}

const SKINS = [0xf0c8a4, 0xe0ac82, 0xc98d62, 0xa86e48, 0x7d4e32, 0x573522], HAIRS = [0x120d0a, 0x23160e, 0x4a2c18, 0x7a5230, 0xc79a58, 0x8f8a84, 0x6a2a16], TOPS = [0xf3efe6, 0x1d2530, 0xe8543f, 0x18a39a, 0xf4b63a, 0xf08db0, 0x4f8fd8, 0x7ac7a0, 0xdedad0, 0x6b4a9a, 0xff8a5a, 0x2f4f3a], BOTS = [0x2c3c5c, 0x1b1d22, 0xb9a27c, 0x59708f, 0xd9d3c4, 0x47503a, 0x7a4a3a];
const lin = (h) => new THREE.Color(h).toArray();
export function look(r, warm) { const of = (L) => L[Math.floor(r() * L.length)], kind = Math.floor(r() * KINDS.length), shorts = r() < (warm ? 0.6 : 0.15), hat = KINDS[kind][1] === 'cap' || KINDS[kind][1] === 'hat'; return { kind, top: lin(of(TOPS)), bot: lin(of(BOTS)), skin: lin(of(SKINS)), hair: lin(hat ? of([0xe9dcc0, 0xffffff, 0x20242c, 0xc23a2c, 0x2a5fa0]) : of(HAIRS)), k: (KINDS[kind][2] ? 0.94 : 1) * (0.95 + r() * 0.1), style: [warm ? (r() < 0.3 ? 1.36 : 1.2 + r() * 0.04) : r() < 0.5 ? 0.9 : 1.2, shorts ? 0.52 + r() * 0.12 : KINDS[kind][2] && !shorts ? 0.16 + r() * 0.1 : 0.1, r(), r()] }; }

/** Everyone beside a road. `list`: { s, d, act, go (m/s along the road), face } */
export class Folk {
  constructor(scene, track, list, { lite = false } = {}) {
    this.track = track; this.reach = lite ? 110 : 190; this.near = lite ? 9 : 15; this.list = list; const { m, depth } = material(), most = lite ? 34 : 64; this.sets = kit().map((L) => L.map((g0, far) => { const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); for (const [k, n] of [['act', 4], ['style', 4], ['cTop', 3], ['cBot', 3], ['cSkin', 3], ['cHair', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage)); const I = new THREE.InstancedMesh(g, m, most); I.customDepthMaterial = depth; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.count = 0; I.frustumCulled = false; I.castShadow = !far; I.receiveShadow = !far; I.visible = false; scene.add(I); return I; })); this.most = most; this.o = new THREE.Object3D(); this.P = {}; this.f = new THREE.Vector3();
    for (const q of list) { q.at = q.d; q.yaw = null; q.ph = q.ph ?? Math.random() * 6.28; }
  }
  update(dt, cam, rider) {
    NOW.value = (NOW.value + dt) % 3600; for (const L of this.sets) for (const I of L) I.count = 0; const P = this.P, o = this.o, f = this.f, s0 = rider?.s ?? 0; cam.getWorldDirection(f);
    for (const q of this.list) {
      const ds = q.s - s0; if (ds > this.reach || ds < -30) continue; let act = q.act, go = q.go ?? 0, w = q.w ?? 5; const side = Math.sign(q.d), fast = rider && rider.v > 12;
      /* a race comes by: stop and look, and get well away from anyone who leaves the road */
      if (fast && ds < 46 && ds > -14 && q.watch) { act = q.watch; go = 0; w = (q.watch === 3 ? 5 : 3) + q.ph * .32; } const flee = rider && Math.abs(rider.d) > 5.6 && Math.sign(rider.d) === side && ds < 34 && ds > -3; q.out = damp(q.out ?? 0, flee ? 3.4 : 0, flee ? 7 : 1.2, dt); if (flee && q.out < 2.9) { act = 2; w = 13; }
      q.gaze=damp(q.gaze??0,fast && !go && !flee && Math.abs(ds)<35 ? side*clamp(ds*.042,-.56,.56) : 0,8,dt);
      q.s += go * dt; if (q.lo !== undefined) { if (q.s < q.lo) q.s = q.hi; else if (q.s > q.hi) q.s = q.lo; } this.track.place(q.s, q.d + side * q.out, P); const dx = P.x - cam.position.x, dz = P.z - cam.position.z, far = Math.hypot(dx, dz); if (dx * f.x + dz * f.z < -1.5 || far > this.reach) continue;
      const toRoad = -P.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2), want = go ? -P.h + (go > 0 ? 0 : Math.PI) : act === 2 ? toRoad + Math.PI : q.act === act && q.face !== undefined ? -P.h + q.face : toRoad + clamp(ds * -0.02, -0.8, 0.8) * side; let turn = q.yaw === null ? 0 : want - q.yaw; turn -= Math.round(turn / 6.2832) * 6.2832; q.yaw = q.yaw === null ? want : q.yaw + turn * Math.min(1, dt * 7);
      const I = this.sets[q.look.kind][far < this.near ? 0 : 1], n = I.count; if (n >= this.most) continue; I.count++; const L = q.look, g = I.geometry.attributes; o.position.set(P.x, P.y + (q.y ?? 0), P.z); o.rotation.set(0, q.yaw, 0); o.scale.setScalar(L.k); o.updateMatrix(); I.setMatrixAt(n, o.matrix); g.act.setXYZW(n, act, q.ph, q.gaze, act === 1 ? Math.abs(go || 1.3) * 4.6 : act === 2 ? Math.max(w, Math.abs(go) * 3.3) : w); g.style.setXYZW(n, ...L.style); g.cTop.setXYZ(n, ...L.top); g.cBot.setXYZ(n, ...L.bot); g.cSkin.setXYZ(n, ...L.skin); g.cHair.setXYZ(n, ...L.hair);
    }
    for (const L of this.sets) for (const I of L) { I.visible = I.count > 0; I.geometry.instanceCount = I.count; if (I.count) { I.instanceMatrix.needsUpdate = true; for (const k of ['act', 'style', 'cTop', 'cBot', 'cSkin', 'cHair']) I.geometry.attributes[k].needsUpdate = true; } }
  }
}
/** Who stands where: thick at the start and the finish, a street's worth where there is a street, a few in the wild. */
export function settle(track, theme, lite) {
  const r = rng(track.seed * 7 + 77), L = [], W = theme.folk ?? {}, warm = !theme.rain, end = track.finish + 60, put = (o) => { L.push({ look: look(r, warm), ph: r() * 6.28, ...o }); };
  for (const at of [track.start, track.finish]) for (let i = 0; i < (lite ? 78 : 172); i++) { const act = [3,4,5,6,9,8,10,11][r()*8|0]; put({ s: at - 26 + r() * 56, d: (r() < 0.5 ? -1 : 1) * (9 + r() * 2.8), act, w: act === 3 || act === 8 ? 5 + r() * 2 : 4 }); }
  const thin = lite ? 1.8 : 1; for (const [side, every, a, b] of W.walk ?? []) for (let s = 30; s < end; s += every * thin * (0.4 + r() * 1.2)) { const k = r(), dir = r() < 0.5 ? -1 : 1, jog = k > 0.86, d = side * (a + r() * (b - a)), watch = [3, 4, 5, 6][r() * 4 | 0]; if (k < 0.62 || jog) put({ s, d, act: jog ? 2 : 1, go: dir * (jog ? 3 + r() : 1.1 + r() * 0.5), lo: 20, hi: end, watch }); else { const m = 2 + (r() * 2 | 0), t = r() * 6; for (let i = 0; i < m; i++) put({ s: s + Math.cos(t + i * 6.28 / m) * 0.55, d: d + Math.sin(t + i * 6.28 / m) * 0.45, act: 7, face: Math.atan2(-Math.sin(t + i * 6.28 / m), Math.cos(t + i * 6.28 / m)) * -1 + Math.PI, w: 2.4, watch }); } }
  for (const [side, every, a, b] of W.stand ?? []) for (let s = 90; s < end; s += every * thin * (0.4 + r() * 1.2)) { const m = 1 + (r() * 4 | 0), d = side * (a + r() * (b - a)); for (let i = 0; i < m; i++) put({ s: s + i * 0.9 + r() * 0.4, d: d + side * r() * 1.2, act: [0, 7, 8, 4, 6][r() * 5 | 0], w: 3 + r(), watch: [3, 4, 5, 6][r() * 4 | 0] }); }
  // Fans gather in pockets along the course, with an aisle for parked bikes.
  for (let at = track.start + 165, i = 0; at < track.finish - 100; at += 320, i++) {
    const side = i % 2 ? -1 : 1;
    for (let j = 0; j < (lite ? 15 : 34); j++) {
      put({s: at + j * .78, d: side * (8.4 + r() * 1.4), act: [7,7,10,11,6][j%5],
        face: side * Math.PI / 2 + (j%2 ? .8 : -.8), watch: [9,3,4,5,8,6,11][j%7], w: 2.1 + r()});
    }
  }
  for(let s=track.start+80;s<track.finish-60;s+=lite?240:135) {
    const side=r()<.5?-1:1;
    for(let j=0;j<5;j++) put({s:s+j*1.3,d:side*(8.7+r()*1.3),
      act:j===0?10:j===4?6:1, go:j>0&&j<4?1.3:0, watch:[3,4,5,9,6][j],w:2+r()});
  }
  for(let at=track.start+44,i=0;at<track.finish-40;at+=110,i++){
    const side=i%2?-1:1;
    const act=[14,15,12,13][i%4];
    for(let j=0;j<(act===15?4:2);j++){
      put({s:at+j*1.65,d:side*(8.6+.3*j),act:act===12&&j?4:act,
        w:act===15?4.1:act===13?5:2.1,ph:j*.26,face:side*Math.PI/2});
    }
  }
  return L;
}
