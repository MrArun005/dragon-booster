import { Race, makeRider } from '../sim/race.js';
import { Track } from '../sim/track.js';
import { BIKES, tuned } from '../sim/bikes.js';
import { rng } from '../core/math.js';
import { CAST, FIELD } from './cast.js';

const bike = (id) => BIKES.find((b) => b.id === id);
/** A chapter (or a free race) and what you ride, made into a Race. `ease`: how often it was lost already; every time there is less traffic and the others hit less and fall sooner, up to four times. They are only slower where places count: elsewhere you need them near. */
export function buildRace(ch, { bikeId = 'bolt', parts = {}, seed = 0, ease = 0, together = false } = {}) {
  const e = Math.min(4, ease), slow = ch.goal.place && !ch.goal.downs || ch.goal.beat || ch.goal.last ? 1 - 0.022 * e : 1, soft = 1 - 0.08 * e, calm = 1 - 0.12 * e, goal = { ...ch.goal }; if (goal.time) goal.time += 6 * e; if (goal.last) goal.last += e; if (goal.style) goal.style -= Math.round(goal.style * 0.012 * e) * 10;
  const r = rng(ch.seed * 31 + seed), names = [...FIELD].sort(() => r() - 0.5), mine = tuned(bike(bikeId), parts), field = [], front = [];
  for (let i = 0, n = goal.target ? Math.max(1, ch.field - e) : ch.field; i < n; i++) { const f = names[i], b = BIKES[Math.floor(r() * 3)]; field.push(makeRider({ name: f.name, look: f.look, bike: { ...b, paint: f.look.trim }, hp: (60 + r() * 25) * soft, pace: (ch.pace + (r() - 0.5) * 5) * slow, fight: ch.fight * (0.6 + r() * 0.8) * calm, weapon: i < ch.armed ? (r() < 0.6 ? 'club' : 'chain') : null })); }
  for (const x of ch.rivals ?? []) { const c = CAST[x.who], b = bike(x.bike); (x.ahead ? front : field).push(makeRider({ who: x.who, name: c.name, look: c.look, bike: { ...b, top: Math.max(b.top, x.pace * 1.2), paint: c.look.trim }, hp: x.hp * soft, pace: x.pace * slow, fight: x.fight * calm, weapon: x.weapon ?? null, tether: x.tether, waits: x.ahead, rage: x.rage })); }
  const player = makeRider({ who: 'ari', name: 'You', human: true, look: CAST.ari.look, bike: mine, fight: 0.75 });
  if (ch.duel) {
    const guest=makeRider({name:'Blue',human:true,look:CAST.mina.look,bike:{...mine,paint:0x168cff}});
    const race=new Race({track:new Track(ch),player,rivals:[guest],traffic:0,goal,ramps:490});
    player.name='Red';
    player.s=guest.s;
    player.rush=guest.rush=60;
    race.gates=[];
    race.duel=true;
    race.blue=guest;
    race.rank();
    if(ch.guest) race.player=guest;
    return race;
  }
  /* two friends in the story: the same bike, one red and one blue, against the same field */
  const blue = together ? makeRider({ who: 'mina', name: 'Blue', human: true, look: CAST.mina.look, bike: { ...mine, paint: 0x168cff }, fight: 0.75 }) : null;
  if (blue) player.name = 'Red';
  const race = new Race({ track: new Track(ch), player, rivals: [...front, ...field, ...(blue ? [blue] : [])], traffic: Math.round(ch.traffic * (1 - (goal.style ? 0.07 : 0.14) * e)), cows: ch.cows, cops: ch.cops ?? [], goal, seed: ch.seed + seed, ramps: ch.ramps ?? 950, items: true, cop: () => ({ name: 'Police', look: CAST.cop.look, bike: { ...bike('marut'), top: 80, paint: 0xf4f4f4 }, hp: 70, pace: 60, weapon: 'club' }) });
  if (blue) { race.blue = blue; race.mates = [player, blue]; }
  return race;
}
