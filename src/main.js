import {openRoom} from './room.js';
let room;
import {kit as riders} from './render/people.js';
import {kit as crowd} from './render/folk.js';
import {preloadSound} from './recordings.js';
import { workshop } from './ui/workshop.js';
import { route } from './story/endless.js';
import { BIKES, PARTS } from './sim/bikes.js';
import * as THREE from 'three';
import './ui/style.css';
import {installMixer} from './ui/mixer.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Save } from './save.js';
import { View } from './render/view.js';
import { Post } from './render/post.js';
import { Hud, Pages, Talk, missed } from './ui/ui.js';
import { buildRace } from './story/build.js';
import { CHAPTERS } from './story/chapters.js';
import { remind } from './story/coach.js';
import { damp } from './core/math.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const save = new Save(), audio = new Audio(save.data.sound), input = new Input(), hud = new Hud(), talk = new Talk(audio), pages = new Pages(audio), fade = document.getElementById('fade'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** `sim` runs the race; `race` is how the rider at this screen sees it. */
let sim = null, race = null, view = null, state = 'menu', slow = 1, slowT = 0, talked = new Set(), chapter = null, ended = null, bot = q.has('bot');

/* ---------------------------------------------- the picture, as big as the machine can draw smoothly */
const post = new Post(renderer), phone = input.touch, LEVELS = [1.35, 1.1, 0.9, 0.75, 0.62], /* a phone has many tiny pixels: count millions of them instead */ MILLIONS = [1.5, 1.05, 0.75, 0.52, 0.38], EXTRAS = phone ? [0, 1, 1, 2, 2] : [0, 0, 1, 1, 2]; let level = 1; const frames = [];
function size() { const d = devicePixelRatio, r = phone ? Math.sqrt(MILLIONS[level] * 1e6 / Math.max(1e4, innerWidth * innerHeight)) : d >= 1 ? LEVELS[level] : LEVELS[level] * d; post.quality = EXTRAS[level]; renderer.setPixelRatio(Math.min(r, Math.max(1, d))); renderer.setSize(Math.max(4, innerWidth), Math.max(4, innerHeight), false); }
/** Slower than 48 a second: draw fewer pixels. If that changes nothing it was not the drawing (a browser saving battery holds every page at 30), so the sharp picture comes back and stays. */
let tried = null, settled = false;
function watch(ms) {
  if (settled || ms > 250) return; frames.push(ms); if (frames.length < 75) return; const m = frames.sort((a, b) => a - b)[37]; frames.length = 0;
  if (tried && m > tried.m * 0.9) { level = tried.level; settled = true; return size(); }
  if (m > 21 && level < LEVELS.length - 1) { tried = { m, level }; level = Math.min(LEVELS.length - 1, level + (m > 30 ? 2 : 1)); size(); } else tried = null;
}
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); size();

/* ------------------------------------------------------------------- races */
function load(ch, seed = 0, ease = 0, pair = null) { view?.dispose(); chapter = ch; sim = race = buildRace(ch, { bikeId: ch.loan ?? save.data.bike, parts: ch.loan ? (ch.trial ? save.data.owned[ch.loan] ?? {} : {}) : save.parts, seed, ease, ...pair }); if (pair?.guest) race = Object.create(sim, { player: { value: sim.blue } }); view = new View(renderer, race, { post, lite: phone }); view.closeCam = closeCam; view.world.onThunder = () => audio.play('thunder'); talked = new Set(); ended = null; slow = 1; slowT = 0; frames.length = 0; view.update(0, 0.016); }
/** The browser may take the graphics card away when memory runs short. When it gives it back, the place is built again around the same race. */
let held = null;
canvas.addEventListener('webglcontextlost', () => { if (state !== 'load') held = state; state = 'load'; });
canvas.addEventListener('webglcontextrestored', async () => { if (!race) return; fade.textContent = 'One moment'; fade.classList.add('on'); const { mode, star, dist, camP, camL, fov } = view; view = new View(renderer, race, { post, lite: phone }); view.world.onThunder = () => audio.play('thunder'); Object.assign(view, { mode, star, dist, camP, camL, fov, first: false }); size(); await ready(); state = held ?? state; held = null; fade.classList.remove('on'); });
async function black(f, text = '') { fade.textContent = text; fade.classList.add('on'); await wait(340); f(); await ready(); await wait(60); fade.classList.remove('on'); }
/** Shaders are compiled off to the side, behind the curtain, so that nothing stops once it opens. */
async function ready() { const was = state; state = 'load'; for (const o of [view.scene]) o.traverse((x) => { if (x.isMesh) { x.userData.v = x.visible; x.visible = true; } }); try { renderer.setRenderTarget(post.target); const going = renderer.compileAsync(view.scene, view.cam); renderer.setRenderTarget(null); await going; } catch { /* it will compile when it is drawn */ } view.scene.traverse((x) => { if (x.isMesh) x.visible = x.userData.v; }); state = was; last = performance.now(); }
const line = (on) => { for (const t of chapter.talk ?? []) if (t[0] === on && !talked.has(t)) { talked.add(t); hud.radio(t[1], t[2]); return; } };

