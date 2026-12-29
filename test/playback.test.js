import test from "node:test";
import assert from "node:assert/strict";
import { Playback, glide } from "../src/playback.js";
import { buildRace } from "../src/story/build.js";
import { CHAPTERS } from "../src/story/chapters.js";
const duel = () => buildRace({ ...CHAPTERS[0], guest: true, duel: true, field: 0, length: 1600, goal: { place: 1 } });
const go = { gas: 1, steer: 0, brake: 0, rush: false, punch: false, kick: false };
const ride = (race, dt) => { race.blueInput = { ...go }; race.step(dt, { ...go }); race.events.length = 0; };

/** Frame-to-frame changes of speed on the phone, over a network with jitter. */
function phone(smooth) {
  const race = duel(), host = duel(), play = new Playback(), wire = [], shown = [];
  let random = 7, arrival = 0, batch = [];
  const rand = () => (random = (random * 16807) % 2147483647) / 2147483647;
  for (let f = 0; f < 900; f++) {
    const now = f / 60;
    ride(host, 1 / 60); batch.push({ dt: 1 / 60 });
    if (!smooth || batch.length === 2) {
      // Ordered delivery: a late message also holds back those behind it.
      arrival = Math.max(arrival, now + 0.06 + rand() * 0.03 + (rand() < 0.03 ? 0.09 : 0));
      wire.push({ at: arrival, batch }); batch = [];
    }
    while (wire.length && wire[0].at <= now) for (const s of wire.shift().batch) smooth ? play.push(s) : ride(race, s.dt);
    let back = () => {};
    if (smooth) { play.advance(1 / 60, (s) => ride(race, s.dt)); back = glide(race, play.left); }
    shown.push(race.player.s); back();
  }
  const moves = shown.map((s, i) => s - shown[i - 1]).slice(400);
  return { host, race, play, still: moves.filter((m) => m < 0.05).length,
    rough: moves.slice(1).reduce((n, m, i) => n + Math.abs(m - moves[i]), 0) / moves.length };
}
test("The phone's picture moves evenly over a jittery network", () => {
  const before = phone(false), after = phone(true);
  console.log(`# still frames ${before.still} -> ${after.still}, roughness ${before.rough.toFixed(3)} -> ${after.rough.toFixed(3)} m`);
  assert.equal(after.still, 0);
  assert.ok(after.rough < before.rough / 5);
  assert.ok(after.host.player.s - after.race.player.s < 25, "it must not fall far behind");
});
test("Smoothing never changes the race itself", () => {
  const a = duel(), b = duel(), play = new Playback(), steps = [];
  for (let i = 0; i < 600; i++) steps.push({ dt: 0.011 + (i % 5) * 0.002 });
  for (const s of steps) { ride(a, s.dt); play.push(s); }
  for (let i = 0; i < 3000 && play.queue.length; i++) { play.advance(1 / 90, (s) => ride(b, s.dt)); glide(b, play.left)(); }
  assert.equal(play.queue.length, 0);
  assert.equal(a.time, b.time);
  assert.deepEqual(a.riders.map((r) => [r.s, r.d, r.v]), b.riders.map((r) => [r.s, r.d, r.v]));
});
