import { Performance } from './acting.js';
import { CAST } from '../story/cast.js';
import * as THREE from 'three';
import { TINTS, TRAFFIC, carMaterial, carShape } from './vehicles.js';
import { AXLE, WHEEL, Garage } from './bikes3d.js';
import { Body, Crew, Scarf } from './people.js';
import { World } from './world.js';
import { Bits, Rain } from './fx.js';
import { Extras } from './extras.js';
import { RIDER, tag } from './post.js';
import { HALF } from '../sim/track.js';
import { Spring, clamp, damp, lerp, smooth } from '../core/math.js';

/** Shows a Race. Reads the rules, never changes them. */
const MOST = 18, CAP = 34, V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), P = {}, m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pos = V(), col = new THREE.Color(), a = V(), b = V(), c = V();
const compose = (out, x, y, z, rx, ry, rz) => out.compose(pos.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one);

export class View {
  constructor(renderer, race, { shadows = true, post = null, lite = false } = {}) {
    this.post = post; this.near = lite ? 1 : 3; this.lite = lite;
    this.r = renderer; this.race = race; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.12, 1500); this.world = new World(renderer, this.scene, race.track, { shadows, lite }); const T = this.theme = this.world.theme;
    renderer.toneMappingExposure = T.night ? 1.25 : 1.18; const env = this.env = this.#reflections(renderer); this.scene.environment = env.texture; this.scene.environmentIntensity = T.night ? 1.0 : 0.6;
    const before = new Set(this.scene.children); this.crew = new Crew(this.scene, MOST); this.bits = new Bits(this.scene); if (T.rain || T.snow) this.rain = new Rain(this.scene, T.snow ? 1500 : 700, !!T.snow);
    const inst = (g, mat, n) => { const I = new THREE.InstancedMesh(g, mat, n); I.frustumCulled = false; I.castShadow = true; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.count = 0; this.scene.add(I); return I; };
    this.garage = new Garage(this.scene, race.riders.map((r) => r.bike.id).concat(race.cops.length ? 'marut' : []), MOST + 4);
    for (const o of this.scene.children) if (!before.has(o)) o.traverse((x) => { if (x.isMesh && x.material) for (const y of [x.material].flat()) tag(y, RIDER); });
    this.extras = new Extras(this.scene, race, T);
    this.cars = {}; for (const k in TRAFFIC) if (k !== 'cow' || race.cows) { const mat = carMaterial(k); this.cars[k] = [false, true].map((far) => { const I = inst(carShape(k, far), mat, CAP); I.castShadow = !far; return I; }); }
    this.kin = new Map(); this.shake = 0; this.camP = V(); this.camL = V(); this.roll = 0; this.fov = 62; this.first = true; this.t = 0; this.lamps = []; this.punchIn = 0; this.mode = 'chase'; this.focus = V(); this.old = V();
    if (T.night) { const g = document.createElement('canvas'); g.width = 128; g.height = 256; const x = g.getContext('2d'); for (let i = 0; i < 256; i++) { const k = 1 - i / 256, w = 10 + i * 0.21, G = x.createLinearGradient(64 - w, 0, 64 + w, 0), al = Math.min(1, i / 26) * k ** 1.3 * 0.62; G.addColorStop(0, 'rgba(255,240,205,0)'); G.addColorStop(0.5, `rgba(255,240,205,${al})`); G.addColorStop(1, 'rgba(255,240,205,0)'); x.fillStyle = G; x.fillRect(0, 255 - i, 128, 1); } this.beam = new THREE.Mesh(new THREE.PlaneGeometry(15, 34, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, -17), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 })); this.scene.add(this.beam); }
  }
  /** What chrome sees: the sky of the place, once. */
  #reflections(r) { const p = new THREE.PMREMGenerator(r), t = p.fromCubemap(this.world.cube.texture); p.dispose(); return t; }
  #of(r) { let k = this.kin.get(r); if (!k) { k = { body: new Body(this.kin.size), spin: Math.random() * 6, yaw: 0, roll: 0, steer: 0, pitch: new Spring(70, 9), squash: 0, at: V(), vel: V(), mode: 'ride', scarf: r.look.scarf ? new Scarf(this.scene, r.look.scarf) : null }; this.kin.set(r, k); } return k; }

  /** Cut to somebody going down. Not when a car is coming: the player has to see that. */
  takedown(r) { const p = this.race.player; if (this.t < (this.nextShot ?? 0) || this.race.cars.some((o) => o.s > p.s - 4 && o.s < p.s + 75)) return false; this.nextShot = this.t + 9; this.shot = { r, t: 0 }; return true; }
  /** Something happened in the race: show it. Returns how hard the hit felt to the player, 0..1. */
  event(ev) {
    const p = this.race.player, k = ev.r && this.#of(ev.r);
    if (ev.type === 'hit') { const o = this.#of(ev.o); this.bits.burst(a.copy(o.body.q[1]), ev.kind === 'club' ? 16 : 9); if (ev.o === p) this.shake = Math.max(this.shake, 0.55); if (ev.r === p) { this.shake = Math.max(this.shake, 0.32); this.punchIn = 1; } o.body.sway.v += ev.side * 7; }
    if (ev.type === 'crash') { k.vel.y = 0; k.body.drop(a.copy(k.vel).multiplyScalar(ev.why === 'car' ? 0.62 : 0.9), Math.random); k.spinRate = (Math.random() < 0.5 ? -1 : 1) * (3 + ev.r.crashV * 0.12); k.side = Math.sign(ev.r.lean) || (Math.random() < 0.5 ? -1 : 1); if (ev.r === p) this.shake = 1; }
    if (ev.type === 'land') { k.body.dip.v += clamp(ev.hard, 0, 12) * 0.42; this.bits.dust(k.at, k.vel, this.#dirt(ev.r), 5, 0.8); if (ev.r === p) this.shake = Math.max(this.shake, clamp(ev.hard / 22, 0, 0.5)); }
    if (ev.type === 'grab') this.bits.burst(a.set(ev.o.x ?? k.at.x, (ev.o.y ?? k.at.y) + 0.1, ev.o.z ?? k.at.z), ev.o.kind === 'cash' ? 5 : 14); if (ev.type === 'hit' && ev.kind === 'ram') { this.shake = Math.max(this.shake, 0.6); this.bits.sparks(this.#of(ev.o).at, k.vel, 16); }
    if (ev.type === 'scrape') { this.bits.sparks(k.at, k.vel, 9); if (ev.r === p) this.shake = Math.max(this.shake, 0.35); }
  }
  #dirt(r) { return this.theme.wet ? [0.7, 0.75, 0.8] : Math.abs(r.d) > HALF ? col.set(this.theme.dirt).toArray() : [0.72, 0.68, 0.62]; }

  #rider(r, k, i, dt) {
    const K = this.race.track, x = K.at(r.s, P); K.place(r.s, r.d, P); const h = P.h + r.psi, away = Math.abs(r.s - this.race.player.s); void x;
    a.set(P.x, P.y + r.alt, P.z); k.vel.set(Math.sin(h) * r.v, r.air > 0 ? r.vy : r.v * P.g, -Math.cos(h) * r.v); k.at.copy(a);
    const drop = r.state !== 'ride' && r.state !== 'mount'; if (r.state === 'out') return i; let bx = P.x, by = P.y + r.alt, bz = P.z, yaw = -h, roll = 0, pitch = Math.atan(P.g);
    if (r.state === 'ride') {
      const wheelie = r.ramp ? Math.atan(r.ramp.h / r.ramp.len) : r.air > 0 ? clamp((r.vy - r.v * P.g) * 0.02, -0.25, 0.12) : r.ctl.gas && r.v > 0.5 && r.v < 15 && this.race.running ? 0.2 : r.rushing ? 0.07 : r.ctl.brake && r.v > 8 ? -0.055 : 0; pitch += k.pitch.update(wheelie, dt); k.steer = damp(k.steer, clamp(r.lean * 0.22 * (1 - smooth(10, 50, r.v) * 0.6) + r.ctl.steer * 0.12 * (1 - smooth(4, 30, r.v)), -0.4, 0.4), 12, dt); k.roll = -(r.lean + k.body.sway.x * 0.18); roll = k.roll; k.yaw = 0; k.spin -= r.v * dt / WHEEL; if (this.race.time < 0 || r.v < 2) roll += 0.07 * k.body.foot;
    } else {
      K.place(r.bikeS, r.bikeD, P); bx = P.x; bz = P.z; const up = r.state === 'mount' ? smooth(0, 0.6, r.t) : 0; k.spinRate = damp(k.spinRate ?? 0, 0, r.bikeV > 1 ? 0.6 : 7, dt); k.yaw += k.spinRate * dt; if (up) k.yaw = damp(k.yaw, Math.round(k.yaw / 6.2832) * 6.2832, 9, dt); k.roll = damp(k.roll, (k.side ?? 1) * -1.38 * (1 - up), up ? 14 : 8, dt); roll = k.roll; yaw = -P.h + k.yaw; pitch = Math.atan(P.g) * Math.cos(k.yaw); by = P.y + Math.abs(Math.sin(roll)) * 0.2 + (r.state === 'fall' ? Math.abs(Math.sin(r.t * 7)) * Math.max(0, 0.7 - r.t) * 0.8 : 0); k.spin -= Math.max(0, 14 - r.t * 5) * dt; if (r.state === 'fall' && r.bikeV > 3) { b.set(bx, by, bz); if (Math.random() < 0.8) this.bits.sparks(b, k.vel, 2); if (Math.random() < 0.5) this.bits.dust(b, k.vel, this.#dirt(r), 1, 1.1); }
    }
    compose(m, bx, by, bz, pitch, yaw, roll);
    if (away < 420) {
      const lod = r === this.race.player || this.close.includes(r) ? 0 : 1, G = this.garage; r.lod = lod; m2.makeRotationAxis(b.set(0, 0.93, 0.36).normalize(), -k.steer); c.set(0, 0.95, -0.46); a.copy(c).applyMatrix4(m2); m2.setPosition(c.x - a.x, c.y - a.y, c.z - a.z); m2.premultiply(m); const W = compose(new THREE.Matrix4(), 0, WHEEL, AXLE.front, k.spin, 0, 0).premultiply(m2), Q = compose(new THREE.Matrix4(), 0, WHEEL, AXLE.rear, k.spin, 0, 0).premultiply(m); G.draw(r.bike, r.look, lod, m, m2, W, Q);
    }
    /* the body on it, off it, or on the way back */
    const Y = k.body, to = { x: k.at.x, y: k.at.y + 0.15, z: k.at.z };
    if (r.state === 'ride' || r.state === 'mount') { if (k.mode !== 'ride') { if (k.mode === 'fall') Y.p.forEach((v) => v.set(0, 0, 0)); Y.keep(); k.mode = 'ride'; } Y.cheer = damp(Y.cheer, r.doneT !== null && r.place <= 3 ? 1 : 0, 4, dt); const near = r.mind.foe; Y.speech=this.speaker===r?this.pose:null; Y.ride(r, dt, { steer: k.steer, squash: 0, look: near && near !== r && Math.abs(near.s - r.s) < 7 && r.v > 5 ? clamp((near.d - r.d) * 0.3, -0.7, 0.7) : 0 }); Y.toWorld(m); Y.blend(dt, 0.62); }
    else if (r.state === 'fall') { if (k.mode !== 'fall') { if (Y.mode !== 'fall') Y.drop(k.vel, Math.random); k.mode = 'fall'; } const g = K.at(r.s, {}), fx = Math.sin(g.h), fz = -Math.cos(g.h), y0 = k.at.y; Y.fall(dt, (o) => y0 + clamp((o.x - k.at.x) * fx + (o.z - k.at.z) * fz, -5, 5) * g.g, to); if (r.v > 6 && Math.random() < 0.6) this.bits.dust(Y.q[0], k.vel, this.#dirt(r), 1); }
    else { if (k.mode !== 'run') { Y.keep(); k.mode = 'run'; Y.mode = 'run'; } K.place(r.s, r.d, P); compose(m2, P.x, P.y, P.z, 0, -(P.h + (r.face ?? 0)), 0); Y.run(dt, r.runV ?? 0, m2, smooth(0.1, 0.75, r.t)); Y.blend(dt, 0.7); }
    if (r.state === 'ride') Y.mode = 'ride';
    if (away < 420) { const A = r.attack; const beat = this.t * 12 + k.body.seed;
      const hurt=Math.min(1,Math.abs(r.flinch));
      const focus=smooth(10,55,r.v);
      r.look.arm = A && A.side < 0 ? J_HL : J_HR;
      if(this.speaker===r) Object.assign(r.look,this.pose);
      else {
        r.look.lift=.73+.15*focus-.09*Math.min(1,Math.abs(Y.dip.x)*8);
        r.look.jaw=.025+hurt*.63+(A?.done?.22:0);
        r.look.blink=Math.max(hurt*.8,1-smooth(.012,.088,Math.abs(((this.t+i*.93)%3.93)-2)));
        r.look.gaze=focus*.8*r.lean+(1-focus)*Math.tanh(Math.sin(beat*.19)*4)*.58;
        r.look.turn=Y.look??0;
        r.look.smile=Y.cheer*.89-hurt*.69;
        r.look.brow=-focus*.5-hurt*.4;
        r.look.squint=.42*focus+.38*hurt;
        r.look.rounded=0;
      }
      r.look.nod = r.state === 'ride' ? 0.32 : 0.05;
      this.crew.draw(Y.q, r.look, r.state === 'ride' ? r.weapon : null, A ? smooth(0.08, 0.24, A.t) : 0, { up: r.state === 'ride' || r.state === 'mount' ? a.set(m.elements[4], m.elements[5], m.elements[6]).normalize() : UP, flat: r.state === 'fall' ? 0 : 1, lod: r.lod ?? 0 }); }
    if (k.scarf) { a.copy(k.vel).multiplyScalar(-1); if (a.lengthSq() < 9) a.set(1.5, 0.3, 1); b.crossVectors(a, UP).normalize(); c.copy(Y.q[1]).lerp(Y.q[2], 0.42).addScaledVector(a, 0.1 / Math.max(1, a.length())); k.scarf.update(dt, c, a, b); }
    this.#lights(r, k, m, dt); return i + 1;
  }
  #lights(r, k, m, dt) {
    if (r.state !== 'ride') return; const n = this.theme.night, L = this.lamps; a.set(0, 0.93, 0.98).applyMatrix4(m); const br = r.ctl.brake ? 1 : 0.4; L.push({ x: a.x, y: a.y, z: a.z, size: (n ? 0.5 : 0.3) * (0.7 + br * 0.5), r: 1, g: 0.1, b: 0.05, a: (n ? 0.5 : 0.4) * br + 0.12 });
    if (n) { b.set(0, 0.9, -0.95).applyMatrix4(m); if ((this.cam.position.x - b.x) * k.vel.x + (this.cam.position.z - b.z) * k.vel.z > 0) L.push({ x: b.x, y: b.y, z: b.z, size: 1.3, r: 1, g: 0.93, b: 0.75, a: r.human ? 0.25 : 0.7 }); }
    if (r.cop) { const f = Math.sin(this.t * 22) > 0; for (const s of [-1, 1]) { a.set(s * 0.2, 1.25, -0.5).applyMatrix4(m); const on = (s > 0) === f; L.push({ x: a.x, y: a.y, z: a.z, size: on ? 3.2 : 0.5, r: s > 0 ? 1 : 0.1, g: 0.12, b: s > 0 ? 0.1 : 1, a: on ? 0.95 : 0.25 }); } }
    if (r.rushing) { a.set(0.2, 0.46, 0.98).applyMatrix4(m); /* the dragon breathes: a tongue of fire that curls behind both pipes, with embers */ const vv = 1 / Math.max(8, k.vel.length()); for (const s of [-1, 1]) { a.set(s * 0.2, 0.46, 0.98).applyMatrix4(m); for (let i = 0; i < 12; i++) { const t = i * 0.12 + Math.random() * 0.07, u = i / 12, w = Math.sin(this.t * 31 + i * 0.9 + s) * 0.07 * i * 0.5; L.push({ x: a.x - k.vel.x * vv * t + w * k.vel.z * vv, y: a.y + t * 0.1 + Math.cos(this.t * 27 + i) * 0.03 * i * 0.4, z: a.z - k.vel.z * vv * t - w * k.vel.x * vv, size: (0.2 + 0.2 * Math.sin(Math.min(1, u * 1.5 + 0.15) * 3.1)) * (0.8 + Math.random() * 0.4), r: i ? 1.1 : 0.35, g: i ? 0.42 - u * 0.32 : 0.5, b: i ? 0.07 * (1 - u) : 1.2, a: 0.6 * (1 - u * 0.8) }); } if (Math.random() < dt * 40) this.bits.add({ hot: true, x: a.x, y: a.y + 0.1, z: a.z, vx: k.vel.x * 0.55 + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: k.vel.z * 0.55 + (Math.random() - 0.5) * 3, g: -0.5, life: 0.2 + Math.random() * 0.25, size: 0.035 + Math.random() * 0.03, color: [1.4, 0.5, 0.1], a: 1 }); } }
    if (Math.abs(r.d) > HALF + 0.3 && r.v > 9 && r.air <= 0 && Math.random() < dt * 26) this.bits.dust(k.at, k.vel, this.#dirt(r), 1, 1.2); else if (this.theme.rain && r.v > 14 && Math.random() < dt * 20) { a.set(0, 0.1, 0.8).applyMatrix4(m); this.bits.dust(a, k.vel, [0.8, 0.86, 0.9], 1, 0.7); }
  }
  #traffic(dt) {
    const n = {}, K = this.race.track, night = this.theme.night; for (const k in this.cars) n[k] = [0, 0]; const s0 = this.race.player.s;
    for (const o of this.race.cars) { const lod = Math.abs(o.s - s0) < 45 ? 0 : 1, N = n[o.kind]; if (!N || N[lod] >= CAP) continue; K.place(o.s, o.d, P); const h = o.dir > 0 ? 0 : Math.PI, bob = o.kind === 'cow' ? 0 : Math.sin(this.t * 9 + o.id) * 0.008; compose(m, P.x, P.y + bob, P.z, Math.atan(P.g) * o.dir, -P.h + h + (o.kind === 'cow' ? Math.PI / 2 + o.id : 0), 0); const I = this.cars[o.kind][lod], i = N[lod]++; I.setMatrixAt(i, m); I.setColorAt(i, col.set(o.kind === 'cow' || o.kind === 'rick' ? 0xffffff : TINTS[o.tint])); if (o.kind === 'cow' || !(night || this.theme.sea && Math.abs(o.s - s0) < 500)) continue;
      const facing = o.dir < 0, w = o.w * 0.34; for (const s of [-1, 1]) { a.set(s * w, facing ? 0.66 : 0.72, facing ? -o.l / 2 - 0.05 : o.l / 2 + 0.05).applyMatrix4(m); if (facing) this.lamps.push({ x: a.x, y: a.y, z: a.z, size: night ? 2.3 : 1, r: 1, g: 0.95, b: 0.82, a: night ? 0.8 : 0.35 }); else this.lamps.push({ x: a.x, y: a.y, z: a.z, size: night ? 1.1 : 0.5, r: 1, g: 0.1, b: 0.06, a: night ? 0.75 : 0.3 }); } }
    for (const k in this.cars) for (const l of [0, 1]) { const I = this.cars[k][l]; I.count = n[k][l]; I.visible = I.count > 0; I.instanceMatrix.needsUpdate = true; if (I.instanceColor) I.instanceColor.needsUpdate = true; } void dt;
  }
  dialogue(who,rider,text) {
    this.performance=new Performance(who,text);
    this.cut=true;
    this.actor=null;
    // Story close-ups show the cast without their helmets.
    const original=CAST[who].look;
    const face=who==='tank'?'tank':who==='bash'?'cap':original.long?'long':'quiff';
    this.actor={s:this.race.player.s-5,look:{...original,face,long:false,scarf:null,rgb:null,
      helmet:original.cap??original.helmet,lift:.91,cut:4,bulk:original.bulk??(who==='bash' ? .019 : original.long ? -.013 : 0)}};
    this.speaker=this.actor;
  }
  #actor(dt){
    const r=this.actor, k=this.#of(r), L=r.look, t=this.t;
    this.race.track.place(r.s,3.7,P);
    compose(m,P.x,P.y,P.z,0,-P.h,0);
    Object.assign(L,this.pose);
    k.body.converse(dt,m,L);
    this.crew.draw(k.body.q,L,null);
  }
  #parked() {
    const {track,player}=this.race;
    const i=Math.max(0,Math.round((player.s-track.start-165)/320));
    const at=track.start+165+i*320, side=i%2?-1:1;
    if (at>track.finish-100 || at-player.s>135 || at-player.s < -50) return;
    for(let j=0;j<4;j++){
      track.place(at-10+j*2.25,side*8.8,P);
      compose(m,P.x,P.y+.012,P.z,Math.atan(P.g),-P.h+side*.84,.11);
      this.garage.draw(this.race.riders[j%this.race.riders.length].bike,player.look,1,m,m,
        new THREE.Matrix4().makeTranslation(0,WHEEL,AXLE.front).premultiply(m),
        new THREE.Matrix4().makeTranslation(0,WHEEL,AXLE.rear).premultiply(m));
    }
  }
  #camera(dt, real) {
    const race = this.race, p = race.player, k = this.#of(p), K = race.track, C = this.cam; let fov = 60, roll = 0, snap = this.first; this.first = false;
    if (this.mode === 'talk' && this.speaker) {
      const head = this.#of(this.speaker).body.q[2];
      const h = K.at(this.speaker.s,P).h + .37 + .14*Math.sin(this.t*.6);
      this.camP.set(head.x+1.24*Math.sin(h),head.y+.015,head.z-1.24*Math.cos(h));
      this.camL.copy(head); this.camL.y -= this.actor ? .135 : .098;
      fov=this.actor ? 40 : 36; this.fov=fov; this.jump=this.cut; this.cut=false;
    } else if (this.mode === 'talk') { this.orbit = (this.orbit ?? 0.6) + real * (this.showroom ? .44 : .11); const on = this.star ? this.#of(this.star).at : k.at, d = this.dist ?? 4.2; a.set(on.x + Math.sin(this.orbit) * d, on.y + 1.15 + Math.sin(this.orbit * 0.7) * 0.25, on.z + Math.cos(this.orbit) * d); b.copy(on).add(c.set(0, 0.95, 0)); fov = 44;
      if(this.showroom){
        const angle=this.orbit;
        const offset=innerWidth>820 ? .71 : 0;
        a.set(on.x+Math.sin(angle)*4.1,on.y+.98,on.z+Math.cos(angle)*4.1);
        b.set(on.x-Math.cos(angle)*offset,on.y+.88-(innerWidth>820?0:.65),on.z+Math.sin(angle)*offset);
        fov=39;
      } if (snap || this.cut) { this.camP.copy(a); this.camL.copy(b); this.cut = false; } this.camP.lerp(a, 1 - Math.exp(-6 * real)); this.camL.lerp(b, 1 - Math.exp(-6 * real)); }
    else if (this.mode === 'intro') { /* three shots before the lights: along the wheels, down the empty road at everyone, up and over into the saddle */
      const t = this.introT = (this.introT ?? 0) + real, on = (s, d, h, o) => { K.place(Math.max(0, s), d, P); return o.set(P.x, P.y + h, P.z); }; const cut = t < 1.9 ? 0 : t < 3.7 ? 1 : 2; if (cut !== this.shotN) { this.shotN = cut; snap = true; }
      if (cut === 0) { const u = t / 1.9; on(p.s + 2.05 - u * 0.75, p.d + Math.sign(p.d || 1) * -(1.8 - u * 0.9), 1.05 + u * 0.52, a); on(p.s + 0.04, p.d, 1.14 + u * 0.29, b); fov = 43; } else if (cut === 1) { const u = (t - 1.9) / 1.8; on(p.s + 21 - u * 4, 2.6 - u * 3.2, 0.5 + u * u * 2.1, a); on(p.s - 3, 0, 1.15, b); fov = 32; }
      else { const u = smooth(0, 1, (t - 3.7) / 1.5); on(p.s - lerp(13, 4.7, u), lerp(p.d * 0.2 - 3, p.d * 0.93, u), lerp(7.5, 1.92, u), a); on(p.s + lerp(4, 11, u), p.d * 0.8, 0.9, b); fov = lerp(48, 60, u); }
      this.camP.copy(a); this.camL.copy(b); if (snap) this.fov = fov; this.jump = snap;
    } else if (this.shot && p.state === 'ride' && (this.shot.t += real) < 1.05) { /* the one who goes down, from the roadside */
      const o = this.#of(this.shot.r).body.q[0], S = this.shot; if (S.t <= real) { S.side = Math.sign(this.shot.r.d - p.d) || 1; snap = true; } K.place(p.s + 6.2 - S.t * 2.2, clamp(p.d + S.side * 3, -HALF - 1, HALF + 1), P); a.set(P.x, P.y + 0.75 + S.t * 0.35, P.z); b.copy(o).lerp(c.copy(k.at).setY(k.at.y + 0.9), clamp(0.45 + S.t * 0.45, 0, 0.85)); this.camP.copy(a); this.camL.copy(b); fov = 52; if (snap) this.fov = fov; this.jump = snap; this.wasShot = true;
    }
    else if (p.state !== 'ride') { const y = k.body.q[0]; this.spinCam = (this.spinCam ?? 0) + real * 0.22; K.at(p.s, P); const h = P.h + 0.35 + this.spinCam; a.set(y.x - Math.sin(h) * 5.8, Math.max(P.y, y.y) + 2.3, y.z + Math.cos(h) * 5.8); this.camP.lerp(a, 1 - Math.exp(-4.2 * dt)); this.camL.lerp(b.set(y.x, y.y + 0.35, y.z), 1 - Math.exp(-11 * dt)); fov = 56; }
    else if (p.doneT !== null) { const t = race.time - p.doneT; a.set(0, 1.1 + t * 0.12, -4.6 - t * 0.5).applyAxisAngle(UP, -K.at(p.s, P).h + 0.55 + t * 0.12).add(k.at); this.camP.lerp(a, 1 - Math.exp(-5 * dt)); this.camL.lerp(b.copy(k.at).add(c.set(0, 0.95, 0)), 1 - Math.exp(-12 * dt)); fov = 48; }
    else {
      if (this.wasShot) { this.wasShot = false; this.shot = null; snap = this.jump = true; }
      this.spinCam = 0; const fast = clamp(p.v / 62, 0, 1.2), tall = innerWidth < innerHeight, near = this.lite, back = this.closeCam ? 2.95 + fast * 0.5 : near ? 3.75 + fast * 0.45 - (p.rushing ? 0.3 : 0) : 4.7 + fast * 0.7 - (p.rushing ? 0.5 : 0), look = near ? 9.5 : 11; K.place(Math.max(0, p.s - back), near && tall ? p.d + p.lean * 0.95 : p.d * 0.93, P); a.set(P.x, Math.max(P.y, k.at.y - 1) + (this.closeCam ? 1.83 : near ? 1.72 : 1.92) - fast * (near ? 0.25 : 0.35) + p.alt * 0.3, P.z); K.place(p.s + look, tall ? p.d + p.lean * 0.7 : p.d * 0.8, P); b.set(P.x, lerp(P.y, k.at.y, 0.45) + 0.85, P.z);
      if (snap) { this.camP.copy(a); this.camL.copy(b); } const f = 1 - Math.exp(-(9 + p.v * 0.35) * dt); this.camP.add(c.copy(k.vel).multiplyScalar(dt)); this.camP.lerp(a, f); this.camL.add(c.copy(k.vel).multiplyScalar(dt)); this.camL.lerp(b, f); fov = (this.closeCam ? 56 + fast * 15 : near ? (tall ? 67 : 53) + fast * 13 + (p.rushing ? 8 : 0) : 60 + fast * 19 + (p.rushing ? 11 : 0)) - this.punchIn * 4; roll = -p.lean * 0.2;
    }
    this.punchIn = Math.max(0, this.punchIn - real * 5); this.shake = Math.max(0, this.shake - real * 2.1); const n = this.shake * this.shake * 0.3 + (this.mode === 'chase' && p.state === 'ride' ? smooth(38, 75, p.v) * 0.012 + (Math.abs(p.d) > HALF ? 0.03 * smooth(8, 25, p.v) : 0) : 0), t = this.t * 31;
    C.position.copy(this.camP).add(a.set(Math.sin(t * 1.3) * n, Math.sin(t * 1.7 + 1) * n, Math.sin(t * 1.1 + 2) * n)); K.at(p.s, P); C.position.y = Math.max(C.position.y, P.y - 6 + 0.4); C.up.set(0, 1, 0); C.lookAt(this.camL); this.roll = damp(this.roll, roll, 7, dt); C.rotateZ(this.roll); const w = Math.max(4, innerWidth) / Math.max(4, innerHeight); this.fov = damp(this.fov, w < 1 && !(this.lite && this.mode === 'chase' && p.state === 'ride' && p.doneT === null && !this.wasShot) ? fov * 1.25 : fov, 5, real); C.fov = this.fov; C.aspect = w; C.updateProjectionMatrix();
  }
  /** `dt`: race seconds, `real`: seconds of the person playing (they differ in slow motion and in talk). */
  update(dt, real) {
    this.t += real;
    if(this.speaker && this.performance) this.pose=this.performance.step(real,this.speechIndex??0,this.talking);
    this.lamps.length = 0; this.close = this.race.riders.filter((r) => r !== this.race.player && r.state !== 'out' && Math.abs(r.s - this.race.player.s) < 16).sort((p, q) => Math.abs(p.s - this.race.player.s) - Math.abs(q.s - this.race.player.s)).slice(0, this.near); if (this.mode === 'talk' && this.star && !this.close.includes(this.star)) this.close.push(this.star); this.crew.begin(); this.garage.begin(); let i = 0; for (const r of this.race.riders) if (i < MOST && (!this.showroom || r===this.race.player)) i = this.#rider(r, this.#of(r), i, dt); if(this.actor && this.speaker===this.actor) this.#actor(dt); this.crew.end(); if(!this.showroom) this.#parked(); this.garage.end();
    this.#traffic(dt); this.extras.update(real, this.lamps); this.#camera(dt, real); const p = this.race.player, k = this.#of(p), s = p.s; for (const g of this.world.glows) if (g.s > s - 20 && g.s < s + 420) { if (g.x === undefined) { this.race.track.place(g.s, g.d, P); g.x = P.x; g.z = P.z; g.wy = P.y + g.y; } this.lamps.push({ x: g.x, y: g.wy, z: g.z, size: g.size * 0.62, r: 1, g: 0.62, b: 0.26, a: 0.6 }); }
    if (this.beam) { this.beam.visible = p.state === 'ride'; this.beam.position.copy(k.at).add(a.set(0, 0.09, 0)); this.race.track.at(s, P); this.beam.rotation.set(Math.atan(this.race.track.grade(s + 12)), -(P.h + p.psi + this.race.track.bend(s) * 12), 0, 'YXZ'); }
    this.world.update(real, this.cam, k.at, s, p, dt); this.rain?.update(real, this.cam.position, k.vel); this.r.getDrawingBufferSize(size); this.bits.update(real === dt ? dt : Math.max(dt, real * 0.2), size.y / (2 * Math.tan(this.cam.fov * Math.PI / 360)), this.lamps);
    const talk = this.mode === 'talk', cine = talk || this.mode === 'intro' && this.shotN < 2 || this.wasShot || p.doneT !== null, jump = this.jump || this.last !== this.mode || this.cam.position.distanceTo(this.old) > 9; this.jump = false; this.last = this.mode; this.old.copy(this.cam.position);
    if (this.post) this.post.render(this.scene, this.cam, { real, theme: this.theme, sunDir: this.world.sunDir, sky: this.world.cube.texture, rush: p.rushing && p.state === 'ride' && !talk, focus: Math.max(1.2, this.cam.position.distanceTo(this.camL)), open: this.showroom ? .8 : cine ? (talk ? 1.15 : 2.6) : 0, cut: jump }); else this.r.render(this.scene, this.cam);
  }
  dispose() { this.beam?.material.map.dispose(); this.world.dispose(); this.env.dispose(); this.scene.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); }); this.crew.dispose(); this.extras.dispose(); }
}
const J_HL = 7, J_HR = 8, size = new THREE.Vector2();
