// Bundle 24 kHz mono PCM with the game, including the offline build.
// Clip credits and the source recordings are listed in public/recordings.md.
const wav = import.meta.glob('./samples/*.wav', {eager:true, query:'?url', import:'default'});

const clips=new Map();
function fetchClip(key){
  if(!clips.has(key)){
    const request=fetch(wav['./samples/'+key+'.wav']).then(res=>{
      if(!res.ok)throw Error('Missing '+key);
      return res.arrayBuffer();
    }).catch(()=>{clips.delete(key);return null;});
    clips.set(key,request);
  }
  return clips.get(key);
}
export function preloadSound(bike){
  for(const key of [bike,'stands','impact'])fetchClip(key);
}

export class Recordings {
  constructor(x) {
    this.x=x;
    this.buffers=new Map();
  }
  async buffer(key){
    const bytes=await fetchClip(key);
    if(!bytes)return null;
    if(!this.buffers.has(key)){
      this.buffers.set(key,this.x.decodeAudioData(bytes.slice(0)).catch(()=>null));
    }
    return this.buffers.get(key);
  }
  play(key,bus,loop=true,level=0,rate=1){
    const x=this.x, source=x.createBufferSource(), volume=x.createGain();
    const clean=()=>{source.disconnect();volume.disconnect();};
    let stopped=false, started=false;
    source.loop=loop;source.playbackRate.value=rate;
    volume.gain.value=level;
    source.connect(volume).connect(bus);
    source.onended=clean;
    const requested=x.currentTime;
    this.buffer(key).then(buffer=>{
      if(stopped||!buffer||(!loop && x.currentTime-requested>.3))return clean();
      source.buffer=buffer;source.start();started=true;
    });
    return {source,gain:volume.gain,stop(at){
      stopped=true;
      if(started)source.stop(at);else clean();
    }};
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
