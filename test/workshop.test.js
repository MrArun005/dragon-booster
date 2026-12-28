import test from 'node:test';
import assert from 'node:assert/strict';
import {Save} from '../src/save.js';
import {BIKES,tuned} from '../src/sim/bikes.js';
import {MODELS,bikeParts} from '../src/render/bikes3d.js';
import {buildRace} from '../src/story/build.js';
import {CHAPTERS} from '../src/story/chapters.js';

test('All eight garage bikes have a distinct model and usable front and rear wheels',()=>{
  assert.deepEqual(BIKES.map(b=>b.id),MODELS);
  assert.equal(MODELS.length,8);
  for(const far of [false,true]){
    const bodies=new Set();
    for(const id of MODELS){
      const parts=bikeParts(id,far);
      bodies.add(parts.body.attributes.position.count);
      for(const g of Object.values(parts))assert.ok(g.boundingSphere.radius>0);
    }
    assert.equal(bodies.size,8);
  }
});
test('V2 players keep their old slot and can enter the relay immediately after chapter 12',()=>{
  const old=JSON.stringify({chapter:12, cash:90000, owned:{bolt:{engine:2}}});
  const values=new Map([['bike-rush.1',old]]);
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const s=new Save(storage);
  assert.equal(s.data.chapter,12);
  assert.ok(s.buyBike('atlas'));
  assert.ok(s.buyPart('tyres','bolt'));
  assert.equal(s.parts.tyres,undefined);
  assert.ok(s.paint('atlas',0xabcdef));
  s.finish(12,{won:true,falls:2,time:120,downs:0});
  const again=new Save(storage);
  assert.equal(again.data.chapter,13);
  const before=again.data.cash;
  assert.equal(again.parts.wear,36);
  assert.ok(again.repair('atlas'));
  assert.equal(again.parts.wear,0);
  assert.equal(again.parts.paint,0xabcdef);
  assert.equal(again.data.cash,before);
  assert.equal(values.get('bike-rush.1'),old);
  assert.equal(tuned(BIKES[0],again.data.owned.bolt).grip,1.06);
});
test('Crowd gates pay once on a fast pass and never for a slow pass',()=>{
  for(const speed of [20,50]){
    const r=buildRace({...CHAPTERS[0],traffic:0,field:0});
    r.time=1;r.player.s=r.gates[0]-.01;r.player.v=speed;
    r.step(.04,{gas:1});r.step(.04,{gas:1});
    assert.equal(r.events.filter(e=>e.type==='fans').length,speed>40?1:0);
  }
});