const buzz = (p) => { try { if (phone) navigator.vibrate?.(p); } catch { /* not allowed here */ } };
function events() {
  const p = race.player; for (const e of race.events) {
    const mine = e.r === p, far = e.r ? Math.abs(e.r.s - p.s) : 0, v = Math.max(0, 1 - far / 70); view.event(e);
    if (e.type === 'fans' && mine) { hud.pop('CROWD BOOST <em>+18</em>'); audio.play('coin'); }
    if (e.type === 'count') { hud.count(e.n || 'GO!'); audio.play(e.n ? 'beep' : 'go'); if (!e.n) setTimeout(() => hud.count(''), 750); }
    if (e.type === 'swing') audio.play('swing', v); if (e.type === 'hit') { audio.play(e.kind === 'club' || e.kind === 'chain' ? e.kind : 'hit', v); if (e.o === p) { hud.hurt(); buzz(45); } else if (mine) buzz(18); if (mine) slowT = Math.max(slowT, 0.045); }
    if (e.type === 'crash') { audio.play('crash', mine ? 1 : v * 0.7); if (mine) { slowT = 0.5; buzz(160); line('crash'); if (e.why === 'car') hud.pop('CRASH!'); } }
    if (e.type === 'down' && mine) { slowT = !room && view.takedown(e.o) ? 0.95 : 0.6; hud.pop(`<em>${e.o.name}</em> IS OFF!`); buzz([30, 40, 60]); line('down'); }
    if (e.type === 'near' && mine) { audio.play('near'); hud.pop('CLOSE!'); } if (e.type === 'air' && mine) hud.pop(`AIR ${e.air.toFixed(1)} s`); if (e.type === 'land' && mine) audio.play('land', Math.min(1, e.hard / 9)); if (e.type === 'scrape' && v > 0.4) audio.play('scrape', v);
    if (e.type === 'grab' && (mine || e.o.kind === 'parcel')) { audio.play(e.o.kind === 'cash' ? 'coin' : 'cash'); if (e.o.kind !== 'cash') hud.pop({ flame: '+ BOOST', heart: '+ HEALTH', parcel: `PARCEL <em>${Math.min(race.parcels, chapter.goal.grab)}/${chapter.goal.grab}</em>` }[e.o.kind]); }
    if (e.type === 'bank' && e.pay >= 50) { hud.pop(`STYLE <em>+₹${e.pay}</em>`); audio.play('cash'); } if (e.type === 'dropped' && e.pay >= 50) hud.pop('CHAIN LOST'); if (e.type === 'launch' && mine) { audio.play('rush'); buzz(30); }
    if (e.type === 'out') { hud.pop(`<em>${e.r.name.toUpperCase()}</em> IS OUT. ${e.left} LEFT`); audio.play('good'); }
    if (e.type === 'steal') { if (mine) { hud.pop(`YOU TOOK THE <em>${e.weapon.toUpperCase()}</em>`); line('steal'); } else if (e.o === p) hud.pop('THEY TOOK IT!'); } if (e.type === 'siren') line('siren'); if (e.type === 'lost') line('lost');
    if (e.type === 'over') { if (!room) ended = { ...e, wait: e.why === 'finish' ? 4.2 : 2.6 }; audio.play(e.won ? 'good' : 'bad'); hud.pop(e.won ? 'DONE!' : { busted: 'BUSTED', late: 'TOO LATE', lost: 'THEY ARE GONE', away: 'THEY GOT AWAY', out: 'YOU WERE LAST' }[e.why] ?? missed(e).toUpperCase()); }
  } race.events.length = 0; for (const t of chapter.talk ?? []) if (typeof t[0] === 'number' && !talked.has(t) && race.running && race.progress >= t[0]) line(t[0]);
  const tip = remind(race, talked); if (tip) hud.radio(...tip, true);
}

