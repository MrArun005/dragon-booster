import { Race, makeRider } from '../sim/race.js';
import { Track } from '../sim/track.js';
import { BIKES, tuned } from '../sim/bikes.js';
import { rng } from '../core/math.js';
import { CAST, FIELD } from './cast.js';

const bike = (id) => BIKES.find((b) => b.id === id);
/** A chapter (or a free race) and what you ride, made into a Race. */
export function buildRace(ch, { bikeId = 'bolt', parts = {}, seed = 0 } = {}) {
  const r = rng(ch.seed * 31 + seed), names = [...FIELD].sort(() => r() - 0.5), mine = tuned(bike(bikeId), parts), field = [], front = [];
  for (let i = 0; i < ch.field; i++) { const f = names[i], b = BIKES[Math.floor(r() * 3)]; field.push(makeRider({ name: f.name, look: f.look, bike: { ...b, paint: f.look.trim }, hp: 60 + r() * 25, pace: ch.pace + (r() - 0.5) * 5, fight: ch.fight * (0.6 + r() * 0.8), weapon: i < ch.armed ? (r() < 0.6 ? 'club' : 'chain') : null })); }
  for (const x of ch.rivals ?? []) { const c = CAST[x.who], b = bike(x.bike); (x.ahead ? front : field).push(makeRider({ who: x.who, name: c.name, look: c.look, bike: { ...b, top: Math.max(b.top, x.pace * 1.2), paint: c.look.trim }, hp: x.hp, pace: x.pace, fight: x.fight, weapon: x.weapon ?? null, tether: x.tether, waits: x.ahead })); }
  const player = makeRider({ who: 'ari', name: 'You', human: true, look: CAST.ari.look, bike: mine, fight: 0.75 });
  return new Race({ track: new Track(ch), player, rivals: [...front, ...field], traffic: ch.traffic, cows: ch.cows, cops: ch.cops ?? [], goal: ch.goal, seed: ch.seed + seed, cop: () => ({ name: 'Police', look: CAST.cop.look, bike: { ...bike('marut'), top: 80, paint: 0xf4f4f4 }, hp: 70, pace: 60, weapon: 'club' }) });
}
