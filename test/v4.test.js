import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Matrix4} from 'three';
import {BIKES} from '../src/sim/bikes.js';
import {motorState, pressureWave, MOTORS} from '../src/engine.js';
import {Performance, direction} from '../src/render/acting.js';
import {Body} from '../src/render/people.js';
import {Life} from '../src/render/life.js';
import {THEMES} from '../src/render/themes.js';
import {Track} from '../src/sim/track.js';

test('each motor drops revs on shift and holds gear through small speed changes', () => {
  for(const bike of BIKES){
    for(const wave of pressureWave(MOTORS[bike.id][0])) assert.ok(wave.every(Number.isFinite));
    const run=(speed,prev,t)=>motorState(prev,{bike,v:bike.top*speed,state:'ride'},t,true);
    const low=run(.25,null,0), high=run(.26,low,.1), coast=run(.24,high,.2);
    assert.ok(high.rpm<low.rpm && high.load<low.load);
    assert.deepEqual([low.gear,high.gear,coast.gear,run(.19,coast,.3).gear],[0,1,1,0]);
  }
});

test('expressions follow the line and gestures preserve arm lengths through pauses',()=>{
  assert.ok(direction('I never came home')[0]<0);
  assert.ok(direction('Watch out!')[1]<0 && direction('Really?')[1]>0);
  const actor=new Performance('ari','Good work!'), body=new Body(1), m=new Matrix4();
  for(let i=0;i<120;i++){
    const pose=actor.step(1/60,3,i<60);
    assert.ok(Object.values(pose).every(Number.isFinite));
    if(i===15) assert.ok(pose.jaw>0 && pose.smile>0 && pose.rounded>.9);
    if(i===119) assert.ok(pose.jaw<.01 && pose.rounded<.01);
    body.converse(1/60,m,pose);
    for(const j of [3,4]){
      assert.ok(Math.abs(body.q[j].distanceTo(body.q[j+2])-.30)<.001);
      assert.ok(Math.abs(body.q[j+2].distanceTo(body.q[j+4])-.28)<.001);
    }
  }
});

test('moving scenery survives jumps along every route',()=>{
  for(const [theme,settings] of Object.entries(THEMES)){
    const group=new Group(), track=new Track({theme,length:2000,seed:42});
    const life=new Life(group,track,settings,false);
    for(const s of [70,1450]){
      life.update(1/60,s,{v:44,air:0,d:1});
      group.updateMatrixWorld(true);
      group.traverse(obj=>assert.ok(obj.matrixWorld.elements.every(Number.isFinite),theme));
      assert.ok(life.flakes.instanceMatrix.array.every(Number.isFinite),theme);
      assert.ok(life.sky.every(obj=>obj.s>=s-44),theme);
    }
  }
});