installMixer(audio,save);
renderer.debug.checkShaderErrors = !!import.meta.env?.DEV;
let last = performance.now(), rushed = false;
function frame(now) {
  requestAnimationFrame(frame); const ms = Math.max(0, now - last), real = Math.min(0.1, ms / 1000); last = now; if (!view || state === 'pause' || state === 'load' || document.hidden) return; if (state === 'race') watch(ms);
  if (state === 'race') { slowT = Math.max(0, slowT - real); slow = damp(slow, slowT > 0 ? 0.28 : 1, slowT > 0 ? 40 : 9, real); const dt = room ? room.tick(sim,real,input.read(real)) : real * slow; if(!room) race.step(dt, bot ? null : input.read(real)); events(); if (race.player.rushing && !rushed) audio.play('rush'); rushed = race.player.rushing; const back = room?.glide(sim); view.update(dt, real); back?.(); hud.update(race, real); input.ready(race.player.rush); audio.ride(race, false, view.theme); if (ended && (ended.wait -= real) < 0) { const o = ended; ended = null; finish(o); } }
  else { view.speechIndex=talk.n; view.talking = talk.on && talk.n < talk.text.length; view.update(real, real); audio.ride(race, true, view.theme); }
}

let settle = null; const finish = (o) => settle?.(o);
/** The race is shown before it is ridden. Any press goes straight to the lights. */
async function intro(ch) { const e = document.createElement('div'); e.id = 'intro'; e.innerHTML = '<div><h2></h2><p></p></div>'; e.querySelector('h2').textContent = ch.title; e.querySelector('p').textContent = `${ch.place}. ${ch.hour}.`; document.body.append(e); view.mode = 'intro'; view.introT = 0; view.shotN = -1; state = 'intro'; audio.music(view.theme.night ? 'night' : 'race'); await new Promise((ok) => { const t0 = performance.now(), go = () => { removeEventListener('keydown', key); removeEventListener('pointerdown', key); clearInterval(i); ok(); }, key = () => { if (performance.now() - t0 > 350) go(); }, i = setInterval(() => { if (view.introT > 5.2) go(); }, 30); addEventListener('keydown', key); addEventListener('pointerdown', key); }); e.classList.add('off'); setTimeout(() => e.remove(), 400); }
/** One go at a race. Resolves with how it went, or 'again' / 'garage' from the pause page. */
async function run(ch, seed, ease = 0) { load(ch, seed, ease); view.mode = 'chase'; view.first = true; if (!seed && !bot || q.has('intro')) await intro(ch); view.mode = 'chase'; state = 'race'; hud.show(true); hud.was = {}; input.show(true); audio.music(view.theme.night ? 'night' : 'race'); const out = await new Promise((ok) => { settle = ok; }); settle = null; hud.show(false); input.show(false); state = 'menu'; audio.hush(); return out; }
async function pause() { if(room) return; if (state !== 'race') return; state = 'pause'; input.show(false); audio.hush(); const c = await pages.pause(chapter.id === "endless"); if (c === 'on') { state = 'race'; input.show(true); last = performance.now(); } else settle?.(c); }
addEventListener('keydown', (e) => { audio.wake(); if (talk.on) { if (e.repeat) return; if (e.code === 'Escape') talk.skip(); else if (['Space', 'Enter', 'KeyJ'].includes(e.code)) { e.preventDefault(); talk.next(); } return; } if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyM') { save.data.sound = !audio.on; audio.set(save.data.sound); save.write(); } });
input.onPause = pause; if (phone) addEventListener('click', (e) => { if (e.target.closest?.('.go, .now, [data-go]')) input.wide(); }); addEventListener('pointerdown', () => audio.wake()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if(!bot)pause(); audio.x?.suspend(); } else audio.x?.resume(); });

