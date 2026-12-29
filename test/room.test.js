import test from "node:test";
import assert from "node:assert/strict";
import { buildRace } from "../src/story/build.js";
import { CHAPTERS } from "../src/story/chapters.js";
const duel = (guest) =>
  buildRace({
    ...CHAPTERS[0],
    guest,
    duel: true,
    field: 0,
    length: 1600,
    goal: { place: 1 },
  });
const controls = (gas) => ({
  gas,
  steer: 0,
  brake: 0,
  rush: false,
  punch: false,
  kick: false,
});
for (const winner of [0, 1])
  test(
    "Both riders see the same finish when " + ["blue", "red"][winner] + " wins",
    () => {
      const races = [duel(false), duel(true)];
      assert.equal(races[0].riders[0].s, races[0].riders[1].s);
      for (let i = 0; i < 6000 && !races[0].over; i++) {
        for (const r of races) {
          r.blueInput = controls(1 - winner);
          r.step(1 / 30, controls(winner));
          r.events.length = 0;
        }
      }
      for (const r of races) {
        assert.equal(r.order[0], r.riders[winner]);
        assert.equal(r.over.won, r.player === r.order[0]);
      }
      assert.equal(races[0].over.time, races[1].over.time);
    },
  );
