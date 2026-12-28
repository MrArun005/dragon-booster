import { START } from './track.js';

/** What lies on the road besides traffic: ramps to fly from and things to pick up. All of it is placed once, from the seed. */
export const RAMP = { len: 7, h: 1.35, w: 1.75, d: -4.95 };
/** `at`: how high it floats. */
export const ITEMS = { cash: { pay: 20 }, flame: { rush: 45 }, heart: { hp: 45 }, parcel: {} };
/** Style: what each trick is worth before the chain multiplies it. */
export const STYLE = { hit: 6, near: 10, steal: 30, ram: 25, down: 40, air: 30 }, CHAIN = 5;
export const times = (n) => 1 + Math.min(12, Math.max(0, n - 1)) * 0.25;

export function layRamps(track, rand, every = 900) {
  const L = []; for (let s = START + 380; s < track.finish - 420; s += every * (0.7 + rand() * 0.6)) {
    let best = s, low = 1e9; for (let k = 0; k < 160; k += 10) { let b = 0; for (let j = -40; j < 130; j += 10) b += Math.abs(track.bend(s + k + j)); if (b < low) { low = b; best = s + k; } }   // the straightest place near here
    L.push({ s: best, ...RAMP }); s = best;
  } return L;
}
export function layItems(track, rand, ramps, parcels = 0) {
  const L = [], put = (kind, s, d, h = 0.75) => { if (s < track.finish - 30) L.push({ kind, s, d, h, got: false }); }, by = (s) => ramps.some((q) => s > q.s - 30 && s < q.s + 130);
  /* a line of coins along the way a fast bike flies */
  for (const q of ramps) for (let t = 0.2; t < 1.7; t += 0.25) put('cash', q.s + q.len + 46 * t, q.d, q.h + 0.8 + 46 * q.h / q.len * t - 4.9 * t * t);
  for (let s = START + 170; s < track.finish - 80; s += 120 + rand() * 110) {
    if (by(s)) continue; const d = [-5.2, -3.5, -1.75, 0][Math.floor(rand() * 4)], k = rand();
    if (k < 0.5) { const to = d + (rand() - 0.5) * 4; for (let i = 0; i < 5; i++) put('cash', s + i * 9, d + (Math.min(1, Math.max(-5.6, to)) - d) * i / 4); }
    else put(k < 0.78 ? 'flame' : 'heart', s, rand() < 0.3 ? 1.75 : d);      // now and then on the wrong side of the road
  }
  if (parcels) for (let i = 0, n = parcels + 9, gap = (track.length - 420) / n; i < n; i++) { let s = START + 260 + (i + rand() * 0.4) * gap; while (by(s)) s += 40; put('parcel', s, [-5, -3, -1.5, 0.3, 1.8][Math.floor(rand() * 5)], 0.85); }
  return L.sort((a, b) => a.s - b.s);
}

// Every other fan section has a speed trap. The flags straddle the entire road.
export const FAN_SPEED = 150;
export function fanGates(track) {
  const list = [];
  for(let s=track.start+175; s<track.finish-100; s+=640) list.push(s);
  return list;
}