async function speak(lines, title, place) { state = 'talk'; view.mode = 'talk'; view.cut = true; audio.music('talk'); await talk.run(lines, { title, place, onLine: (w) => { const r = race.riders.find((x) => x.who === w); view.dialogue(w,r,talk.text); talk.e.classList.add('closeup'); view.star = r ?? race.player; view.dist = r && r !== race.player ? 3.4 : 4.2; view.cut = true; view.orbit = (view.orbit ?? 0) + 1.7; } }); view.actor = view.speaker = null; state = 'menu'; }
/** A chapter from its first line to its last. */
async function play(i) {
  const ch = CHAPTERS[i]; let go = 0, lost = 0; await black(() => load(ch), ch.title); await speak(ch.before, ch.title, `${ch.place}. ${ch.hour}.`);
  for (;;) {
    const over = await run(ch, go++, lost); if (over === 'garage') return 'garage'; if (over === 'again') continue;
    if (!over.won) lost++; const pay = save.finish(i, over); view.mode = 'talk'; view.star = race.player; view.cut = true; audio.music('menu'); const c = await pages.result(over, pay, ch, race);
    if (c === 'again') { if (!over.won && ch.lost) await speak(ch.lost, '', ''); continue; } if (c === 'garage') return 'garage';
    await speak(ch.after, '', ''); return pay.first && i === CHAPTERS.length - 1 ? 'end' : 'garage';
  }
}
/** A race with no story: any road, and one of these rules. */
const FREE = [{ title: 'Quick race: top three', goal: { place: 3 }, length: 3600 }, { title: 'Quick race: last one riding', goal: { last: 15 }, length: 9000 }, { title: 'Quick race: show off', goal: { style: 900 }, length: 4200, ramps: 480 }, { title: 'Quick race: knock off five', goal: { downs: 5 }, length: 4200 }, { title: 'Quick race: parcels', goal: { grab: 7 }, length: 4000 }];
async function free() { const base = CHAPTERS[Math.floor(Math.random() * CHAPTERS.length)], ch = { ...base, id: 'free', seed: 1 + Math.floor(Math.random() * 9999), ...FREE[Math.floor(Math.random() * FREE.length)], field: 9, armed: 3, rivals: [], talk: [], cops: Math.random() < 0.5 ? [0.3] : [], prize: 3500 }; ch.length ??= 3600; ch.before = []; for (;;) { const over = await run(ch, 0); if (over === 'garage') return; if (over === 'again') continue; const pay = save.finish(-1, over, ch); view.mode = 'talk'; view.star = race.player; view.cut = true; if (await pages.result(over, pay, ch, race) !== 'again') return; } }

async function endless() {
  const D = save.data;
  let bike = BIKES.findIndex(b=>b.id===(D.loan ?? D.bike));
  if (bike<0) bike=0;
  for (;;) {
    const leg=D.leg ?? 0, roads=[route(leg),route(leg,1)];
    const loan=BIKES[bike].id;
    state='menu';
    await black(()=> {
      load({...roads[0],loan,field:0,rivals:[],traffic:0,cops:[]});
      view.mode='talk'; view.showroom=true; view.orbit=2.12; view.cut=true;
    }, 'Endless Ride');
    const next=await pages.routes(leg,roads,bike);
    if (next==='exit') return;
    if (next==='prev' || next==='next') {
      bike=(bike+(next==='next'?1:-1)+BIKES.length)%BIKES.length;
      continue;
    }
    D.loan=loan; save.write();
    const ch={...roads[Number(next)],loan};
    await black(()=>load(ch),ch.title);
    await speak(ch.before,ch.title,ch.place);
    let losses=0;
    for (;;) {
      const over=await run(ch,0,losses);
      if(over==='garage') return;
      if(over==='again') continue;
      if(over.won) D.leg=leg+1;
      else losses++;
      const pay=save.finish(-1,over,ch);
      view.mode='talk'; view.star=race.player; view.cut=true;
      const action=await pages.dispatch(over,ch,pay);
      if(action==='exit') return;
      if(action!=='again') break;
    }
  }
}

