import { BIKES, PARTS } from './sim/bikes.js';
import { CHAPTERS } from './story/chapters.js';
/** Crossing the line in the first three is worth something even when the rest was not done. */
export const PLACED = [1000, 600, 300];
/** What is kept between visits. `store`: anything like localStorage. */
const KEY = 'bike-rush.1', FRESH = () => ({ chapter: 0, cash: 0, bike: 'bolt', owned: { bolt: {} }, best: {}, sound: true, shadows: true });
export class Save {
  constructor(store) { if (store === undefined) try { store = globalThis.localStorage; } catch { store = null; } /* some frames forbid it */ this.store = store; this.data = FRESH(); try { const d = JSON.parse(store?.getItem(KEY) ?? 'null'); if (d && d.owned?.bolt) Object.assign(this.data, d); } catch { /* a broken save is a new game */ } if (!this.data.owned[this.data.bike]) this.data.bike = 'bolt'; }
  write() { try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window: play on */ } }
  reset() { this.data = { ...FRESH(), sound: this.data.sound }; this.write(); }
  get parts() { return this.data.owned[this.data.bike]; }
  buyBike(id) { const b = BIKES.find((x) => x.id === id), D = this.data; if (!b) return false; if (!D.owned[id]) { if (D.cash < b.price) return false; D.cash -= b.price; D.owned[id] = {}; } D.bike = id; this.write(); return true; }
  buyPart(id) { const have = this.parts[id] ?? 0, price = PARTS[id]?.price[have]; if (price === undefined || this.data.cash < price) return false; this.data.cash -= price; this.parts[id] = have + 1; this.write(); return true; }
  /** A race is over: the money, and the next chapter if this was the one you were on. */
  finish(index, over, ch = CHAPTERS[index]) { const D = this.data, first = over.won && index === D.chapter, purse = over.won ? Math.round(ch.prize * (first ? 1 : 0.35)) : 0, placed = !over.won && over.why === 'finish' ? PLACED[over.place - 1] ?? 0 : 0, fights = over.downs * 150, style = over.style ?? 0, loot = over.loot ?? 0, total = purse + placed + fights + style + loot; D.cash += total; if (first) D.chapter = index + 1; if (over.won) D.best[ch.id] = Math.min(D.best[ch.id] ?? 1e9, over.time); this.write(); return { purse, placed, fights, style, loot, total, first }; }
}
