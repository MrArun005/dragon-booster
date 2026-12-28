import test from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../src/story/endless.js';
import { buildRace } from '../src/story/build.js';
import { BIKES } from '../src/sim/bikes.js';
import { Save } from '../src/save.js';
import { CAST } from '../src/story/cast.js';

test('Endless Ride keeps two distinct reproducible routes and varied calls', () => {
  const themes=new Set(), stories=new Set();
  for(let i=0;i<500;i++){
    const a=route(i),b=route(i,1);
    assert.deepEqual(a,route(i));
    assert.notEqual(a.theme,b.theme);
    assert.notDeepEqual(a.goal,b.goal);
    for(const [who] of a.before) assert.ok(CAST[who]);
    themes.add(a.theme); stories.add(a.title);
  }
  assert.equal(themes.size,12);
  assert.equal(stories.size,12);
});
test('Loaner bikes and procedural missions can be simulated past the campaign',()=>{
  for(const i of [0,1,2,3,5,6,11,15,50,1000]) for(const c of [0,1]){
    const ch=route(i,c), bike=BIKES[(i+c)%4];
    const race=buildRace(ch,{bikeId:bike.id});
    assert.equal(race.player.bike.id,bike.id);
    if(ch.goal.grab) assert.ok(race.items.filter(x=>x.kind==='parcel').length>=ch.goal.grab);
    for(let t=0;t<180*30&&!race.over;t++) race.step(1/30,null);
    assert.ok(race.over, 'no result on leg '+i);
    assert.ok(Number.isFinite(race.player.s));
  }
});
test('Loaner and leg persist without unlocking story bikes or chapters',()=>{
  let data;
  const storage={getItem:()=>data,setItem:(_,v)=>{data=v;}};
  const s=new Save(storage);
  s.data.loan='tandav'; s.data.leg=7;
  s.finish(-1,{won:true,downs:1,time:65},route(6));
  const d=new Save(storage).data;
  assert.equal(d.chapter,0); assert.equal(d.leg,7); assert.equal(d.loan,'tandav');
  assert.deepEqual(Object.keys(d.owned),['bolt']);
});