async function garage(tab) {
  let selected=save.data.bike, relay=false;
  function show(id) {
    const own=save.data.owned[id];
    if (view.showroom && race.player.bike.id===id) {
      Object.assign(race.player.bike,{paint:own?.paint??BIKES.find(b=>b.id===id).paint,wear:own?.wear??0});
      return;
    }
    load({...CHAPTERS[0],field:0,rivals:[],traffic:0,cops:[],loan:id,trial:true,length:1250});
    view.mode='talk'; view.showroom=true; view.orbit=2.09; view.cut=true;
  }
  for (;;) {
    state='menu'; audio.music('menu');
    show(selected);
    const choice=await workshop(pages,save,show,tab,selected,relay);
    selected=choice.selected; relay=choice.action==='preview';
    if(choice.action==='exit') return;
    if(choice.action==='play'){
      if(await play(choice.index)==='end') await pages.end(save);
      selected=save.data.bike; tab='Campaign'; continue;
    }
    const preview=choice.action==='preview';
    tab=preview?'Campaign':'Test rides';
    const ch={...CHAPTERS[choice.index],loan:selected,trial:true};
    if(preview) {
      await black(()=>load(ch),ch.title);
      await speak(ch.before,ch.title,ch.place);
    } else Object.assign(ch,{title:'Test ride · '+ch.place,goal:{place:3},rivals:[],talk:[],field:7,ramps:510,pace:46});
    for(;;){
      const out=await run(ch,0);
      if(out==='garage') break;
      if(out==='again') continue;
      if(preview&&out.won) await speak(ch.after,'',ch.place);
      view.mode='talk';view.cut=true;
      if(await pages.trial(out)!=='again') break;
    }
  }
}

