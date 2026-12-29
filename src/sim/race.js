import { fanGates, FAN_SPEED } from './fun.js';
import { clamp, damp, rng } from '../core/math.js';
import { HALF, LANES, START } from './track.js';
import { think } from './ai.js';
import { CHAIN, ITEMS, STYLE, layItems, layRamps, times } from './fun.js';

/** The rules of a race. No drawing, no sound: what happens is left in `events` for whoever wants to show it. */
export const G = 9.81;
export const BLOWS = {
  punch: { hit: 0.15, all: 0.4, reach: 1.55, harm: 13, shove: 1.6 },
  kick: { hit: 0.2, all: 0.52, reach: 2.05, harm: 9, shove: 6.5 },
  club: { hit: 0.22, all: 0.56, reach: 1.9, harm: 27, shove: 3 },
  chain: { hit: 0.26, all: 0.62, reach: 2.4, harm: 21, shove: 2.4 },
};
export const CARS = {
  hatch: { l: 3.8, w: 1.7, h: 1.45 }, sedan: { l: 4.5, w: 1.8, h: 1.4 }, rick: { l: 2.7, w: 1.35, h: 1.75 }, truck: { l: 8.4, w: 2.45, h: 3.4 }, bus: { l: 10.4, w: 2.5, h: 3.1 }, cow: { l: 2.1, w: 0.8, h: 1.4 },
};
/** Thumbs are not fists: what the player is given in a fight. Harder hits, a longer arm (`ahead` and `aside`, metres), a swing that keeps you beside the one you swung at for `hold` seconds, and rivals who stay hurt for `sore` seconds. */
export const HELP = { harm: 1.75, ahead: 2.4, aside: 0.4, shove: 0.55, hold: 1.2, sore: 7 };
export const RUN = 6.4, SAFE = 2.2;
const GRID = 3.4;

export function makeRider(o) {
  return { name: '?', human: false, cop: false, look: {}, fight: 0.3, pace: 48, weapon: null, ...o,
    s: 0, d: 0, v: 0, psi: 0, lean: 0, alt: 0, vy: 0, air: 0, push: 0, state: 'ride', t: 0, max: o.hp ?? o.bike.tough, hp: o.hp ?? o.bike.tough, attack: null, grab: null, grabT: 0, cool: 0, stun: 0, flinch: 0, rush: 0, rushing: false, safe: 0,
    downs: 0, falls: 0, lastHitBy: null, lastHitT: -9, place: 0, doneT: null, bikeS: 0, bikeD: 0, bikeV: 0,
    ctl: { steer: 0, gas: 0, brake: 0, punch: false, kick: false, rush: false }, mind: { t: 0, line: 0, like: 0, foe: null, stuck: false } };
}

export class Race {
  /** `goal`: see goalNow(). `cops`: how far into the race (0..1) each one joins. */
  constructor({ track, player, rivals = [], traffic = 16, cows = false, cops = [], goal = { place: 3 }, seed = 1, cop = null, ramps = 0, items = false }) {
    Object.assign(this, { track, goal, traffic, cows, copSpec: cop }); this.rand = rng(seed * 101 + 7); this.time = -3; this.events = []; this.over = null; this.bust = 0; this.far = 0; this.air = 0;
    this.gates = fanGates(track);
    const lay = rng(seed * 57 + 3); this.ramps = ramps ? layRamps(track, lay, ramps) : []; this.items = items ? layItems(track, lay, this.ramps, goal.grab) : []; this.combo = { n: 0, pts: 0, t: 0 }; this.style = this.loot = this.parcels = 0; this.nextOut = goal.last ? goal.last + 8 : 0;
    this.player = player; this.riders = [...rivals, player]; this.cops = cops.map((at) => ({ at, done: false })); this.cars = [];
    this.riders.forEach((r, i) => { r.s = START - Math.floor(i / 2) * GRID - (i % 2) * 1.2; r.d = i % 2 ? 1.9 : -1.9; r.mind.like = r.mind.line = -5 + this.rand() * 9; });
    this.rank(); for (let i = 0; i < traffic; i++) this.spawn(START + 130 + this.rand() * 850);
  }
  say(type, more) { this.events.push({ type, ...more }); }
  /** The people riding for the same goal: `mates` when two friends play the story. */
  get team() { return this.mates ?? [this.player]; }
  /** Whichever of them is nearest to `r`. */
  near(r) { const T = this.team; let best = T[0]; for (const o of T) if (Math.abs(o.s - r.s) < Math.abs(best.s - r.s)) best = o; return best; }
  friends(a, b) { return !!this.mates && a.human && b.human; }
  get running() { return this.time >= 0; }
  get progress() { return clamp((Math.max(...this.team.map((r) => r.s)) - START) / this.track.length, 0, 1); }

