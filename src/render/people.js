import { BLOWS } from '../sim/race.js';
import * as THREE from 'three';
import { Shape } from './shapes.js';
import { REST, ROW, bodySkin, boot, clothMaterial, fist, gearMaterial, hair, helmet, openHelmet, speakerHead } from './figure.js';
import { Spring, clamp, damp, smooth, TAU } from '../core/math.js';

/**
 * Bodies. A body is fifteen points. On the bike they are solved with two-bone
 * IK (hands on the bars, feet on the pegs); knocked off, the same points become
 * a verlet ragdoll that carries the speed it had; then they are walked back.
 * One set of limbs is drawn over all of them, every rider in the same few draws.
 */
export const J = { pelvis: 0, chest: 1, head: 2, sl: 3, sr: 4, el: 5, er: 6, hl: 7, hr: 8, pl: 9, pr: 10, kl: 11, kr: 12, fl: 13, fr: 14 };
const TORSO = 0.5, NECK = 0.3, SHO = 0.19, ARM = 0.3, FORE = 0.28, HIP = 0.1, THIGH = 0.43, SHIN = 0.44;
const STICKS = [[0, 1, TORSO], [1, 2, NECK], [1, 3, SHO], [1, 4, SHO], [3, 4, SHO * 2], [3, 5, ARM], [4, 6, ARM], [5, 7, FORE], [6, 8, FORE], [0, 9, HIP], [0, 10, HIP], [9, 10, HIP * 2], [9, 11, THIGH], [10, 12, THIGH], [11, 13, SHIN], [12, 14, SHIN], [0, 3, Math.hypot(TORSO, SHO)], [0, 4, Math.hypot(TORSO, SHO)], [1, 9, Math.hypot(TORSO, HIP)], [1, 10, Math.hypot(TORSO, HIP)]];
const SPREAD = [[2, 0, 0.62], [13, 0, 0.42], [14, 0, 0.42], [7, 1, 0.24], [8, 1, 0.24], [11, 12, 0.14], [2, 3, 0.26], [2, 4, 0.26]];     // never closer than this
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), e = V(), UP = new THREE.Vector3(0, 1, 0);
const mix = (o, p, t) => o.lerp(p, t);