let warm = false;
let closeCam = false;
window.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyC' || event.repeat || !view) return;
  closeCam = !closeCam;
  view.closeCam = closeCam;
});
async function stage(n,label){
  const boot=document.getElementById('boot');
  boot.querySelector('#step').textContent=label;
  boot.querySelector('#stage').textContent=n+' / 5';
  boot.querySelector('i').style.transform='scaleX('+((n-1)/5)+')';
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
}
async function finishBoot(){
  await stage(5,'Preparing graphics');
  await ready();
  view.update(0.016,0.016);
  fade.classList.remove('on');
  const boot=document.getElementById('boot');
  boot.querySelector('i').style.transform='scaleX(1)';
  boot.querySelector('#step').textContent='Ready';
  boot.style.pointerEvents='none';
  boot.animate([{opacity:1},{opacity:0}],{duration:260}).finished.then(()=>boot.remove());
}
/** A whole number from 0 to `most`, whatever the other machine sent. */
const whole=(n,most)=>Math.max(0,Math.min(most,Math.floor(Number(n)||0)));
const losses={}; let tries=0;
async function main() {
  let createRoom=/^#host(-[A-HJ-NP-Z2-9]{8})?$/.test(location.hash);
  // An invite link is the game's address with # and the room code.
  let invite=/^#([A-HJ-NP-Z2-9]{8})$/i.exec(location.hash)?.[1].toUpperCase();
  preloadSound(save.data.bike);
  await stage(2,'Preparing riders');riders();
  await stage(3,'Gathering spectators');crowd();
  await stage(4,'Building the route');
  requestAnimationFrame(frame); const only = q.get('chapter'); if (only !== null) { save.store = null; load(CHAPTERS[+only]); await finishBoot(); for (;;) await run(CHAPTERS[+only], 0); }
  for (;;) {
    load(CHAPTERS[Math.min(save.data.chapter, CHAPTERS.length - 1)]); view.mode = 'talk'; view.star = null; state = 'menu'; if (!warm) { await finishBoot(); warm = true; } fade.classList.remove('on'); audio.music('menu'); const c = createRoom || invite ? "room" : await pages.title(save); audio.wake(); audio.music('menu');
    if(c==='room'){
      room=openRoom({
        voice: active=>audio.voice(active),
        chapters: ()=>({titles:CHAPTERS.map(ch=>ch.title),at:Math.min(save.data.chapter,CHAPTERS.length-1)}),
        /** The host's choice, as plain data for both machines. */
        plan(mode,index){
          if(mode==='duel') return {mode};
          const lost=losses[index]??0;
          return {mode,index,ease:lost,seed:tries++,bike:save.data.bike,parts:save.parts};
        },
        async prepare(plan,guest){
          if(phone && level<2){ level=2; size(); }   // calls and a race share a phone's processor
          if(plan.mode==='duel') load({...CHAPTERS[0],duel:true,guest,loan:'bolt',title:'Ocean Drive',length:1600,goal:{place:1},field:0,rivals:[],talk:[]});
          else {
            const ch=CHAPTERS[whole(plan.index,CHAPTERS.length-1)], bikeId=BIKES.find(b=>b.id===plan.bike)?.id??'bolt';
            const parts=Object.fromEntries(Object.keys(PARTS).map(k=>[k,whole(plan.parts?.[k],PARTS[k].price.length)]));
            load(ch,whole(plan.seed,1e6),whole(plan.ease,4),{together:true,guest,bikeId,parts});
            fade.classList.remove('on');
            await speak(ch.before,ch.title,`${ch.place}. ${ch.hour}.`);
          }
          if(!room) return;
          view.mode='chase'; view.first=true; await ready();
        },
        /** Closing words and the reward. Resolves with a line for the lobby. */
        async finish(plan,raw){
          const index=whole(plan.index,CHAPTERS.length-1), ch=CHAPTERS[index], n=k=>Math.max(0,Math.min(1e6,Number(raw?.[k])||0));
          const over={won:!!raw?.won,why:raw?.why,place:n('place'),time:n('time'),downs:n('downs'),falls:race.player.falls,style:n('style'),loot:n('loot'),goals:race.goalNow()};
          losses[index]=over.won?0:(losses[index]??0)+1;
          const pay=save.finish(index,over);
          await speak(over.won?ch.after:ch.lost??[],over.won?'Chapter complete':'Not this time','');
          const why={busted:'Busted by the police.',late:'Too late.',lost:'You lost them.',away:'They got away.',out:'You were last.'}[over.why]??missed(over)+'.';
          return over.won?`${ch.title}: done! You each earned ₹${Math.round(pay.total).toLocaleString('en-IN')}.`:`${ch.title}: ${why} Try it again?`;
        },
        start(){
          state='race'; last=performance.now(); hud.show(true); hud.was={}; input.show(true); audio.music(view.theme.night?'night':'race');
        },
        stop(){
          if(talk.on) talk.skip();
          state='menu'; ended=null; hud.count(''); hud.show(false); input.show(false); audio.hush(); audio.music('menu');
        }
      });
      if(invite){
        room.invite(invite); invite=null;
        history.replaceState(null,'',location.href.split('#')[0]);
      }
      if(createRoom){
        createRoom=false;
        const address=location.href.split('#')[0];
        document.querySelector('#duel #create').click(); history.replaceState(null,'',address);
      }
      await room.closed; room=null; continue;
    }
    if (c === 'endless') { await endless(); continue; }
    if (c === 'new') { if (await pages.sure() !== 'yes') continue; save.reset(); } if (c === 'free') { await black(() => {}, 'Quick race'); await free(); continue; } if (c === 'play' && save.data.chapter === 0) await play(0);
    await garage(c==='garage'?'Bikes':'Campaign');
  }
}
window.__bike = { post,  get race() { return race; }, get view() { return view; }, get state() { return state; }, get level() { return level; }, renderer, save }; main().catch(error=>{window.bootError();console.error(error);});
