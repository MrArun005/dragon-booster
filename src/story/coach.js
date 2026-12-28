/**
 * Winning a race is not always coming first. Half way, and again near the end,
 * Mina says what is still missing, while there is road left to do it on.
 */
const STOPS = [0.47, 0.8], many = (n) => ['no', 'One', 'Two', 'Three', 'Four', 'Five'][n] ?? String(n);

/** What to say now, as [who, text], or null. `said` remembers what was said in this race. */
export function remind(race, said) {
  const g = race.goal, p = race.player; if (!race.running || race.over || !g.downs && !g.target) return null;
  const at = STOPS.findLastIndex((x) => race.progress >= x); if (at < 0 || said.has('coach' + at)) return null; said.add('coach' + at);
  const o = g.target ? race.find(g.target) : null, left = g.target ? g.times - o.falls : g.downs - p.downs; if (left <= 0) return null;
  const when = at ? 'Not much road left!' : 'Nearly half way.';
  if (o) return ['mina', `${when} ${g.target} has to go down ${left === 1 ? 'once' : left === 2 ? 'twice' : `${left} times`} more. ${o.s > p.s ? 'Catch up and hit!' : "They're behind you. Ease off!"}`];
  return ['mina', `${when} ${many(left)} more to knock off, or this race won't count. ${p.place === 1 ? "They're all behind you: ease off and let them come." : 'Get beside someone and hit!'}`];
}