/** The elbow or knee between `from` and `to`, bent towards `pole`; `to` is pulled in if it is out of reach. */
function reach(from, to, l1, l2, pole, mid) {
  a.subVectors(to, from); const L = clamp(a.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995); a.normalize(); to.copy(from).addScaledVector(a, L);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize(); mid.copy(from).addScaledVector(a, x).addScaledVector(b, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
}

export class Body {
  constructor(seed = 0) {
    this.p = Array.from({ length: 15 }, V); this.was = Array.from({ length: 15 }, V); this.q = Array.from({ length: 15 }, V); this.mode = 'ride'; this.mix = 1; this.seed = seed; this.t = seed * 3.1; this.phase = 0;
    this.tuck = new Spring(60, 12); this.sway = new Spring(110, 9); this.dip = new Spring(210, 13); this.nod = new Spring(90, 9); this.turn = 0; this.cheer = 0; this.foot = 0; this.swing = V();
  }
  /** Points in the bike's own frame (origin on the ground, -Z ahead, +X right). r: the rider of the rules; f: what the frame feels like. */
  ride(r, dt, f) {
    const p = this.p, T = this.t += dt, speed = r.v, k = clamp(speed / 55, 0, 1.3), still = 1 - smooth(1, 7, speed), side = r.lean;
    const tuck = this.tuck.update(clamp(smooth(12, 48, speed) * 0.75 + (r.rushing ? 0.45 : 0) - (r.ctl.brake ? 0.5 : 0) + (['kestrel','tandav','swift','nova'].includes(r.bike?.id) ? 0.42 : 0) - this.cheer, -0.35, 1.2), dt), sway = this.sway.update(r.flinch * 0.75, dt), dip = this.dip.update(f.squash, dt), nod = this.nod.update(r.ctl.brake ? 0.16 : r.ctl.gas ? -0.05 : 0, dt), buzz = Math.sin(T * 41 + this.seed) * 0.004 * k;
    const A = r.attack, kick = A?.kind === 'kick', up = r.air > 0.12 ? 1 : 0; this.stand = damp(this.stand ?? 0, up || r.rushing && speed < 20 ? 1 : 0, 9, dt); this.foot = damp(this.foot, still, 6, dt);
    // Lead the bike with the upper body, then transfer weight across the seat.
    const bend = clamp(side + 0.12 * f.steer, -0.85, 0.85);
    this.hang = damp(this.hang ?? 0, bend, 7, dt);
    const breath = Math.sin(T * (2.5 + 0.08 * (this.seed % 5))) * still;
    const brace = this.stand * clamp(-(r.vy ?? 0) / 6, 0, 1);
    const strikeT = A?.t ?? 0, timing = A && BLOWS[A.kind];
    const hit = timing?.hit ?? 0.2, end = timing?.all ?? 0.5;
    const back = smooth(0, hit * 0.55, strikeT);
    const out = smooth(hit * 0.55, hit, strikeT);
    const home = smooth(hit + 0.045, end, strikeT);
    const drive = (A?.side ?? 0) * (out - home);
    const wind = (A?.side ?? 0) * (back - out);
    p[0].set(this.hang * 0.215 + sway * 0.08 + drive * 0.055,
      0.99 + this.stand * 0.115 - brace * 0.05 - dip * 0.35 + buzz + this.cheer * 0.04,
      0.3 + tuck * 0.045 + this.stand * 0.04 - nod * 0.1);
    const say=this.speech?.gesture??0;
    const accel=clamp((speed-(this.previousV??speed))/Math.max(dt,.001),-23,19);
    this.previousV=speed;
    this.inertia=damp(this.inertia??0,accel*.003,8,dt);
    const bow = .45 - this.inertia + say*.045 + tuck * 0.68 + nod + dip * 0.85 + brace * 0.11
      - breath * 0.023 - Math.abs(drive) * (kick ? 0.24 : 0.15);
    const tilt = .018*breath + bend * 0.42 + sway * 0.72 + drive * (kick ? -0.31 : 0.33) - wind * 0.14;
    this.turn = damp(this.turn, bend * 0.28 + still * 0.07 * Math.sin(T * 1.6), 10, dt);
    const twist = this.turn + wind * 0.42 - drive * (kick ? -0.18 : 0.55);
    a.set(Math.sin(tilt), Math.cos(bow), -Math.sin(bow)).normalize(); p[1].copy(p[0]).addScaledVector(a, TORSO); c.set(Math.cos(twist), -Math.sin(tilt) * 0.65, Math.sin(twist));
    // Keep the shoulder axis perpendicular to the spine at full extension.
    c.addScaledVector(a, -c.dot(a)).normalize();                     // c: the shoulder line
    const st = f.steer, bar = (s, o) => o.set(s * 0.335 * Math.cos(st), 1.035 - dip * 0.05, -0.355 + s * 0.33 * Math.sin(st)); bar(-1, p[7]); bar(1, p[8]);
    // Reach the controls by bending at the waist before solving the elbows.
    // Leave the striking arm free, and keep the other glove on its grip.
    const grip = (ARM + FORE) * 0.99;
    for (let pass = 0; pass < 5; pass++) {
      let moved = false;
      for (const sign of [-1, 1]) {
        if (A && !kick && sign === A.side) continue;
        d.copy(p[sign < 0 ? 7 : 8]).addScaledVector(c, -sign * SHO);
        e.subVectors(p[1], d);
        if (e.lengthSq() <= grip * grip) continue;
        p[1].copy(d).addScaledVector(e.normalize(), grip);
        a.subVectors(p[1], p[0]).normalize();
        p[1].copy(p[0]).addScaledVector(a, TORSO);
        c.addScaledVector(a, -c.dot(a)).normalize();
        moved = true;
      }
      if (!moved) break;
    }
    p[3].copy(p[1]).addScaledVector(c, -SHO); p[4].copy(p[1]).addScaledVector(c, SHO);
    const look = clamp((A ? A.side * 0.9 : 0) + (f.look ?? 0) + bend * 0.8 + still * Math.tanh(3 * Math.sin(T * 1.17 + this.seed)) * 0.52, -1, 1); this.look = damp(this.look ?? 0, look, 8, dt);
    p[2].copy(p[1]).add(d.set(tilt * 0.12 + this.look * 0.04 - sway * 0.16, 0.231 - tuck * 0.046 + breath * 0.005 - dip * 0.21, -0.125 - tuck * 0.095));
    /* hands: on the bars, which turn, or wherever the fight is */
    if (A && !kick) {
      const s = A.side, h = s < 0 ? 7 : 8, arm = A.kind === 'punch';
      const sh = p[s < 0 ? 3 : 4]; d.set(sh.x + s * (arm ? 0.02 : 0.16), sh.y + (arm ? 0.02 : 0.42), sh.z + (arm ? 0.24 : 0.16)); e.set(sh.x + s * 0.55, sh.y + (arm ? 0.06 : -0.1), sh.z - 0.16); mix(p[h], d, back); mix(p[h], e, out); bar(s, d); mix(p[h], d, home);
    }
    if (say>0 && !A && still>.5) {
      const s=this.speech.hand, h=s<0?7:8;
      p[h].lerp(d.set(.3*s,p[1].y-.02,-.25),say);
    }
    if (this.cheer > 0.02) { const s = this.seed % 2 ? 7 : 8, sh = p[s === 7 ? 3 : 4]; d.set(sh.x + (s === 7 ? -0.14 : 0.14), sh.y + 0.5 + Math.sin(T * 9) * 0.05, sh.z - 0.05); mix(p[s], d, this.cheer); }
    c.set(-0.55, -0.35 + tuck * 0.1, 0.75); reach(p[3], p[7], ARM, FORE, c, p[5]); c.x = 0.55; reach(p[4], p[8], ARM, FORE, c, p[6]);
    /* feet: on the pegs, on the ground at the lights, or in somebody's ribs */
    for (const s of [-1, 1]) {
      const h = s < 0 ? 9 : 10, kn = s < 0 ? 11 : 12, ft = s < 0 ? 13 : 14; p[h].copy(p[0]).add(d.set(s * HIP, -0.02, 0)); p[ft].set(s * 0.2, 0.43, 0.36);
      const inner = clamp(this.hang * s * 1.65, 0, 1); c.set(s * (0.28 + inner * 1.85 + this.stand * 0.23), 0.12, -1);
      if (s < 0) p[ft].lerp(d.set(-0.37, 0.08, 0.12), this.foot);
      if (kick && A.side === s) { d.set(s * 0.32, 0.82, 0.08); p[ft].lerp(d, back); d.set(s * 1.0, 0.92, 0.02); p[ft].lerp(d, out); d.set(s * 0.2, 0.43, 0.36); p[ft].lerp(d, home); c.set(s * 0.4, 1, -0.8); }
      reach(p[h], p[ft], THIGH, SHIN, c, p[kn]);
    }
  }
  converse(dt,m,pose) {
    const p=this.p, t=this.t+=dt;
    const pulse=pose.gesture, breath=Math.sin(t*2.81);
    const sway=.032*Math.sin(t*1.34), twist=.105*Math.sin(t*1.6)+pose.hand*pulse*.16;
    p[0].set(sway,.96,0);
    p[1].set(sway*.25-pose.hand*pulse*.021,1.46+.006*breath,-.035-.032*pulse);
    p[2].copy(p[1]).add(d.set(.012*Math.sin(t*1.4)+pose.brow*.013,.218-.015*pulse,-.042-.01*pulse));
    for(const s of [-1,1]){
      const j=s>0?1:0, active=s===pose.hand, amount=active?pulse:pulse*.27;
      p[3+j].copy(p[1]).add(d.set(s*SHO*Math.cos(twist),s*.009*breath+.032*amount,s*SHO*Math.sin(twist)));
      p[7+j].set(s*(.205+.115*amount),1.03+amount*.435,-.175-.205*amount);
      reach(p[3+j],p[7+j],ARM,FORE,c.set(s*.5,-1,.45),p[5+j]);
      p[9+j].copy(p[0]).add(d.set(s*HIP,0,0));
      p[13+j].set(s*.16,.1,s*.058);
      reach(p[9+j],p[13+j],THIGH,SHIN,c.set(s*.2,0,-1),p[11+j]);
    }
    this.toWorld(m);
  }
  /** Take the points out of the bike's frame. */
  toWorld(m) { for (let i = 0; i < 15; i++) this.q[i].copy(this.p[i]).applyMatrix4(m); }

  /** Let go: from here on it is a ragdoll, carrying `v` (world, m/s). */
  drop(v, rand) { this.mode = 'fall'; const hard = 1.2 + v.length() * 0.055; for (let i = 0; i < 15; i++) { this.p[i].copy(this.q[i]); const h = this.p[i].y - this.q[13].y; d.copy(v).multiplyScalar(0.82 + h * 0.2); d.x += (rand() - 0.5) * hard; d.y += 1.6 + rand() * 1.4 + v.length() * 0.035; d.z += (rand() - 0.5) * hard; this.was[i].copy(this.p[i]).addScaledVector(d, -1 / 90); } this.left = 0; }
  /** `to`: where the rules say the body is; it is drawn there gently, so nobody slides when they get up. */
  fall(dt, ground, to) {
    const p = this.p, w = this.was; this.left += Math.min(dt, 0.06);
    while (this.left >= 1 / 90) {
      this.left -= 1 / 90; const h = 1 / 90; a.subVectors(to, p[0]); const px = clamp(a.x, -4, 4) * 6 * h * h, pz = clamp(a.z, -4, 4) * 6 * h * h;
      for (let i = 0; i < 15; i++) { const x = p[i].x, y = p[i].y, z = p[i].z; p[i].x += (x - w[i].x) * 0.996 + px; p[i].y += (y - w[i].y) * 0.996 - 9.81 * h * h; p[i].z += (z - w[i].z) * 0.996 + pz; w[i].set(x, y, z); }
      for (let n = 0; n < 6; n++) {
        for (const [i, j, L] of STICKS) { a.subVectors(p[j], p[i]); const l = a.length() || 1e-4, k = (l - L) / l * 0.5; p[i].addScaledVector(a, k); p[j].addScaledVector(a, -k); }
        for (const [i, j, L] of SPREAD) { a.subVectors(p[j], p[i]); const l = a.length() || 1e-4; if (l < L) { const k = (l - L) / l * 0.5; p[i].addScaledVector(a, k); p[j].addScaledVector(a, -k); } }
        for (let i = 0; i < 15; i++) { const r = i === 2 ? 0.15 : i < 2 ? 0.14 : 0.07, g = ground(p[i]) + r; if (p[i].y < g) { p[i].y = g; if (n === 5) { w[i].x += (p[i].x - w[i].x) * 0.07; w[i].z += (p[i].z - w[i].z) * 0.07; w[i].y = p[i].y - (p[i].y - w[i].y) * -0.25; } } }
      }
    }
    for (let i = 0; i < 15; i++) this.q[i].copy(p[i]);
  }
  /** Running back: written in the runner's own frame, laid over where the ragdoll came to rest until they are up. */
  run(dt, speed, m, up) {
    const p = this.p, v = speed / 6; this.phase = (this.phase + dt * (0.6 + speed * 0.24)) % 1; const F = this.phase * TAU, bob = Math.abs(Math.sin(F)) * 0.06 * v, crouch = 1 - up;
    p[0].set(Math.sin(F) * 0.02 * v, 0.9 - 0.06 * v + bob - crouch * 0.42, 0); a.set(0, Math.cos(0.1 + v * 0.22 + crouch * 0.8), -Math.sin(0.1 + v * 0.22 + crouch * 0.8)); p[1].copy(p[0]).addScaledVector(a, TORSO); const tw = Math.cos(F - .22) * 0.28 * v; c.set(Math.cos(tw), 0, Math.sin(tw)); p[3].copy(p[1]).addScaledVector(c, -SHO); p[4].copy(p[1]).addScaledVector(c, SHO); p[2].copy(p[1]).add(d.set(0, 0.27, -0.07 - crouch * 0.05));
    for (const [s, h, k, f, sh, el, ha] of [[-1, 9, 11, 13, 3, 5, 7], [1, 10, 12, 14, 4, 6, 8]]) {
      const g = F + (s > 0 ? Math.PI : 0), fwd = Math.cos(g), lift = Math.max(0, -Math.sin(g)); p[h].copy(p[0]).add(d.set(s * HIP, -0.02 + .014*v*Math.sin(g), -.045*fwd*v)); p[f].set(s * 0.1, 0.09 + lift * lift * 0.38 * v, -fwd * 0.41 * v + lift * 0.15 * v); c.set(s * 0.1, 0.1, -1); reach(p[h], p[f], THIGH, SHIN, c, p[k]);
      p[ha].copy(p[sh]).add(d.set(s * (0.07 - Math.max(0, -fwd) * 0.1 * v), -0.36 - 0.12 * (1 - v) + Math.max(0, -fwd) * 0.2 * v, (Math.cos(g-.21)*.32 - .13)*v - crouch*.2)); c.set(s * 0.5, -0.3, 1); reach(p[sh], p[ha], ARM, FORE, c, p[el]);
    }
    this.toWorld(m);
  }
  /** Ease from the pose before (kept in `was`) into the present one. */
  keep() { for (let i = 0; i < 15; i++) this.was[i].copy(this.q[i]); this.mix = 0; }
  blend(dt, time) { if (this.mix >= 1) return; this.mix = Math.min(1, this.mix + dt / time); const k = 1 - smooth(0, 1, this.mix); for (let i = 0; i < 15; i++) this.q[i].lerp(this.was[i], k); }
}

/* ------------------------------------------------------------------ drawing */
const m4 = new THREE.Matrix4(), X = V(), Yv = V(), Z = V(), col = new THREE.Color(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), hinge = V(), out = Array.from({ length: 11 }, () => new THREE.Matrix4()), toe = [V(), V()];
/** A frame at `from` with Y towards `to` and its front (-Z) as near `ahead` as it can be. */
function frame(m, from, dir, ahead) { Yv.copy(dir).normalize(); X.crossVectors(ahead, Yv); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Yv); return m.makeBasis(X, Yv, Z).setPosition(from); }
/** Fifteen points to eleven bones. `up`: which way is up for the feet; `flat` 0..1: how much they mind. */
function bones(q, up, flat) {
  const right = t1.subVectors(q[4], q[3]).normalize(), spine = t2.subVectors(q[1], q[0]).normalize(), F = t3.crossVectors(up3.copy(spine), right).normalize();
  /* the pelvis gives a third of the bend to the thighs, so the back is a curve and not a plank */
  X.subVectors(q[10], q[9]); Z.subVectors(q[11], q[9]).add(q[12]).sub(q[10]).normalize(); hinge.copy(spine).multiplyScalar(0.62).addScaledVector(Z, -0.38).normalize(); t4.crossVectors(hinge, X).normalize(); frame(out[0], q[0], hinge, t4);
  hinge.subVectors(q[2], q[1]).normalize().multiplyScalar(0.22).add(spine); frame(out[1], q[1], hinge, F); hinge.subVectors(q[2], q[1]); frame(out[10], q[1], hinge, F);
  for (const s of [0, 1]) {
    const S = q[3 + s], E = q[5 + s], H = q[7 + s], P = q[9 + s], K = q[11 + s], A = q[13 + s];
    hinge.copy(S).add(H).multiplyScalar(0.5).sub(E).multiplyScalar(9).add(F).addScaledVector(spine, 0.4); frame(out[2 + s], S, Yv.subVectors(E, S).clone(), hinge); frame(out[4 + s], E, Yv.subVectors(H, E).clone(), hinge);
    hinge.copy(P).add(A).multiplyScalar(0.5); hinge.subVectors(K, hinge).multiplyScalar(14).add(t3); if (hinge.dot(t3) < 0 && hinge.length() < 1.6) hinge.addScaledVector(t3, 0.6); frame(out[6 + s], P, Yv.subVectors(K, P).clone(), hinge); frame(out[8 + s], K, Yv.subVectors(A, K).clone(), hinge);
    const shin = Yv.subVectors(A, K).normalize(), T = toe[s].copy(hinge).addScaledVector(shin, -hinge.dot(shin)).normalize(); hinge.addScaledVector(up, -hinge.dot(up)).normalize(); T.lerp(hinge, flat * 0.75).normalize();
  } return F;
}
const up3 = V(), HOME = (() => { bones(REST.map((v) => V().set(...v)), UP, 1); return out.map((m) => m.clone().invert()); })();

