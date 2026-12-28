import test from 'node:test';
import assert from 'node:assert/strict';
import { Body } from '../src/render/people.js';
import { BLOWS } from '../src/sim/race.js';

for (const [kind, timing] of Object.entries(BLOWS)) {
  test(kind + ' keeps the support arm connected through impact and recovery', () => {
    for (const side of [-1, 1]) {
      const body = new Body(1);
      const r = { ctl: {gas:true}, v: 38, lean: 0, flinch: 0, air: 0 };
      for (let frame = -60; frame <= Math.ceil(timing.all * 120); frame++) {
        r.attack = frame < 0 ? null : {kind, side, t: frame / 120};
        body.ride(r, 1 / 120, {steer:0, squash:0});
        const p = body.p;
        for (const v of p) assert.ok(Number.isFinite(v.length()));
        for (const [a,b,len] of [[0,1,.5],[3,4,.38],[3,5,.3],[5,7,.28],[4,6,.3],[6,8,.28],[9,11,.43],[11,13,.44],[10,12,.43],[12,14,.44]]) {
          assert.ok(Math.abs(p[a].distanceTo(p[b]) - len) < 1e-5);
        }
        const hand = p[side > 0 ? 7 : 8];
        assert.ok(Math.hypot(hand.x + side*.335,hand.y-1.035,hand.z+.355)<.025);
        if (frame === Math.round(timing.hit*120)) {
          const tip = kind === 'kick' ? 13 : 7;
          assert.ok(side * p[tip + Number(side > 0)].x > .72);
        }
      }
    }
  });
}
