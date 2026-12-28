import { clamp } from '../core/math.js';
import { HALF } from './track.js';

const LINES = [-6, -4.8, -3.5, -2.2, -0.9, 0.4, 1.7, 3, 4.3, 5.6];

/** Who `r` would like to hit: the closest one in reach of a fight. */
function prey(r, race) {
  let best = null, bd = 15; const seen = r.cop ? [race.player] : race.riders;
  for (const o of seen) { if (o === r || o.state !== 'ride' || o.cop && r.cop) continue; const g = Math.abs(o.s - r.s) - (o.human ? 5 : 0) - (r.human && o.name === race.goal.target ? 12 : 0) - (o.lastHitBy === r ? 2 : 0); if (g < bd) { bd = g; best = o; } }
  return best;
}

/**
 * One rider's hands on the bars: fills r.ctl. Picks a line across the road that
 * is clear of cars, leans towards somebody to fight, and keeps the pace asked.
 */
export function think(r, race, dt) {
  const c = r.ctl, m = r.mind; c.punch = c.kick = c.rush = false;
  if ((m.t -= dt) <= 0) {
    m.t = 0.12 + race.rand() * 0.08; const foe = m.foe = race.rand() < r.fight || r.cop ? prey(r, race) : null; let best = 1e9;
    let want = null; if (r.human) { const o = race.goal.grab ? race.items.find((x) => x.kind === 'parcel' && !x.got && x.s > r.s && x.s < r.s + 130) : race.goal.style ? race.ramps.find((x) => x.s > r.s && x.s < r.s + 130) : null; if (o) want = o.d; }      // the machine that tests the game wants these too
    for (const line of LINES) {
      let cost = Math.abs(line - r.d) * 0.22 + (line > 0 ? 0.7 : 0) + Math.abs(line - m.like) * 0.08 + Math.abs(line) * 0.02; m.block = m.block ?? null;
      for (const car of race.cars) {
        const ds = car.s - r.s, close = r.v - car.v * car.dir, look = 16 + Math.max(0, close) * 2.3; if (ds < -5 || ds > look) continue;
        const gap = Math.abs(line - car.d) - car.w / 2 - 0.75; if (gap < 0) cost += 16 * (1.25 - ds / look); else if (gap < 0.6) cost += 1.2;
        const lo = Math.min(r.d, line), hi = Math.max(r.d, line); if (ds < 14 && car.d > lo && car.d < hi) cost += 12;      // never across the front of one
      }
      for (const o of race.riders) if (o !== r && o !== foe && o.state === 'ride' && Math.abs(o.s - r.s) < 5 && Math.abs(o.d - line) < 1.2) cost += 1.5;
      if (foe) { const side = r.d < foe.d ? -1 : 1, want = foe.d + side * 1.35; cost += Math.min(6, Math.abs(line - want)) * 0.55 * (Math.abs(foe.s - r.s) < 9 ? 1.6 : 0.7); }
      if (want !== null) cost += Math.min(6, Math.abs(line - want)) * 0.8;
      if (cost < best) { best = cost; m.line = line; }
    }
    if (foe && best < 6 && Math.abs(foe.s - r.s) < 6) { const want = foe.d + (r.d < foe.d ? -1 : 1) * 1.3; if (Math.abs(want) < HALF - 0.4 && Math.abs(want - m.line) < 1.4) m.line = want; }
    m.stuck = best > 11;
  }
  const v = Math.max(9, r.v), aim = clamp((m.line - r.d) * 1.9, -10, 10) / v; c.steer = clamp((aim - r.psi) * 9 + race.track.bend(r.s) * v * 0.75, -1, 1);
  let pace = r.human ? r.bike.top * 1.3 : r.pace * (1 + (race.player.s > r.s ? Math.min(0.15, (race.player.s - r.s) / 700) : Math.max(r.waits ? -0.34 : -0.13, (race.player.s - r.s) / (r.tether ?? 900))));
  if (r.human) { const w = race.goal.chase ? race.find(race.goal.chase) : null; if (w && r.s > w.s - 8) pace = w.v - 1; else if (m.foe && (race.goal.downs > r.downs || race.goal.target) && Math.abs(m.foe.s - r.s) < 14) pace = m.foe.v + (m.foe.s - r.s) * 1.4; else if (race.goal.target || race.goal.downs > r.downs) { const t = race.goal.target ? race.find(race.goal.target) : race.riders.find((o) => !o.cop && o !== r && o.state === 'ride' && o.s < r.s && o.s > r.s - 160); if (t && t.s < r.s - 4) pace = Math.min(pace, 38); } }      // the machine that tests the game plays for the goal too
  const foe = m.foe, near = foe && foe.state === 'ride' ? foe.s - r.s : 99;
  if (!r.human && Math.abs(near) < 9 && Math.abs(foe.d - r.d) < 4) pace = Math.min(pace * 1.06, foe.v + near * 1.6);          // alongside: match them
  if (r.rage && Math.abs(race.player.s - r.s) < 420) pace = Math.max(27, race.player.v + clamp((race.player.s + 0.8 - r.s) * 0.4, -13, 15));      // came for the player: neither runs away nor is left behind
  if (r.cop) { const p = race.player, g = p.s - r.s; pace = p.state === 'ride' ? Math.max(18, p.v + clamp(g * 0.6, -9, 11)) : clamp(g * 1.2, 0, r.bike.top); }
  if (m.stuck) pace = Math.min(pace, 21);
  c.gas = r.v < pace ? 1 : 0; c.brake = r.v > pace + 4 ? 1 : 0;
  if (r.human && r.rush > 45) c.rush = true;
  if (foe && r.state === 'ride' && !r.attack && r.cool <= 0 && foe.safe <= 0) {
    const ds = Math.abs(foe.s - r.s), dd = Math.abs(foe.d - r.d);
    if (ds < 1.5 && dd < 1.95) { if (dd > 1.5 || race.rand() < 0.3) c.kick = true; else c.punch = true; r.cool = (r.human ? 0.12 : 0.55 + race.rand() * 1.1 / Math.max(0.2, r.fight)); }
  }
}