/** Riders of a race, all in the same few draws; near ones are finer. */
export class Crew {
  constructor(scene, most) {
    this.most = most; this.data = new Float32Array(ROW * most * 4); this.tex = new THREE.DataTexture(this.data, ROW, most, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.scene = scene; this.trash = [this.tex];
    const cloth = clothMaterial(this.tex), gear = gearMaterial(), G = kit(); this.trash.push(cloth.m, cloth.depth, gear); this.cloth = [0, 1].map((k) => { const g = shared(G.body[k]); g.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const m = new THREE.Mesh(g, cloth.m); m.customDepthMaterial = cloth.depth; m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; });
    this.gear = {}; for (const n of ['cap','long','quiff','tank','full', 'jet', 'slim', 'open', 'beard', 'hair', 'fistL', 'fistR', 'boot']) this.gear[n] = [0, 1].map((k) => { const max = most * (n === 'boot' ? 2 : 1), g = shared(G[n][k]); for (const [a, z] of [['mood',4],['expression', 3], ['iA', 4], ['iB', 3], ['iC', 3], ['iD', 3]]) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(max * z), z).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const I = new THREE.InstancedMesh(g, gear, max); I.count = 0; I.frustumCulled = false; I.castShadow = k === 0; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(I); return I; });
    const arms = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }); this.arms = {}; for (const [n, g] of Object.entries(weapons())) { const I = new THREE.InstancedMesh(g, arms, most); I.count = 0; I.frustumCulled = false; I.castShadow = true; scene.add(I); this.arms[n] = I; }
  }
  begin() { this.n = 0; this.far = [0, 0]; for (const n in this.gear) for (const I of this.gear[n]) I.count = 0; for (const n in this.arms) this.arms[n].count = 0; }
  #piece(name, lod, m, look) { const I = this.gear[name][lod], i = I.count++, A = I.geometry.attributes, k = look.rgb; I.setMatrixAt(i, m); A.mood.setXYZW(i,look.smile??0,look.brow??0,look.squint??0,look.rounded??0); A.expression.setXYZ(i, look.blink ?? 0, look.gaze ?? 0, look.jaw ?? 0); A.iA.setXYZW(i, ...k.helmet, look.shell ?? 0); A.iB.setXYZ(i, ...k.trim); A.iC.setXYZ(i, ...k.skin); A.iD.setXYZ(i, ...(['cap','long','quiff','tank','hair','beard','jet','slim'].includes(name) ? k.hair : k.visor)); }
  draw(q, look, weapon, spin = 0, { up = UP, flat = 1, lod = 0 } = {}) {
    if (this.n >= this.most) return; look.rgb ??= Object.fromEntries(Object.entries({ jacket: 0x444444, trim: 0xffffff, pants: 0x222222, helmet: 0x888888, visor: 0x111111, skin: '#b57a50', hair: '#1b1412' }).map(([k, v]) => [k, col.set(look[k] ?? v).toArray()]));
    const F = bones(q, up, flat), i = this.n++, D = this.data; let o = i * ROW * 4; for (let b = 0; b < 11; b++) { const e = m4.multiplyMatrices(out[b], HOME[b]).elements; for (let r = 0; r < 3; r++) { D[o++] = e[r]; D[o++] = e[r + 4]; D[o++] = e[r + 8]; D[o++] = e[r + 12]; } }
    const k = look.rgb; for (const [c, w] of [[k.jacket, look.number === 7 ? -1 : look.cut ?? 0], [k.trim, look.bulk ?? 0], [k.pants, look.stripe ?? 0.7]]) { D[o++] = c[0]; D[o++] = c[1]; D[o++] = c[2]; D[o++] = w; } this.cloth[lod].geometry.attributes.who.setX(this.far[lod]++, i);
    /* head: looks where the road goes */
    const hf = t4.copy(F).addScaledVector(up, look.nod ?? 0.35); if (look.turn) hf.applyAxisAngle(up, -look.turn); hinge.subVectors(q[2], q[1]).normalize().lerp(up, (look.lift ?? .6) * flat); frame(m4, q[2], hinge, hf); this.#piece(look.face ?? 'full', lod, m4, look); if (look.long) this.#piece('hair', lod, m4, look);
    for (const s of [0, 1]) {
      const E = q[5 + s], H = q[7 + s]; Yv.subVectors(H, E); hinge.copy(up).addScaledVector(F, -0.15); frame(m4, H, Yv.clone(), hinge); this.#piece(s ? 'fistR' : 'fistL', lod, m4, look);
      const A = q[13 + s]; hinge.copy(toe[s]).multiplyScalar(-1); Z.copy(hinge); Yv.subVectors(q[11 + s], A).normalize(); Yv.addScaledVector(Z, -Yv.dot(Z)).normalize(); X.crossVectors(Yv, Z).normalize(); m4.makeBasis(X, Yv, Z).setPosition(A); this.#piece('boot', lod, m4, look);
    }
    if (weapon) { const h = q[look.arm ?? 8], el = q[(look.arm ?? 8) - 2]; a.subVectors(h, el).normalize(); hinge.copy(a).multiplyScalar(0.35 + spin).addScaledVector(up, 0.75 - spin * 0.6).addScaledVector(F, -0.25); frame(m4, t4.copy(h), hinge, F); const I = this.arms[weapon]; I.setMatrixAt(I.count++, m4); }
  }
  end() {
    this.tex.needsUpdate = true; for (const k of [0, 1]) { const g = this.cloth[k].geometry; g.instanceCount = this.far[k]; this.cloth[k].visible = this.far[k] > 0; g.attributes.who.needsUpdate = true; }
    for (const n in this.gear) for (const I of this.gear[n]) { I.visible = I.count > 0; if (!I.count) continue; I.instanceMatrix.needsUpdate = true; I.geometry.instanceCount = I.count; for (const a of ['mood','expression', 'iA', 'iB', 'iC', 'iD']) I.geometry.attributes[a].needsUpdate = true; } for (const n in this.arms) { this.arms[n].visible = this.arms[n].count > 0; this.arms[n].instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const x of this.trash) if (!x.isMaterial) x.dispose(); }
}
/** The same clay, with room for its own instances. */
function shared(g) { const o = new THREE.InstancedBufferGeometry(); o.index = g.index; for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); return o; }
let KIT = null;
/** Sculpted once a visit; the second of each pair is for far away. */
export function kit() { return KIT ??= { ...Object.fromEntries(['cap','long','quiff','tank'].map(n=>{const g=speakerHead(n);return [n,[g,g]];})), body: [bodySkin(0.018), bodySkin(0.042)], jet: [openHelmet(.009,false,true), openHelmet(.021,false,true)],
    slim: [openHelmet(.009,false,true,true),openHelmet(.021,false,true,true)], full: [helmet(0.009), helmet(0.028)], open: [openHelmet(0.013, false), openHelmet(0.027, false)], beard: [openHelmet(0.013, true), openHelmet(0.027, true)], hair: [hair(0.015), hair(0.03)], fistL: [fist(0.0088, -1), fist(0.022, -1)], fistR: [fist(0.0088, 1), fist(0.022, 1)], boot: [boot(0.0125), boot(0.028)] }; }
