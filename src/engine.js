import {clamp} from './core/math.js';

// Ignition angles over a four-stroke cycle, idle, redline, exhaust resonance and intake.
export const MOTORS = {
  bolt:    [[0],               1120, 6900,  98, .53],
  kestrel: [[0,360],           1460,11000, 179, .80],
  marut:   [[0,270],           1220, 8800, 125, .67],
  tandav:  [[0,180,360,540],   1550,13700, 217, .94],
  bison:   [[0,300],            960, 6600,  84, .42],
  swift:   [[0,240,480],       1480,12100, 185, .89],
  atlas:   [[0,285],           1170, 9200, 116, .59],
  nova:    [[0,270,450,540],   1420,12800, 170,1.00]
};
const shifts=[.256,.406,.56,.712,.86,1.06];
export function motorState(previous,r,t,gas,free=0){
  const [angles,idle,red,body,air]=MOTORS[r.bike.id]??MOTORS.bolt;
  const speed=clamp(r.v/r.bike.top,0,1.18);
  let gear=previous?.gear??0;
  while(gear<5 && speed>shifts[gear]) gear++;
  while(gear>0 && speed<shifts[gear-1]-.058) gear--;
  const shift=previous && previous.gear!==gear;
  const at=shift?t:(previous?.at??-10);
  const cut=Math.max(0,1-(t-at)/.115);
  const roll=gas?1:.17;
  const demand=free || (r.state==='ride'?Math.max(speed/shifts[gear],gas ? .21:0):0);
  const rev=clamp(demand+(!free&&r.rushing ? .065:0),0,1);
  const rpm=idle+(red-idle)*rev+Math.sin(t*23)*18+Math.sin(t*36.2)*12;
  return {gear,at,shift,angles,rpm,body,air,rev,gas,load:roll*(1-.85*cut)};
}

// Summed pressure pulses. Uneven spacing and small cylinder differences survive
// octave changes. Web Audio band-limits the result at the current playback rate.
export function pressureWave(angles) {
  const real=new Float32Array(81), imag=new Float32Array(81);
  for(let h=1;h<real.length;h++){
    const level=(1-Math.exp(-h*.62))*Math.exp(-.052*h)/Math.sqrt(h);
    angles.forEach((degrees,i)=>{
      const phase=h*degrees*Math.PI/360;
      const drive=level*(1-.045*i);
      real[h]+=drive*Math.cos(phase);
      imag[h]+=drive*Math.sin(phase);
    });
  }
  return [real,imag];
}
export class Motor {
  constructor(x,bus,noise,recordings) {
    this.recordings=recordings;
    this.x=x;
    const gain=(to,value=1)=>{const n=x.createGain();n.gain.value=value;n.connect(to);return n;};
    const filter=(to,type,freq,q)=>{const f=x.createBiquadFilter(); f.type=type;f.frequency.value=freq;f.Q.value=q;f.connect(to);return f;};
    this.pan=x.createStereoPanner();this.pan.connect(bus);
    this.out=gain(this.pan,0);
    this.pipe=filter(this.out,'lowpass',580,.56);
    this.throat=filter(this.pipe,'peaking',120,1.05);
    this.throat.gain.value=7;
    this.crank=x.createOscillator();this.crank.connect(gain(this.throat,.095));this.crank.start();
    this.intake=gain(this.out,0);
    this.box=filter(this.intake,'bandpass',410,1.3);
    const n=x.createBufferSource();n.buffer=noise;n.loop=true;n.connect(this.box);n.start(0,Math.random());
    this.drive=gain(this.out,0);
    this.gears=x.createOscillator();this.gears.type='triangle';this.gears.connect(this.drive);this.gears.start();
    this.waves=new Map();
  }
  run(r,t,gas,vol,free=0,pan=0,doppler=1){
    const set=(p,v,k=.045)=>p.setTargetAtTime(v,t,k);
    if(this.rider!==r){
      this.rider=r;this.state=null;
      const id=r.bike.id;
      if(this.sample){
        this.sample.gain.setTargetAtTime(0,t,.013);
        this.sample.source.stop(t+.09);
      }
      this.sample=this.recordings.play(MOTORS[id]?id:'bolt',this.out);
      if(!this.waves.has(id))this.waves.set(id,this.x.createPeriodicWave(...pressureWave((MOTORS[id]??MOTORS.bolt)[0])));
      this.crank.setPeriodicWave(this.waves.get(id));
    }
    const m=motorState(this.state,r,t,gas,free);
    m.lift=this.state?.gas && !gas && m.rev>.49;
    this.state=m;
    set(this.sample.source.playbackRate,(.94+m.rev*(1.55+m.air))*doppler,m.shift ? .024 : .065);
    set(this.sample.gain,1.18+.42*m.load);
    set(this.crank.frequency,m.rpm/120*doppler,m.shift ? .022:.054);
    set(this.gears.frequency,m.rpm/60*5.01*doppler,.052);
    set(this.drive.gain,.009+.033*m.rev*m.air);
    set(this.throat.frequency,m.body*(1+.45*m.rev));
    set(this.pipe.frequency,310+2300*m.air*m.rev*(.25+.75*m.load));
    set(this.box.frequency,280+920*m.rev);
    set(this.intake.gain,.065+.18*m.load*m.air);
    set(this.pan.pan,pan,.069);
    set(this.out.gain,vol*(.51+.49*m.load),m.shift ? .009:.037);
    return m;
  }
}