  /* ---------------------------------------------------------------- traffic */
  spawn(s) {
    if (s > this.track.total - 40) return null; const lane = Math.floor(this.rand() * 4), L = LANES[lane], cow = this.cows && this.rand() < 0.07, r = this.rand();
    const kind = cow ? 'cow' : r < 0.3 ? 'hatch' : r < 0.55 ? 'sedan' : r < 0.75 ? 'rick' : r < 0.9 ? 'truck' : 'bus', C = CARS[kind];
    if (this.cars.some((c) => c.lane === lane && Math.abs(c.s - s) < 26 + C.l)) return null; if (lane === 0 && this.ramps.some((q) => s > q.s - 40 && s < q.s + q.len + 12)) return null;
    const car = { kind, ...C, s, d: L.d, lane, v: cow ? 0 : L.v, cruise: cow ? 0 : L.v, dir: L.dir, tint: Math.floor(this.rand() * 9), id: this.nid = (this.nid ?? 0) + 1, side: 0 }; this.cars.push(car); return car;
  }
  #traffic(dt) {
    const front = Math.max(...this.team.map((r) => r.s)), back = Math.min(...this.team.map((r) => r.s));
    for (const c of this.cars) {
      let free = c.cruise; if (c.cruise) {
        for (const o of this.cars) if (o !== c && o.lane === c.lane) { const g = (o.s - c.s) * c.dir - (o.l + c.l) / 2; if (g > 0 && g < 16) free = Math.min(free, Math.max(0, (g - 3) * 1.4)); }
        for (const r of this.riders) if (r.state !== 'ride' && r.state !== 'out' || r.v < 6) { const g = (r.s - c.s) * c.dir - c.l / 2; if (g > 0 && g < 24 && Math.abs(r.d - c.d) < c.w / 2 + 0.8) free = Math.min(free, Math.max(0, (g - 3) * 1.3)); }
      }
      /* a ramp stands in the slow lane: go round it */
      if (c.lane === 0 && c.cruise) for (const q of this.ramps) { const g = q.s - c.s - c.l / 2; if (g > 0 && g < 90) { if (!this.cars.some((o) => o !== c && o.lane === 1 && Math.abs(o.s - c.s) < 9 + (o.l + c.l) / 2)) c.lane = 1; else free = Math.min(free, Math.max(0, (g - 12) * 0.7)); } }
      if (c.d !== LANES[c.lane].d) { const w = LANES[c.lane].d - c.d; c.d += clamp(w, -2.6 * dt, 2.6 * dt); }
      c.v += clamp(free - c.v, -14 * dt, 5 * dt); c.s += c.v * c.dir * dt;
    }
    this.cars = this.cars.filter((c) => c.s > back - 130 && c.s < front + 1050 && c.s < this.track.total);
    for (let k = 0; k < 3 && this.cars.length < this.traffic; k++) this.spawn(front + 480 + this.rand() * 520);
  }

  /* ------------------------------------------------------------------ riding */
  #ride(r, dt) {
    const T = this.track, c = r.ctl, off = Math.abs(r.d) > HALF + 0.2, live = this.running && r.doneT === null, stun = r.stun > 0; r.stun = Math.max(0, r.stun - dt);
    r.rushing = live && c.rush && r.rush > 0 && c.gas > 0; if (r.rushing) r.rush = Math.max(0, r.rush - 26 * dt);
    const top = r.bike.top * (r.rushing ? 1.2 : 1) * (off ? 0.42 : 1), pull = r.bike.pull * (r.rushing ? 1.9 : 1), k = r.v / top; let a = 0;
    if (r.air <= 0) {
      a = live && !stun ? c.gas * pull * Math.max(0, 1 - k * k * k) : 0; if (k > 1) a -= (off ? 20 : 5) * Math.min(1, (k - 1) * 4);
      a -= (live ? c.brake : 0) * 19 + (c.gas && live ? 0 : 1.6 + r.v * 0.035) + T.grade(r.s) * G * 0.45; if (!live && this.running) a -= r.v > 22 ? 6 : 0;
    }
    /* a swing holds you beside them, until you brake, boost or steer away */
    const o = r.grab; if (o && ((r.grabT -= dt) <= 0 || !live || o.state !== 'ride' || c.brake || r.rushing || Math.abs(o.s - r.s) > 5 || Math.abs(o.d - r.d) > 3.2)) r.grab = null;
    else if (o) { const side = Math.sign(o.d - r.d) || 1; if (r.air <= 0) a = clamp((o.v - r.v) * 3 + (o.s - r.s) * 4, -14, 12); if (c.steer * side > -0.3) r.d += clamp(o.d - side * 1.2 - r.d, -1, 1) * 2.2 * dt; }
    r.v = Math.max(0, r.v + a * dt); if (!this.running) r.v = 0;
    /* steering: a yaw rate limited by grip; the road bending under you wants part of it back */
    const v = r.v, bend = T.bend(r.s), steer = this.running && !stun ? (r.doneT === null ? c.steer : clamp((-3 - r.d) * 0.05 - r.psi * 4, -0.5, 0.5)) : 0, hold = r.air > 0 ? 0.15 : 1;
    const yaw = steer * Math.min(1.5, 17 * r.bike.grip / Math.max(9, v)) * hold;
    r.psi += (yaw - bend * v * 0.3 / r.bike.grip * hold - r.psi * (steer ? 0.9 : 3.4) * hold) * dt; r.psi = clamp(r.psi, -0.42, 0.42);
    r.push = damp(r.push, 0, 3.2, dt); r.d += (v * Math.sin(r.psi) + r.push) * dt; r.s += v * Math.cos(r.psi) / (1 - clamp(bend * r.d, -0.3, 0.3)) * dt;
    if (Math.abs(r.d) > HALF + 5) { r.d = Math.sign(r.d) * (HALF + 5); r.psi *= -0.3; if (v > 30) this.fall(r, 'barrier'); }
    r.lean = damp(r.lean, clamp(Math.atan((yaw * v * 1.15 + bend * v * v) / G), -0.88, 0.88), 9, dt);
    /* a crest taken fast leaves the ground */
    const ground = v * T.grade(r.s), q = this.ramps.find((x) => r.s >= x.s && r.s < x.s + x.len && Math.abs(r.d - x.d) < x.w + 0.25 && r.alt < x.h + 0.4);
    if (q && r.ramp !== q && r.s > q.s + 2.6 && r.alt < q.h * (r.s - q.s) / q.len - 0.3) { const side = Math.sign(r.d - q.d) || 1; r.d = q.d + side * (q.w + 0.26); r.push += side * 1.5; }      // into the side of it
    else if (q) { r.ramp = q; r.alt = q.h * (r.s - q.s) / q.len; r.vy = ground + v * q.h / q.len; r.air = 0; return; }
    if (r.ramp) { r.ramp = null; r.air = dt; r.fly = v > 14; if (r.fly) this.say('launch', { r }); }
    if (r.air > 0 || r.vy - G * dt > ground + 0.05 && v > 25) {
      r.vy -= G * dt; r.alt += (r.vy - ground) * dt; r.air += dt; if (r.alt <= 0) { const hard = ground - r.vy; r.alt = 0; if (r.air > 0.25) { this.say('land', { r, hard, air: r.air }); if (r.human && r.air > 0.45) { this.#earn(r, r.air * 14); this.#trick('air', r.air); this.say('air', { r, air: r.air }); } } if (r.fly) { r.fly = false; r.safe = Math.max(r.safe, 0.5); } r.air = 0; r.vy = ground; if (Math.abs(r.psi) > 0.3 && hard > 7) this.fall(r, 'landing'); }
    } else { r.vy = ground; r.alt = 0; }
  }
  #earn(r, n) { r.rush = Math.min(100, r.rush + n); }

  /* ------------------------------------------------------------------- style */
  /** One more trick in the chain. The chain pays when it ends, and not at all if you end it on the floor. */
  #trick(kind, k = 1) { if (this.over || !this.running) return; const c = this.combo; c.n++; c.pts += STYLE[kind] * k; c.t = CHAIN; this.say('trick', { kind, n: c.n }); }
  get chain() { return Math.round(this.combo.pts * times(this.combo.n)); }
  #bank(lost) { const c = this.combo, pay = this.chain, n = c.n; if (!n) return; Object.assign(c, { n: 0, pts: 0, t: 0 }); if (!lost) this.style += pay; if (n > 1) this.say(lost ? 'dropped' : 'bank', { n, pay }); }
  #pick(p) {
    if (p.state !== 'ride' || p.doneT !== null) return; for (const o of this.items) {
      if (o.got || Math.abs(o.s - p.s) > 2 || Math.abs(o.d - p.d) > (o.kind === 'parcel' ? 1.9 : 1.45) || Math.abs(o.h - 0.75 - p.alt) > 1.9) continue; const I = ITEMS[o.kind]; o.got = true;
      if (I.pay) { this.loot += I.pay; if (this.combo.n) this.combo.t = Math.max(this.combo.t, 2.5); } if (I.rush) this.#earn(p, I.rush); if (I.hp) p.hp = Math.min(p.max, p.hp + I.hp); if (o.kind === 'parcel') this.parcels++; this.say('grab', { o, r: p });
    }
  }
  /** Every so often whoever is last has to stop. Lying on the road counts as last soon enough. */
  #last() {
    const g = this.goal; if (!g.last || this.over || this.time < this.nextOut) return; this.nextOut += g.last; const T = this.team, L = this.order.filter((r) => !r.gone), r = L.findLast((x) => !T.includes(x)); if (!r || L.slice(-T.length).every((x) => T.includes(x))) return this.#end(false, 'out');
    r.gone = true; r.state = 'out'; this.rank(); this.say('out', { r, left: L.length - 1 }); if (L.length === T.length + 1) this.#end(true, 'last');
  }

  /* ---------------------------------------------------------------- fighting */
  strike(r, kind) {
    if (r.attack || r.state !== 'ride' || r.stun > 0 || r.doneT !== null || !this.running) return false;
    let best = null, bd = 1e9; for (const o of this.riders) if (o !== r && o.state === 'ride' && !this.friends(r, o)) { const q = Math.abs(o.s - r.s) * 1.2 + Math.abs(o.d - r.d); if (Math.abs(o.s - r.s) < 4 && q < bd) { bd = q; best = o; } }
    const blow = kind === 'punch' && r.weapon ? r.weapon : kind; r.attack = { kind: blow, side: best ? Math.sign(best.d - r.d) || 1 : r.ctl.steer < 0 ? -1 : 1, t: 0, done: false }; if (r.human && best) { r.grab = best; r.grabT = HELP.hold; } this.say('swing', { r, kind: blow }); return true;
  }
  #fight(r, dt) {
    const A = r.attack; if (!A) return; const B = BLOWS[A.kind]; A.t += dt;
    if (!A.done && A.t >= B.hit) {
      A.done = true; let hit = null, bd = 1e9;
      for (const o of this.riders) { if (o === r || o.state !== 'ride' || o.safe > 0 || o.cop && r.cop || this.friends(r, o)) continue; const ds = Math.abs(o.s - r.s), dd = (o.d - r.d) * A.side; if (ds < (r.human ? HELP.ahead : 1.75) && dd > 0.1 && dd < B.reach + (r.human ? HELP.aside : 0) && Math.abs(o.alt - r.alt) < 1.2 && dd < bd) { bd = dd; hit = o; } }
      if (hit) this.#land(r, hit, A, B);
    }
    if (A.t >= B.all) r.attack = null;
  }
  #land(r, o, A, B) {
    /* catch somebody's arm as it goes up and what was in it is yours */
    if (A.kind === 'punch' && o.weapon && o.attack && !o.attack.done) { r.weapon = o.weapon; o.weapon = null; o.attack = null; o.stun = 0.4; this.say('steal', { r, o, weapon: r.weapon }); this.#earn(r, 15); if (r.human) this.#trick('steal'); }
    o.hp -= B.harm * (r.human ? HELP.harm : r.cop ? 0.9 : 0.62) * (r.rushing ? 1.4 : 1); o.push += A.side * B.shove * (r.human && A.kind !== 'kick' ? HELP.shove : 1); o.flinch = A.side; o.lastHitBy = r; o.lastHitT = this.time; if (o.attack && !o.attack.done) o.attack = null; o.stun = Math.max(o.stun, 0.12); this.#earn(r, 9); if (r.human) this.#trick('hit');
    this.say('hit', { r, o, kind: A.kind, side: A.side }); if (o.hp <= 0) this.fall(o, 'beaten');
  }

  /** Off the bike. Whoever hit you in the last three seconds gets the credit. */
  fall(r, why) {
    if (r.state !== 'ride' || r.safe > 0 || r.doneT !== null) return false; const by = this.time - r.lastHitT < 3 ? r.lastHitBy : null;
    Object.assign(r, { state: 'fall', t: 0, attack: null, rushing: false, stun: 0, bikeS: r.s, bikeD: r.d, crashV: r.v }); r.v = Math.min(r.v, 31) * (why === 'car' ? 0.75 : 1); r.bikeV = r.v; r.slide = v3(r.psi * r.v + r.push); r.falls++; r.alt = r.air = 0; r.ramp = null; r.fly = false; if (r.human) this.#bank(true); if (r.rage) { r.pace += r.rage; r.weapon = r.weapon ?? 'chain'; }
    if (why !== 'beaten') r.hp = Math.max(1, r.hp - 22);
    this.say('crash', { r, why, by }); if (by) { by.downs++; this.#earn(by, 30); if (by.human) this.#trick('down'); this.say('down', { r: by, o: r, why }); } return true;
  }
  #down(r, dt) {
    r.t += dt;
    if (r.state === 'fall') {
      r.v = Math.max(0, r.v - 19 * dt); r.s += r.v * dt; r.d = clamp(r.d + r.slide * dt, -HALF - 5, HALF + 5); r.slide = damp(r.slide, 0, 2, dt); r.bikeV = Math.max(0, r.bikeV - 25 * dt); r.bikeS += r.bikeV * dt; r.bikeD = clamp(r.bikeD + r.slide * 0.4 * dt, -HALF - 3, HALF + 3);
      if (r.v <= 0 && r.t > 1.9) { if (r.cop) { r.state = 'out'; return; } r.state = 'run'; r.t = 0; }
    } else if (r.state === 'run') {
      const ds = r.bikeS - r.s, dd = r.bikeD - r.d, L = Math.hypot(ds, dd), v = (r.t < 0.45 ? 0 : RUN) * (r.human && r.ctl.gas ? 1.3 : 1); r.runV = v; r.face = Math.atan2(dd, ds);
      if (L < 0.75) { r.state = 'mount'; r.t = 0; } else { const m = Math.min(L, v * dt); r.s += ds / L * m; r.d += dd / L * m; }
    } else if (r.state === 'mount' && r.t > 0.75) { Object.assign(r, { state: 'ride', t: 0, s: r.bikeS, d: r.bikeD, v: 7, psi: 0, lean: 0, push: 0, vy: 0, safe: SAFE }); if (r.hp < r.max * 0.6) r.hp = r.max * 0.6; this.say('mount', { r }); }
  }

  /* -------------------------------------------------------------- collisions */
  #touch(r) {
    if (r.state !== 'ride' || r.doneT !== null || r.fly) return;
    for (const c of this.cars) {
      const ds = c.s - r.s, dd = c.d - r.d, L = c.l / 2 + 0.85, W = c.w / 2 + 0.3, rel = r.v - c.v * c.dir;
      if (r.human && c.side && Math.sign(ds) !== c.side && Math.abs(ds) < 8 && r.safe <= 0) { const gap = Math.abs(dd) - W; if (gap < 1.15 && Math.abs(rel) > 13) { this.#earn(r, 11); this.#trick('near'); this.say('near', { r, c, side: Math.sign(dd), gap }); } } if (r.human) c.side = Math.sign(ds);
      if (r.safe > 0 || Math.abs(ds) > L || Math.abs(dd) > W || r.alt > c.h) continue;
      if (Math.abs(rel) < 7 || Math.abs(dd) > W - 0.28) { r.push -= Math.sign(dd) * 4; r.d = c.d - Math.sign(dd || 1) * (W + 0.02); r.hp -= 3; if (Math.abs(rel) > 7) r.v *= 0.94; this.say('scrape', { r, c }); if (r.hp <= 0) this.fall(r, 'car'); }
      else { this.say('smash', { r, c, rel }); this.fall(r, 'car'); return; }
    }
  }
  #bump() {
    const R = this.riders; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (a.state !== 'ride' || b.state !== 'ride') continue; const ds = b.s - a.s, dd = b.d - a.d; if (Math.abs(a.alt - b.alt) > 1) continue;
    /* on dragon fire you go through people, not round them */
    const h = this.friends(a, b) ? null : this.duel ? (a.rushing === b.rushing ? null : a.rushing ? a : b) : a.human ? a : b.human ? b : null, o = h === a ? b : a; if (h?.rushing && o.safe <= 0 && this.time > (o.rammed ?? -9) && Math.abs(ds) < 2.1 && Math.abs(dd) < 1.05) { const side = Math.sign(o.d - h.d) || 1; o.rammed = this.time + 0.7; o.hp -= 45; o.push += side * 7; o.flinch = side; o.stun = 0.4; o.lastHitBy = h; o.lastHitT = this.time; this.#trick('ram'); this.say('hit', { r: h, o, kind: 'ram', side }); if (o.hp <= 0) this.fall(o, 'beaten'); continue; }
    if (Math.abs(ds) < 1.8 && Math.abs(dd) < 0.72) { const n = Math.sign(dd) || 1, over = 0.72 - Math.abs(dd); a.d -= n * over / 2; b.d += n * over / 2; a.push -= n * 0.8; b.push += n * 0.8; } }
  }

  /* ------------------------------------------------------------------ police */
  #police(dt) {
    const T = this.team; if (this.copSpec) for (const c of this.cops) if (!c.done && this.progress >= c.at) { c.done = true; const r = makeRider({ ...this.copSpec(), cop: true, fight: 0.8 }); const p = T.reduce((a, b) => (b.s < a.s ? b : a)); r.s = Math.max(5, p.s - 95); r.d = -3; r.v = p.v; this.riders.push(r); this.say('siren', { r }); }
    let near = false; for (const r of this.riders) if (r.cop && r.state === 'ride') { r.life = (r.life ?? 0) + dt; const p = this.near(r), g = Math.abs(r.s - p.s); if (g > 330 || r.life > 55 && p.state === 'ride') { r.state = 'out'; this.say('lost', { r }); } if (g < 9 && p.doneT === null && (p.state === 'fall' || p.state === 'run' || p.state === 'mount' || p.state === 'ride' && p.v < 9)) near = true; }
    this.bust = near ? this.bust + dt : Math.max(0, this.bust - dt * 2); if (this.bust > 1.7 && !this.over) this.#end(false, 'busted');
  }

  /* -------------------------------------------------------------------- goal */
  rank() { const L = this.riders.filter((r) => !r.cop).sort((a, b) => (a.gone ? 1 : 0) - (b.gone ? 1 : 0) || (a.doneT ?? 1e9) - (b.doneT ?? 1e9) || b.s - a.s); L.forEach((r, i) => { r.place = i + 1; }); this.order = L; return L; }
  find(name) { return this.riders.find((r) => r.name === name); }
  #end(won, why) { if (this.over) return; this.#bank(); this.closing = true; this.over = { won, why, loot: this.loot, style: this.style, place: Math.min(...this.team.map((r) => r.place)), time: this.time, downs: this.team.reduce((n, r) => n + r.downs, 0), falls: this.team.reduce((n, r) => n + r.falls, 0), goals: this.goalNow().map((x) => ({ ...x, ok: x.ok && (won || why === 'finish' || !!x.kept) })) }; this.say('over', this.over); }
  /** Where every part of the goal stands: [{ text, ok }]. place, downs, beat, time, chase, target. */
  /** Each: what was asked, whether it is so now, `miss`: how to say that it was not, `kept`: it stays done if the race is cut short. */
  goalNow() {
    /* a team is as far up as its best rider, and its knockouts add up */
    const g = this.goal, T = this.team, p = T.length > 1 ? { place: Math.min(...T.map((r) => r.place)), downs: T.reduce((n, r) => n + r.downs, 0) } : T[0], out = [], left = g.time ? Math.max(0, g.time - Math.max(0, this.time)) : 0;
    if (g.place) out.push({ text: g.place === 1 ? 'Finish first' : `Finish in the top ${g.place}`, ok: p.place <= g.place, miss: g.place === 1 ? 'only first counts' : `top ${g.place} needed` });
    if (g.beat) { const o = this.find(g.beat); out.push({ text: `Beat ${g.beat}`, ok: p.place < o.place, miss: `${g.beat} was faster` }); }
    if (g.downs) out.push({ text: `Knock riders off: ${Math.min(p.downs, g.downs)}/${g.downs}`, ok: p.downs >= g.downs, kept: true, miss: `${g.downs - p.downs}${p.downs ? ' more' : ''} knockout${g.downs - p.downs === 1 ? '' : 's'} needed` });
    if (g.target) { const o = this.find(g.target); out.push({ text: `Knock ${g.target} off: ${Math.min(o.falls, g.times)}/${g.times}`, ok: o.falls >= g.times, kept: true, miss: `${g.target} had to go down ${o.falls ? `${g.times - o.falls} more` : g.times} time${o.falls && g.times - o.falls === 1 ? '' : 's'}` }); }
    if (g.chase) { const o = this.find(g.chase), gap = Math.round(Math.abs(o.s - this.near(o).s)); out.push({ text: `Stay with ${g.chase}: ${gap} m`, ok: gap < g.gap }); }
    if (g.grab) out.push({ text: `Pick up the parcels: ${Math.min(this.parcels, g.grab)}/${g.grab}`, ok: this.parcels >= g.grab, kept: true, miss: `${g.grab - this.parcels} more parcel${g.grab - this.parcels === 1 ? '' : 's'} needed` });
    if (g.style) { const n = this.style + this.chain; out.push({ text: `Style: ${Math.min(n, g.style)}/${g.style}`, ok: n >= g.style, kept: true, miss: `${g.style - n} more style needed` }); }
    if (g.last) { const n = this.riders.filter((r) => !r.cop && !r.gone).length; out.push({ text: this.closing ? 'Be the last one riding' : `Last one out in ${Math.max(0, Math.ceil(this.nextOut - Math.max(0, this.time)))} s · ${n} left`, ok: this.closing ? n <= T.length || p.place === 1 : p.place < n, miss: 'you had to be in front' }); }
    if (g.time) out.push({ text: `Deliver in time: ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, ok: left > 0 });
    return out;
  }
  #judge(dt) {
    const g = this.goal, T = this.team, done = T.some((r) => r.doneT !== null); if (this.over) return;
    if (this.duel && this.order[0].doneT !== null) return this.#end(this.order[0] === this.player, "finish");
    if (g.time && this.time > g.time && !done) return this.#end(false, 'late');
    if (g.chase && this.running) { const o = this.find(g.chase); this.far = Math.abs(o.s - this.near(o).s) > g.gap && this.time > 12 ? this.far + dt : 0; if (this.far > 7) return this.#end(false, 'lost'); }
    if (g.target) { const o = this.find(g.target); if (o.falls >= g.times) return this.#end(true, 'target'); if (o.doneT !== null) return this.#end(false, 'away'); }
    /* a friend still on the road may yet do what is missing */
    if (done) { const won = this.goalNow().every((x) => x.ok); if (won || T.every((r) => r.doneT !== null)) this.#end(won, 'finish'); }
  }

  /* ------------------------------------------------------- two machines, one race */
  /** A few numbers that tell whether both still agree. */
  check() { return [this.rand.where(), this.cars.length, ...this.riders.flatMap((r) => [r.s, r.d, r.hp])]; }
  agrees(list) { const own = this.check(); return own.length === list.length && own.every((v, i) => Math.abs(v - list[i]) < 0.05); }
  /** Everything that changes during a race, as plain data. Riders and ramps are named by their number. */
  snapshot() {
    const id = (o) => this.riders.indexOf(o), plain = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v !== 'object'));
    return { rand: this.rand.where(), ...Object.fromEntries(SHARED.map((k) => [k, this[k]])), combo: { ...this.combo }, cops: this.cops.map((c) => c.done), got: this.items.map((o) => !!o.got), cars: this.cars.map((c) => ({ ...c })),
      riders: this.riders.map(({ name, who, ...r }) => ({ ...plain(r), ctl: { ...r.ctl }, mind: { ...r.mind, foe: id(r.mind.foe) }, attack: r.attack && { ...r.attack }, grab: id(r.grab), lastHitBy: id(r.lastHitBy), ramp: this.ramps.indexOf(r.ramp) })) };
  }
  restore(z) {
    this.rand.where(z.rand); for (const k of SHARED) this[k] = z[k]; Object.assign(this.combo, z.combo); this.cops.forEach((c, i) => { c.done = z.cops[i]; }); this.items.forEach((o, i) => { o.got = z.got[i]; }); this.cars = z.cars.map((c) => ({ ...c }));
    while (this.riders.length < z.riders.length) this.riders.push(makeRider({ ...this.copSpec(), cop: true, fight: 0.8 })); this.riders.length = z.riders.length; const R = this.riders;
    R.forEach((r, i) => { const { ctl, mind, attack, grab, lastHitBy, ramp, ...rest } = z.riders[i]; Object.assign(r, rest, { attack: attack && { ...attack }, grab: R[grab] ?? null, lastHitBy: R[lastHitBy] ?? null, ramp: this.ramps[ramp] ?? null }); Object.assign(r.ctl, ctl); Object.assign(r.mind, mind, { foe: R[mind.foe] ?? null }); });
    this.rank();
  }

  /** One frame. `input`: { steer, gas, brake, punch, kick, rush }, punch and kick as edges; null lets the machine ride for you. */
  step(dt, input) {
    for (let left = Math.min(dt, 0.1); left > 1e-6;) { const h = Math.min(left, 1 / 60); this.#tick(h, input); left -= h; if (input) input = { ...input, punch: false, kick: false }; }
  }
  #tick(dt, input) {
    const was = this.time; this.time += dt; if (was < 0) { if (Math.ceil(-was) !== Math.ceil(-this.time) || was === -3) this.say('count', { n: this.time >= 0 ? 0 : Math.ceil(-this.time) }); }
    this.#traffic(dt);
    for (const r of this.riders) {
      if (r.state === 'out') continue; r.safe = Math.max(0, r.safe - dt); r.cool = Math.max(0, r.cool - dt); r.flinch = Math.abs(r.flinch) < 0.02 ? 0 : damp(r.flinch, 0, 7, dt);
      if (r === this.blue) {
        Object.assign(r.ctl,this.blueInput);
        this.blueInput.punch=this.blueInput.kick=false;
      } else if (r.human && input) Object.assign(r.ctl, input); else think(r, this, dt);
      if (r.state === 'ride') { if (r.ctl.kick) this.strike(r, 'kick'); else if (r.ctl.punch) this.strike(r, 'punch'); this.#ride(r, dt); this.#fight(r, dt); if (this.running && (r.human || this.time - r.lastHitT > HELP.sore)) r.hp = Math.min(r.max, r.hp + (r.human ? 1.6 : 1) * dt); this.#touch(r); } else this.#down(r, dt);
      if (r.doneT === null && r.s >= this.track.finish && r.state === 'ride') { r.doneT = this.time; this.say('finish', { r }); }
      if (r.s > this.track.total - 60) r.s = this.track.total - 60;
    }
    for (const rider of this.team) if (!this.over && rider.s >= this.gates[rider.gate ?? 0]) {
      rider.gate = (rider.gate ?? 0) + 1;
      if (rider.state==='ride' && Math.abs(rider.d)<=HALF && rider.v*3.6>=FAN_SPEED) {
        this.#earn(rider,18);
        this.say('fans',{r:rider});
      }
    }
    this.#bump(); this.#police(dt); this.rank(); for (const r of this.team) this.#pick(r); if (this.combo.n && (this.combo.t -= dt) <= 0) this.#bank(); this.#last(); this.#judge(dt);
  }
}
const SHARED = ['time', 'bust', 'far', 'style', 'loot', 'parcels', 'nextOut', 'nid'];
const v3 = (x) => clamp(x, -7, 7);
