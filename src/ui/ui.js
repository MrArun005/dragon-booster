import { portrait } from './portrait.js';
import { CAST } from '../story/cast.js';
import { CHAPTERS } from '../story/chapters.js';
import { BIKES } from '../sim/bikes.js';
import { clamp } from '../core/math.js';
import { CHAIN, times } from '../sim/fun.js';

const el = (tag, id, html = '') => { const e = document.createElement(tag); if (id) e.id = id; e.innerHTML = html; document.body.append(e); return e; }, $ = (q, e = document) => e.querySelector(q);
export const money = (n) => '₹' + Math.round(n).toLocaleString('en-IN'), clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const ORD = (n) => (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'), WEAPON = { club: 'CLUB', chain: 'CHAIN' };

/** In one line, why a race that was finished was not won. */
export const missed = (over) => { const L = over.goals.filter((g) => !g.ok && g.miss), first = over.goals.some((g) => g.ok) ? ', but ' : ': '; return `${over.place}${ORD(over.place)} place${L.length ? first + L.map((g) => g.miss).join(', ') : ''}`; };

/** What is on the glass during a race. Text is only touched when it changes. */
export class Hud {
  constructor() {
    this.vig = el('div', 'vig'); this.e = el('div', 'hud', '<div id="place"><b></b><sup></sup><small></small></div><div id="goals"></div><div id="way"></div><div id="me"><label></label><div class="bar"><i></i></div></div><div id="foe"><label></label><div class="bar"><i></i></div></div><div id="speed"><b>0</b><span>km/h</span><label>DRAGON BOOST</label><div class="bar" id="rush"><i></i></div></div><div id="combo"><b></b><span></span><i></i></div><div id="pop"></div><div id="count"></div><div id="bust" class="hide">GET UP! THEY ARE ON YOU</div><div id="radio"></div>'); this.was = {}; this.queue = []; this.show(false);
  }
  show(on) { this.e.classList.toggle('hide', !on); if (!on) { this.queue = []; $('#radio').classList.remove('on'); this.left = 0; $('#pop').innerHTML = ''; $('#count').textContent = ''; this.vig.className = ''; } }
  #set(k, v, f) { if (this.was[k] !== v) { this.was[k] = v; f(v); } }
  pop(html) { const d = document.createElement('div'); d.innerHTML = html; $('#pop').append(d); while ($('#pop').children.length > 2) $('#pop').firstChild.remove(); setTimeout(() => d.remove(), 1250); }
  count(t) { $('#count').textContent = t; }
  /** `now`: it matters more than what is waiting to be said, or being said. */
  radio(who, text, now) { if (now) { this.queue.unshift([who, text]); this.left = Math.min(this.left ?? 0, 0); } else if (this.queue.length < 3) this.queue.push([who, text]); }
  hurt() { this.vig.classList.add('hurt'); setTimeout(() => this.vig.classList.remove('hurt'), 90); }
  update(race, dt) {
    const p = race.player, S = this.#set.bind(this); if ((this.left = (this.left ?? 0) - dt) < -0.35 && this.queue.length) { const [w, t] = this.queue.shift(), c = CAST[w], r = $('#radio'); r.innerHTML = `${portrait(c)}<div><b>${c.name}</b><p>${t}</p></div>`; r.className = 'on talking'; this.left = 1.7 + t.length * 0.047; } else if (this.left <= 0) $('#radio').className = '';
    S('place', p.place, (v) => { $('#place b').textContent = v; $('#place sup').textContent = ORD(v); }); S('of', race.order.length, (v) => { $('#place small').textContent = '/ ' + v; }); S('goal', race.goalNow().map((g) => `<div class="${g.ok ? 'ok' : ''}">${g.text}</div>`).join(''), (v) => { $('#goals').innerHTML = v; });
    S('v', Math.round(p.v * 3.6), (v) => { $('#speed b').textContent = v; }); S('rush', Math.round(p.rush), (v) => { $('#rush i').style.transform = `scaleX(${v / 100})`; $('#rush').classList.toggle('full', v > 98); }); S('hp', Math.round(clamp(p.hp / p.max, 0, 1) * 50) / 50, (v) => { $('#me .bar i').style.transform = `scaleX(${v})`; $('#me').classList.toggle('low', v < 0.35); }); S('arm', p.weapon, (v) => { $('#me label').textContent = v ? `${WEAPON[v]} IN HAND` : 'YOU'; });
    let near = null, d = 16; for (const r of race.riders) if (r !== p && r.state === 'ride' && Math.abs(r.s - p.s) < d) { d = Math.abs(r.s - p.s); near = r; } S('foe', near?.name ?? '', (v) => { $('#foe').classList.toggle('on', !!v); if (v) $('#foe label').textContent = v + (near.weapon ? ' · ' + WEAPON[near.weapon] : ''); }); if (near) S('fhp', Math.round(clamp(near.hp / near.max, 0, 1) * 40) / 40, (v) => { $('#foe .bar i').style.transform = `scaleX(${v})`; });
    const w = $('#way'), T = race.track; while (w.children.length < race.riders.length) w.append(document.createElement('i')); race.riders.forEach((r, i) => { const x = w.children[i]; x.className = r === p ? 'me' : r.cop ? (r.state === 'out' ? 'hide' : 'cop') : r.name === race.goal.beat || r.name === race.goal.chase || r.name === race.goal.target ? 'key' : ''; x.style.left = clamp((r.s - T.start) / T.length, 0, 1) * 100 + '%'; });
    const c = race.combo, on = c.n > 1; S('chain', on, (v) => $('#combo').classList.toggle('on', v)); if (on) { S('chainN', c.n, (v) => { const b = $('#combo b'); b.textContent = `×${times(v).toFixed(2).replace(/\.?0+$/, '')}`; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }); S('chainP', race.chain, (v) => { $('#combo span').textContent = money(v); }); S('chainT', Math.round(c.t / CHAIN * 40) / 40, (v) => { $('#combo i').style.transform = `scaleX(${clamp(v, 0, 1)})`; }); }
    S('bust', race.bust > 0.25, (v) => $('#bust').classList.toggle('hide', !v)); S('boost', p.rushing, (v) => this.vig.classList.toggle('rush', v));
  }
}

/** People talking between races: a press shows the whole line, the next one goes on. */
export class Talk {
  constructor(audio) { this.audio = audio; this.e = el('div', 'talk', `<div class="where"><h2></h2><p></p></div><div class="say"><div class="who"></div><div class="box"><b></b><p></p></div></div><div class="hint">${matchMedia('(pointer: coarse)').matches || document.documentElement.classList.contains('touch') ? 'Tap: next' : 'Space or click: next &nbsp;·&nbsp; Esc:'} <button>Skip</button></div>`); this.e.classList.add('hide'); $('.hint button', this.e).addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.skip(); }); this.e.addEventListener('pointerdown', () => this.next()); }
  get on() { return !!this.lines; }
  run(lines, { title = '', place = '', onLine } = {}) { $('.where h2', this.e).textContent = title; $('.where p', this.e).textContent = place; this.onLine = onLine; this.e.classList.remove('hide'); this.i = -1; this.lines = lines; return new Promise((ok) => { this.ok = ok; this.#line(); }); }
  #line() { if (++this.i >= this.lines.length) return this.skip(); const [w, t] = this.lines[this.i], c = CAST[w]; $('.who', this.e).innerHTML = portrait(c); $('.box b', this.e).textContent = c.full ?? c.name; $('.box b', this.e).style.color = ''; this.text = t; this.n = 0; $('.say', this.e).classList.add('talking'); this.onLine?.(w); clearInterval(this.timer); this.timer = setInterval(() => { this.n += 2; this.#draw(); }, 32); }
  #draw() { const p = $('.box p', this.e); p.textContent = this.text.slice(0, this.n); if (this.n >= this.text.length) { clearInterval(this.timer); $('.say', this.e).classList.remove('talking'); } }
  next() { if (!this.on) return; if (this.n < this.text.length) { this.n = 1e4; this.#draw(); } else { this.audio.play('ui'); this.#line(); } }
  skip() { if (!this.on) return; clearInterval(this.timer); this.lines = null; this.e.classList.add('hide'); this.ok(); }
}

/** Title, garage, pause and results: one page at a time. Resolves with what was chosen. */
export class Pages {
  constructor(audio) { this.audio = audio; this.e = el('div', '', ''); this.e.className = 'page hide'; }
  #ask(html, wire) { this.e.innerHTML = html; this.e.scrollTop = 0; this.e.classList.remove('hide'); return new Promise((ok) => { this.done = (v) => { this.e.classList.add('hide'); this.done = null; this.audio.play('ui'); ok(v); }; for (const b of this.e.querySelectorAll('[data-go]')) b.addEventListener('click', () => { this.audio.wake(); this.done?.(b.dataset.go); }); wire?.(); this.e.querySelector('.go, .now')?.focus({ preventScroll: true }); }); }
  title(save) { const D = save.data, on = D.chapter > 0; return this.#ask(`<h1>DRAGON<br>BOOSTER</h1><div class="band"></div><p class="lede">Your brother rode the Night Mile and never came home. His bike did.</p><button class="go" data-go="play">${on ? 'Carry on' : 'Start the story'}</button><button class="go road" data-go="room">Multiplayer</button><button class="go alt" data-go="free">Quick race</button><button class="go road" data-go="endless">Endless Ride</button><button class="go alt" data-go="garage">Garage</button><button class="go alt" data-mixer>Sound mix</button>${on ? '<button class="go alt" data-go="new">Start again</button>' : ''}${document.documentElement.classList.contains('touch') ? '<div class="keys"><b>Left thumb</b><span>slide to steer</span><b>HIT · KICK</b><span>whoever is beside you</span><b>BOOST</b><span>dragon fire: hold it when it glows</span><b>BRAKE</b><span>the throttle is always open</span></div>' : `<div class="keys"><b>W S or ↑ ↓</b><span>throttle, brake</span><b>A D or ← →</b><span>steer</span><b>J or Space</b><span>punch, or swing what you hold</span><b>K</b><span>kick</span><b>Shift</b><span>dragon boost</span><b>C · P · M</b><span>camera · pause · sound</span></div>`}`); }
  routes(leg, roads, index) {
    const b=BIKES[index];
    return this.#ask(`<section class="dispatch"><div class="kicker">ENDLESS RIDE &nbsp; / &nbsp; LEG ${leg+1}</div>
      <h2>${roads[0].title}</h2><div class="band"></div>
      <p class="lede">${roads[0].before[0][1]}</p>
      <h3>Choose a loaner</h3>
      <div class="loan"><button aria-label="Previous bike" data-go="prev">‹</button>
      <div><strong>${b.name}</strong><small>${Math.round(b.top*3.6)} km/h &nbsp; · &nbsp; ${b.tough} HP</small></div>
      <button aria-label="Next bike" data-go="next">›</button></div>
      <h3>Pick a route</h3>
      ${roads.map((r,i)=>`<button class="go route ${i?'alt':''}" data-go="${i}">${r.place}<small>${r.hour} · ${(r.length/1000).toFixed(1)} km · ${r.task}</small></button>`).join('')}
      <button class="go alt" data-go="exit">Main menu</button></section>`);
  }
  dispatch(over,ch,pay) {
    return this.#ask(`<h2>${over.won?'Dispatch complete':'Try another run'}</h2><div class="band"></div>
      <p class="lede">${over.won?ch.report:over.why==='finish'?missed(over):'The ride ended early. '+ch.task+'.'}</p>
      <h3>Earned ${money(pay.total)}</h3>
      ${over.won?'':'<button class="go" data-go="again">Retry</button>'}
      <button class="go" data-go="routes">${over.won?'Next leg':'Change route'}</button>
      <button class="go alt" data-go="exit">Main menu</button>`);
  }
  sure() { return this.#ask('<h2>Start the story again?</h2><p class="lede">Your bikes, money and chapters will be gone.</p><button class="go alt" data-go="no">Keep them</button><button class="go" data-go="yes">Start again</button>'); }
  result(over, pay, ch, race) { const why = { busted: 'Busted', late: 'Too late', lost: 'Lost them', away: 'They got away', out: 'You were last', finish: missed(over) }[over.why]; return this.#ask(`<h2>${over.won ? 'Done!' : why}</h2><div class="band"></div><ul class="asked">${over.goals.map((g) => `<li class="${g.ok ? 'ok' : 'no'}"><i role="img" aria-label="${g.ok ? 'Done' : 'Missed'}">${g.ok ? '✓' : '✕'}</i>${g.text}</li>`).join('')}</ul>${over.falls?'<p class="lede">Paint scratched. Garage → Workshop → Free repair. Health resets automatically.</p>':''}<div class="sum"><span>Place</span><b>${over.place} of ${race.order.length}</b><span>Time</span><b>${clock(Math.max(0, over.time))}</b><span>Riders knocked off</span><b>${over.downs}</b>${pay.purse ? `<span>Prize</span><b>${money(pay.purse)}</b>` : ''}${pay.placed ? `<span>For ${over.place}${ORD(over.place)} place</span><b>${money(pay.placed)}</b>` : ''}${pay.fights ? `<span>Fighting money</span><b>${money(pay.fights)}</b>` : ''}${pay.style ? `<span>Style</span><b>${money(pay.style)}</b>` : ''}${pay.loot ? `<span>Picked up</span><b>${money(pay.loot)}</b>` : ''}<span>Yours</span><b class="cash">${money(pay.total)}</b></div><button class="go" data-go="${over.won ? 'on' : 'again'}">${over.won ? 'Carry on' : 'Try again'}</button><button class="go alt" data-go="${over.won ? 'again' : 'garage'}">${over.won ? 'Ride it again' : 'Garage'}</button>`); }
  trial(over) {
    return this.#ask(`<h2>${over.won?'Ride complete':'Run finished'}</h2><div class="band"></div><p class="lede">${over.won?'You met the objective.':missed(over)} Free ride · No wear or campaign changes.</p><button class="go" data-go="again">Ride again</button><button class="go alt" data-go="garage">Garage</button>`);
  }
  pause(endless=false) { return this.#ask('<h2>Paused</h2><div class="band"></div><button class="go" data-go="on">Keep riding</button><button class="go alt" data-mixer>Sound mix</button><button class="go alt" data-go="again">Restart</button><button class="go alt" data-go="garage">'+(endless?'Main menu':'Garage')+'</button>'); }
  end(save) { return this.#ask(`<h2>The road is yours</h2><div class="band"></div><p class="lede">The relay is over. Bash has handed the keys to a new generation. Every chapter is open to ride again, and Quick race has a new rule every time.</p><p class="cash" style="margin-top:14px">${money(save.data.cash)}</p><button class="go" data-go="garage">Garage</button>`); }
}
