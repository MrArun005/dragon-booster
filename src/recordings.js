// Bundle 24 kHz mono PCM with the game, including the offline build.
// Clip credits and the source recordings are listed in public/recordings.md.
const wav = import.meta.glob('./samples/*.wav', {eager:true, query:'?inline', import:'default'});

export class Recordings {
  constructor(x) {
    this.x=x;
    this.buffers=new Map();
  }
  play(key,bus,loop=true,level=0,rate=1){
    const x=this.x;
    if(!this.buffers.has(key)){
      const bytes=atob(wav['./samples/'+key+'.wav'].split(',')[1]);
      const start=bytes.indexOf('data',36)+8;
      const buffer=x.createBuffer(1,(bytes.length-start)/2,24000);
      const pcm=buffer.getChannelData(0);
      for(let j=0,i=start;j<pcm.length;j++,i+=2){
        const sample=bytes.charCodeAt(i)+256*bytes.charCodeAt(i+1);
        pcm[j]=(sample>=32768?sample-65536:sample)/32768;
      }
      this.buffers.set(key,buffer);
    }
    const source=x.createBufferSource(), volume=x.createGain();
    source.buffer=this.buffers.get(key);source.loop=loop;source.playbackRate.value=rate;
    volume.gain.value=level;
    source.connect(volume).connect(bus);
    source.onended=()=>{source.disconnect();volume.disconnect();};
    source.start();
    return {source,gain:volume.gain};
  }
}

export class RoadSound {
  constructor(audio) {
    const {x,recordings,world}=audio;
    this.x=x;
    this.loops={};
    this.fans=x.createStereoPanner();this.fans.connect(world);
    for(const key of ['rain','surf','birds','stands']){
      this.loops[key]=recordings.play(key,key==='stands'?this.fans:world).gain;
    }
    this.pan=x.createStereoPanner();this.pan.connect(world);
    this.swish=x.createGain();this.swish.gain.value=0;
    this.filter=x.createBiquadFilter();this.filter.type='bandpass';this.filter.Q.value=.65;
    const air=x.createBufferSource();air.buffer=audio.noise;air.loop=true;
    air.connect(this.filter).connect(this.swish).connect(this.pan);air.start();
  }
  update(race,quiet,theme) {
    const p=race.player,k=race.track,t=this.x.currentTime;
    const set=(param,v,tau=.12)=>param.setTargetAtTime(v,t,tau);
    const pocket=Math.round((p.s-k.start-175)/320);
    const at=k.start+175+pocket*320;
    const dist=Math.min(Math.abs(p.s-k.start),Math.abs(p.s-k.finish),
      pocket>=0 && at<k.finish-90?Math.abs(p.s-at):Infinity);
    const ambient=quiet ? .45 : 1-.53*Math.min(1,p.v/55);
    set(this.loops.stands,quiet?0:.41*Math.exp(-dist/26),.075);
    set(this.fans.pan,dist===Math.abs(p.s-at)?(pocket%2?-.6:.6):0);
    set(this.loops.rain,theme.rain ? .45*ambient:0);
    set(this.loops.surf,theme.sea ? .32*ambient:0);
    set(this.loops.birds,['mountain','forest','dawn'].includes(k.theme) ? .29*ambient:0);
    let nearest=33,car=null;
    if(!quiet)for(const c of race.cars){
      const d=Math.hypot(c.s-p.s,c.d-p.d);
      if(d<nearest && c.kind!=='cow'){nearest=d;car=c;}
    }
    if(car){
      const relative=p.v-car.v*car.dir;
      set(this.pan.pan,Math.tanh((car.d-p.d)*.39),.026);
      set(this.filter.frequency,750+310*Math.tanh((car.s-p.s)*relative/160),.023);
      set(this.swish.gain,.57*(1-nearest/33)**3*Math.min(1,Math.abs(relative)/56),.025);
    }else set(this.swish.gain,0,.04);
  }
  hush(){
    for(const gain of [...Object.values(this.loops),this.swish.gain])gain.setTargetAtTime(0,this.x.currentTime,.08);
  }
}
