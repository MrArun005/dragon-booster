import test from "node:test";
import assert from "node:assert/strict";
import { buildRace } from "../src/story/build.js";
import { CHAPTERS } from "../src/story/chapters.js";
const wire = (x) => JSON.parse(JSON.stringify(x));
/** Both friends ridden by the computer. */
const pair = (ch, seed = 0) => { const r = buildRace(ch, { together: true, seed }); r.blue = null; return r; };

test("Every chapter can be ridden by two friends, and most can be won", () => {
  let won = 0;
  for (const ch of CHAPTERS) {
    const r = pair(ch);
    for (let i = 0; i < 60 * 400 && !r.over; i++) { r.step(1 / 60, null); r.events.length = 0; }
    assert.ok(r.over, ch.id + " must end");
    assert.ok(r.over.goals.length && Number.isFinite(r.over.time), ch.id);
    won += r.over.won;
  }
  console.log(`# won together: ${won} of ${CHAPTERS.length}`);
  assert.ok(won >= CHAPTERS.length / 2);
});
test("Two machines stay the same, and a lost one can be brought back", () => {
  for (const id of ["dust", "blue", "ledger"]) {
    const ch = CHAPTERS.find((c) => c.id === id), a = pair(ch), b = pair(ch);
    const run = (n, ...L) => { for (let i = 0; i < n; i++) for (const r of L) { r.step(1 / 60, null); r.events.length = 0; } };
    run(1500, a, b);
    assert.deepEqual(a.check(), b.check());
    b.riders[0].s += 3; b.rand(); run(600, b); run(900, a);
    assert.equal(b.agrees(wire(a.check())), false);
    b.restore(wire(a.snapshot()));
    assert.ok(b.agrees(wire(a.check())));
    run(1500, a, b);
    assert.deepEqual(a.check(), b.check(), id + " must stay together after a repair");
  }
});
test("Friends share goals and cannot hurt each other", () => {
  const r = buildRace(CHAPTERS[1], { together: true }), [red, blue] = r.mates;
  red.downs = 2; blue.downs = 1;
  assert.ok(r.goalNow().find((g) => g.text.startsWith("Knock")).ok);
  r.riders = [blue, red]; r.time = 1; r.cars = []; r.traffic = 0;
  Object.assign(red, { s: 200, d: 0, v: 20 }); Object.assign(blue, { s: 200, d: 1.2, v: 20 });
  r.strike(red, "kick"); r.blueInput = { gas: 1, steer: 0 };
  const hp = blue.hp;
  for (let i = 0; i < 40; i++) r.step(1 / 60, { gas: 1, steer: 0, brake: 0 });
  assert.ok(blue.hp >= hp && blue.state === "ride");
});
