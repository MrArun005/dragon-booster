/** Keys, a gamepad and thumbs, made into one set of controls. Punch and kick are presses, the rest is held. */
const KEYS = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'rush', ShiftRight: 'rush' }, HIT = { KeyJ: 'punch', Space: 'punch', KeyK: 'kick', KeyX: 'kick' };
const PADS = [['punch', 'HIT'], ['kick', 'KICK'], ['rush', 'BOOST'], ['brake', 'BRAKE']];
export class Input {
  constructor() {
    this.held = {}; this.edge = {}; this.steer = 0; this.pad = {}; this.active = false; this.touch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'); this.thumb = null;
    addEventListener('keydown', (e) => { if (this.active && (KEYS[e.code] || HIT[e.code])) e.preventDefault(); if (KEYS[e.code]) this.held[KEYS[e.code]] = 1; if (HIT[e.code] && !e.repeat) this.edge[HIT[e.code]] = true; }); addEventListener('keyup', (e) => { if (KEYS[e.code]) this.held[KEYS[e.code]] = 0; }); addEventListener('blur', () => { this.held = {}; this.#lift(); });
    if (this.touch) { this.#thumbs(); const e = document.createElement('div'); e.id = 'sideways'; e.innerHTML = '<i></i>Turn your phone sideways: bigger view'; document.body.append(e); document.documentElement.classList.add('resting'); }
  }
  /** The left half steers: put a thumb down anywhere and slide it, a little for a little. The right thumb fights. The throttle is always open. */
  #thumbs() {
    document.documentElement.classList.add('touch'); const w = this.pads = document.createElement('div'); w.id = 'pads'; w.className = 'hide'; w.innerHTML = `<div id="steer"><div id="rail"><i></i></div></div>${PADS.map(([k, t]) => `<button data-k="${k}" tabindex="-1">${t}</button>`).join('')}<button id="hold" aria-label="Pause"><i></i><i></i></button>`; document.body.append(w);
    const zone = w.querySelector('#steer'), rail = this.rail = w.querySelector('#rail'), REACH = 58;
    zone.addEventListener('pointerdown', (e) => { if (this.thumb) return; e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } const half = rail.offsetWidth / 2, x = Math.max(half + 8, e.clientX), Y = zone.getBoundingClientRect().top; this.thumb = { id: e.pointerId, x0: e.clientX, x: 0 }; rail.style.cssText = `left:${x - half}px;top:${Math.min(innerHeight - 40, e.clientY) - rail.offsetHeight / 2 - Y}px;bottom:auto`; rail.classList.add('on'); });
    zone.addEventListener('pointermove', (e) => { const t = this.thumb; if (t?.id !== e.pointerId) return; let d = e.clientX - t.x0; if (Math.abs(d) > REACH) { t.x0 += d - Math.sign(d) * REACH; d = Math.sign(d) * REACH; } /* the middle follows, so turning back is felt at once */ const k = d / REACH; t.x = Math.abs(k) < 0.07 ? 0 : Math.sign(k) * Math.abs(k) ** 1.25; rail.firstChild.style.transform = `translateX(${d}px)`; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, (e) => { if (this.thumb?.id === e.pointerId) this.#lift(); });
    for (const b of w.querySelectorAll('[data-k]')) { const k = b.dataset.k, tap = k === 'punch' || k === 'kick', on = (v) => (e) => { e.preventDefault(); b.classList.toggle('on', v); if (!tap) this.held[k] = v ? 1 : 0; else if (v) this.edge[k] = true; }; b.addEventListener('pointerdown', on(true)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, on(false)); }
    w.querySelector('#hold').addEventListener('click', () => this.onPause?.()); addEventListener('contextmenu', (e) => e.preventDefault()); /* Safari pinches and double-taps to zoom unless told not to */ for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  }
  #lift() { this.thumb = null; if (this.rail) { this.rail.style.cssText = ''; this.rail.classList.remove('on'); this.rail.firstChild.style.transform = ''; } }
  show(on) { document.documentElement.classList.toggle('resting', !on); this.active = on; this.edge = {}; if (!on) { this.held = {}; this.#lift(); for (const b of this.pads?.querySelectorAll('.on') ?? []) b.classList.remove('on'); } this.pads?.classList.toggle('hide', !on); }
  /** On a phone, fill the screen and turn it sideways where the browser lets us. Only works from a tap. */
  async wide() { if (!this.touch || document.fullscreenElement) return; try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* it plays in any shape */ } }
  /** The Rush button glows when there is something to spend. */
  ready(rush) { const on = rush > 25; if (this.pads && on !== this.lit) { this.lit = on; this.pads.querySelector('[data-k=rush]').classList.toggle('lit', on); } }
  read(dt) {
    const H = this.held, g = navigator.getGamepads?.()[0]; let x = (H.right ? 1 : 0) - (H.left ? 1 : 0), gas = H.gas || (this.touch && !H.brake) ? 1 : 0, brake = H.brake ? 1 : 0, rush = !!H.rush; if (this.thumb) x = this.thumb.x;
    if (g) { const b = (i) => g.buttons[i]?.value ?? 0; if (Math.abs(g.axes[0]) > 0.14) x = g.axes[0]; gas = Math.max(gas, b(7), b(0)); brake = Math.max(brake, b(6)); rush ||= b(5) > 0.5; for (const [i, k] of [[2, 'punch'], [1, 'kick']]) { if (b(i) > 0.5 && !this.pad[i]) this.edge[k] = true; this.pad[i] = b(i) > 0.5; } }
    const rate = this.thumb ? 14 : x === 0 || x * this.steer < 0 ? 9 : 5.5; this.steer += Math.max(-rate * dt, Math.min(rate * dt, x - this.steer)); const out = { steer: this.steer, gas, brake, rush, punch: !!this.edge.punch, kick: !!this.edge.kick }; this.edge = {}; return out;
  }
}
