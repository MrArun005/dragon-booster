import { Motor } from './engine.js';
import { clamp } from './core/math.js';

import {Recordings,RoadSound} from './recordings.js';
const defaults={Engines:92,World:78,Effects:82,Music:48};
export class Audio {
  constructor(on) {
    this.on=on;this.levels={...defaults};
    try {Object.assign(this.levels,JSON.parse(localStorage.getItem('dragon.mix')));}catch{}
  }
  mix(key,value){
    if(key)this.levels[key]=value;else this.levels={...defaults};
    try{localStorage.setItem('dragon.mix',JSON.stringify(this.levels));}catch{}
    if(this.x)for(const [k,bus] of Object.entries(this.buses))bus.gain.setTargetAtTime(this.levels[k]/100,this.x.currentTime,.035);
  }
  /** Browsers only allow sound after a press. */
  wake() {
    if (this.x) { this.x.resume?.(); return; } const X = this.x = new (window.AudioContext || window.webkitAudioContext)(), g = this.master = X.createGain(); g.gain.value = this.on ? this.gameLevel : 0; const lim = X.createDynamicsCompressor(); lim.threshold.value = -12; g.connect(lim); lim.connect(X.destination);
    const n = this.noise = X.createBuffer(1, X.sampleRate * 2, X.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.buses={};
    for(const [key,value] of Object.entries(this.levels)){
      const bus=this.buses[key]=X.createGain();bus.gain.value=value/100;bus.connect(g);
    }
    this.fx=this.buses.Effects;this.world=this.buses.World;
    this.recordings=new Recordings(X);this.road=new RoadSound(this);
     this.tune = X.createGain(); this.tune.gain.value = 0.34; this.tune.connect(this.buses.Music); this.eng = new Motor(X,this.buses.Engines,this.noise,this.recordings); this.rival = new Motor(X,this.buses.Engines,this.noise,this.recordings); this.tyre=this.#hiss('bandpass',340,.75); this.wind = this.#hiss('bandpass', 700, 0.6); this.rain = this.#hiss('highpass', 2600, 0.3); this.siren = this.#siren();
  }
  get gameLevel() { return this.listening ? 0.28 : 0.8; }
  voice(active) {
    this.listening = active;
    if (this.x) this.master.gain.setTargetAtTime(this.on ? this.gameLevel : 0, this.x.currentTime, 0.08);
  }
  set(on) { this.on = on; if (this.x) this.master.gain.setTargetAtTime(on ? this.gameLevel : 0, this.x.currentTime, 0.05); }
  rev() {
    this.wake();
    this.revAt=this.x.currentTime;
  }
  #hiss(type, hz, q) { const X = this.x, s = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.fx); s.start(); return { f, g }; }
  #siren() { const X = this.x, o = X.createOscillator(), l = X.createOscillator(), d = X.createGain(), g = X.createGain(); o.type = 'square'; o.frequency.value = 780; l.frequency.value = 0.55; d.gain.value = 260; l.connect(d); d.connect(o.frequency); g.gain.value = 0; const f = X.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700; o.connect(f); f.connect(g); g.connect(this.fx); o.start(); l.start(); return g; }
  /** Once a frame. */
  ride(race, quiet, theme) {
    if (!this.x) return;
    const t=this.x.currentTime, p=race.player, rainy=theme.rain;
    this.road.update(race,quiet,theme);
    const set=(param,value,k=.06)=>param.setTargetAtTime(value,t,k);
    const age=t-(this.revAt??-10);
    const preview=quiet && age>=0 && age<1.7;
    set(this.tune.gain,preview ? .045 : p.rushing ? .18 : .34,.12);
    const blip=preview?Math.min(1,age*5)*Math.exp(-Math.max(0,age-.43)*2.9)*.88:0;
    const gas=preview ? age<.52 : !quiet && !!p.ctl.gas;
    const free=preview?blip:race.time<0 && gas ? .39+.105*Math.sin(t*10):0;
    const m=this.eng.run(p,t,gas,preview ? .29:quiet ? .034:p.state==='ride' ? .285:.065,free);
    if(!quiet && m.shift){
      this.#puff(245,.9,.18,.086,'lowpass',0,78);
      this.#puff(1580,1.6,.062,.04);
    }
    if(m.lift && (!quiet||preview)) {
      this.#puff(290,1,.21,.12,'lowpass',.045,64);
      this.#puff(440,.8,.09,.065,'bandpass',.16,140);
    }
    let closest=null,distance=43;
    if(!quiet)for(const r of race.riders){
      if(r===p||r.state!=='ride')continue;
      const d=Math.hypot(r.s-p.s,r.d-p.d);
      if(d<distance){distance=d;closest=r;}
    }
    if(closest){
      const side=closest.d-p.d, along=closest.s-p.s;
      const speed=(closest.v-p.v)*along/Math.max(1,distance);
      this.rival.run(closest,t,!!closest.ctl.gas,.12*(1-distance/43)**2,0,
        clamp(side/(2+.22*distance),-.94,.94),clamp(340/(340+speed),.84,1.18));
    }else set(this.rival.out.gain,0);
    const skid=p.ctl.brake?1:Math.min(1,Math.abs(p.lean)*.85);
    set(this.tyre.g.gain,quiet||p.air>0||p.state!=='ride'?0:Math.min(1,p.v/32)*(.022+.115*skid));
    set(this.tyre.f.frequency,210+skid*940+p.v*6);
    set(this.wind.g.gain, quiet ? 0.01 : clamp(p.v / 60, 0, 1.3) ** 2 * 0.17); set(this.wind.f.frequency, 380 + p.v * 14); set(this.rain.g.gain, rainy ? 0.09 : 0, 0.4); const cop = race.riders.find((r) => r.cop && r.state === 'ride'); set(this.siren.gain, cop && !quiet ? 0.075 * clamp(1 - Math.abs(cop.s - p.s) / 170, 0.08, 1) : 0, 0.15);
  }
  hush() { if (!this.x) return;this.road.hush(); const t = this.x.currentTime; for (const g of [this.eng.out.gain, this.tyre.g.gain, this.rival.out.gain, this.wind.g.gain, this.rain.g.gain, this.siren.gain]) g.setTargetAtTime(0, t, 0.1); }
  #puff(hz, q, vol, len, type = 'bandpass', at = 0, end = hz) { const X = this.x, t = X.currentTime + at, s = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain(); s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + len); f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f); f.connect(g); g.connect(this.fx); s.start(t, Math.random()); s.stop(t + len); }
  #tone(a, b, vol, len, type = 'sine', at = 0) { const X = this.x, t = X.currentTime + at, o = X.createOscillator(), g = X.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + len); }
  play(n, v = 1) {
    if (!this.x) return;
    if(n==='crash'||n==='club'||n==='land')this.recordings.play('impact',this.fx,false,v*(n==='crash' ? .85:.36),n==='land' ? .63:.85+Math.random()*.4);
    ({ swing: () => this.#puff(900, 1.4, 0.16 * v, 0.16, 'bandpass', 0, 300), hit: () => { this.#tone(170, 48, 0.62 * v, 0.17); this.#puff(1500, 0.8, 0.42 * v, 0.08); }, club: () => { this.#tone(210, 60, 0.6 * v, 0.2); this.#puff(2600, 3, 0.5 * v, 0.1); this.#tone(760, 420, 0.13 * v, 0.12, 'triangle'); }, chain: () => { for (let i = 0; i < 5; i++) this.#tone(2100 + Math.random() * 1700, 1500, 0.08 * v, 0.07, 'square', i * 0.022); this.#tone(150, 50, 0.45 * v, 0.15); },
      crash: () => { this.#tone(120, 32, 0.9 * v, 0.42); this.#puff(3200, 0.5, 0.6 * v, 0.5, 'bandpass', 0, 500); for (let i = 0; i < 6; i++) this.#tone(500 + Math.random() * 1900, 260, 0.1 * v, 0.14, 'square', 0.05 + i * 0.09 + Math.random() * 0.05); this.#puff(900, 0.6, 0.24 * v, 1.3, 'bandpass', 0.2, 300); }, near: () => this.#puff(420, 0.9, 0.42 * v, 0.42, 'bandpass', 0, 160), land: () => { this.#tone(95, 40, 0.5 * v, 0.14); this.#puff(500, 1, 0.2 * v, 0.1); }, scrape: () => this.#puff(3800, 2, 0.32 * v, 0.22), beep: () => this.#tone(440, 440, 0.22, 0.16, 'square'), go: () => this.#tone(880, 880, 0.26, 0.5, 'square'), coin: () => { this.#tone(1180, 1180, 0.07, 0.07, 'triangle'); this.#tone(1770, 1770, 0.07, 0.16, 'triangle', 0.05); }, ui: () => this.#tone(520, 700, 0.09, 0.07, 'triangle'), cash: () => [0, 0.07, 0.14].forEach((t, i) => this.#tone(900 + i * 300, 900 + i * 300, 0.1, 0.14, 'triangle', t)), rush: () => this.#puff(300, 0.8, 0.45, 0.7, 'bandpass', 0, 2400), thunder: () => this.#puff(180, 0.5, 0.8, 2.6, 'lowpass', 0.35, 50), good: () => [392, 494, 587, 784].forEach((h, i) => this.#tone(h, h, 0.13, 0.4, 'triangle', i * 0.1)), bad: () => [392, 330, 262].forEach((h, i) => this.#tone(h, h * 0.98, 0.13, 0.45, 'triangle', i * 0.16)) })[n]?.();
  }
  /** The band: drums, bass and a dirty guitar on a riff in E, written per mood. */
  music(mood) {
    if (!this.x || this.mood === mood) return; this.mood = mood; clearInterval(this.timer); if (!mood) return; const X = this.x, bpm = { menu: 92, race: 148, night: 132, talk: 84 }[mood] ?? 140, S = 60 / bpm / 4, E = 41.2, hz = (n) => E * 2 ** (n / 12); let i = 0, at = X.currentTime + 0.08; const heavy = mood === 'race' || mood === 'night';
    const riff = mood === 'night' ? [0, 0, 12, 0, 3, 0, 0, 10, 0, 0, 12, 0, 5, 3, 0, -2] : [0, 0, 0, 3, 0, 0, 5, 0, 0, 0, 0, 6, 5, 3, 0, 0], roots = mood === 'night' ? [0, 0, -4, -2] : [0, 0, 5, 3, 0, 0, 7, 5], lead = [24, 27, 29, 31, 34, 36, 31, 29];
    if (!this.dirt) { const c = new Float32Array(513); for (let k = 0; k < 513; k++) c[k] = Math.tanh((k / 256 - 1) * 9) * 0.8; this.dirt = X.createWaveShaper(); this.dirt.curve = c; const f = X.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2700; const g = X.createGain(); g.gain.value = 0.3; this.dirt.connect(f); f.connect(g); g.connect(this.tune); }
    const note = (h, t, len, vol, type, to) => { const o = X.createOscillator(), g = X.createGain(); o.type = type; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setTargetAtTime(0, t + len * 0.7, len * 0.14); o.connect(g); g.connect(to); o.start(t); o.stop(t + len * 1.5); }, hiss = (t, hp, vol, len) => { const s = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hp; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f); f.connect(g); g.connect(this.tune); s.start(t, Math.random()); s.stop(t + len); }, kick = (t) => { const o = X.createOscillator(), g = X.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(this.tune); o.start(t); o.stop(t + 0.22); };
    this.timer = setInterval(() => { if (at < X.currentTime) at = X.currentTime + 0.05; while (at < X.currentTime + 0.25) { const k = i % 16, bar = Math.floor(i / 16), root = roots[bar % roots.length], full = bar % 16 >= 4;
      if (heavy) { if (k === 0 || k === 6 || k === 8 || bar % 2 && k === 14) kick(at); if (k === 4 || k === 12) { hiss(at, 1400, 0.42, 0.15); note(190, at, 0.06, 0.25, 'triangle', this.tune); } if (k % 2 === 0) hiss(at, 7500, k % 4 ? 0.07 : 0.13, 0.05); note(hz(riff[k] + root), at, S * 0.9, 0.42, 'sawtooth', this.tune); if (full) { const n = riff[k] + root + 12; if (k % 2 === 0 || riff[k]) { note(hz(n), at, S * (k % 8 === 0 ? 3 : 0.9), 0.2, 'sawtooth', this.dirt); note(hz(n + 7), at, S * (k % 8 === 0 ? 3 : 0.9), 0.17, 'sawtooth', this.dirt); } } if (bar % 16 >= 12 && k % 2 === 0) note(hz(lead[(k / 2 + bar * 3) % 8] + 12), at, S * 1.8, 0.1, 'square', this.tune); if (bar % 8 === 7 && k > 11) hiss(at, 1400, 0.3, 0.1); }
      else { if (k % 4 === 0) note(hz([0, 7, 12, 15][(k / 4 + bar) % 4] + root + 24), at, S * 6, 0.16, 'triangle', this.tune); if (k === 0) { note(hz(root + 12), at, S * 14, 0.24, 'sine', this.tune); kick(at); } if (k === 8) hiss(at, 5000, 0.07, 0.12); if (k === 10 || k === 13) note(hz(lead[(bar * 5 + k) % 8] + 12), at, S * 3, 0.06, 'triangle', this.tune); }
      i++; at += S; } }, 60);
  }
}