const weapons = () => ({
  club: new Shape().lathe([[0, -0.1], [0.022, -0.09], [0.017, -0.07], [0.019, 0.1], [0.03, 0.32], [0.041, 0.52], [0.039, 0.6], [0.028, 0.635], [0, 0.64]], 0xa06c38, {}, 18).lathe([[0.0205, -0.06], [0.0215, 0.1]], 0x20201f, {}, 14).lathe([[0.0425, 0.47], [0.0435, 0.485], [0.0425, 0.5]], 0x8d949e, {}, 16).done(),
  chain: (() => { const S = new Shape(); for (let i = 0; i < 13; i++) S.add(new THREE.TorusGeometry(0.024, 0.0075, 7, 12), 0xb6bec8, { at: [0, i * 0.047 - 0.04, 0], turn: [0, i % 2 ? Math.PI / 2 : 0, 0], scale: [0.7, 1.35, 1] }); return S.done(); })(),
});

/** A scarf: a strip of cloth hung from a neck. */
export class Scarf {
  constructor(scene, color) { this.n = 9; this.p = Array.from({ length: this.n }, V); this.w = Array.from({ length: this.n }, V); this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3)); const I = []; for (let i = 0; i < this.n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.g.setIndex(I); this.mesh = new THREE.Mesh(this.g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; scene.add(this.mesh); this.t = 0; this.new = true; }
  update(dt, at, wind, side) {
    if (this.new || at.distanceTo(this.p[0]) > 8) { this.p.forEach((q, i) => { q.copy(at).addScaledVector(wind, i * 0.004); this.w[i].copy(q); }); this.new = false; } this.t += dt; const mv = V().subVectors(at, this.p[0]); for (let i = 1; i < this.n; i++) { this.p[i].add(mv); this.w[i].add(mv); }      // it rides with the neck; only the wind moves it
    const h = Math.min(dt, 0.033), S = wind.length(); this.p[0].copy(at); for (let i = 1; i < this.n; i++) { const p = this.p[i], w = this.w[i], f = Math.sin(this.t * 17 - i * 0.95) * (0.25 + i * 0.09) * S * 0.6; a.subVectors(p, w).multiplyScalar(0.93); w.copy(p); p.add(a).addScaledVector(wind, h * h * 9).addScaledVector(side, f * h * h * 9); p.y += (-9.8 + Math.cos(this.t * 13 - i * 0.8) * S * 1.8) * h * h; }
    for (let k = 0; k < 4; k++) for (let i = 1; i < this.n; i++) { a.subVectors(this.p[i], this.p[i - 1]); const l = a.length() || 1e-4; this.p[i].addScaledVector(a, (0.085 - l) / l); }
    const P = this.g.attributes.position; for (let i = 0; i < this.n; i++) { const wd = 0.05 + i * 0.004; P.setXYZ(i * 2, this.p[i].x, this.p[i].y + wd, this.p[i].z); P.setXYZ(i * 2 + 1, this.p[i].x + side.x * 0.02, this.p[i].y - wd, this.p[i].z + side.z * 0.02); } P.needsUpdate = true; this.g.computeVertexNormals();
  }
}
