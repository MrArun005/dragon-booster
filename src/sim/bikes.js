/** What you can ride. top: m/s, pull: m/s2 off the line, grip: how hard it turns, tough: health. */
export const BIKES = [
  { id: 'bolt', name: "Dev's Bolt 350", top: 55, pull: 12, grip: 1, tough: 100, price: 0, paint: 0xb3261a, about: 'Twenty years old and still angry.' },
  { id: 'kestrel', name: 'Kestrel 500', top: 60, pull: 13.5, grip: 1.12, tough: 100, price: 9000, paint: 0x1c62cc, about: 'Light. Turns before you ask it to.' },
  { id: 'marut', name: 'Marut 750', top: 65, pull: 15, grip: 1.06, tough: 125, price: 22000, paint: 0x4a515b, about: 'Heavy enough to win an argument.' },
  { id: 'tandav', name: 'Tandav 1000', top: 71, pull: 17.5, grip: 1.16, tough: 115, price: 45000, paint: 0x5a1fb0, about: 'Do not sneeze on the throttle.' },
];
export const PARTS = {
  engine: { name: 'Engine', says: '+3% top speed, +5% pull', price: [1500, 3500, 7000] },
  tyres: { name: 'Tyres', says: '+6% grip', price: [1000, 2500, 5000] },
  armour: { name: 'Leathers', says: '+15 health', price: [1000, 2500, 5000] },
};
/** The numbers of a bike with its parts on. */
export function tuned(bike, parts = {}) {
  const e = parts.engine ?? 0, t = parts.tyres ?? 0, a = parts.armour ?? 0;
  return { ...bike, top: bike.top * (1 + 0.03 * e), pull: bike.pull * (1 + 0.05 * e), grip: bike.grip * (1 + 0.06 * t), tough: bike.tough + 15 * a };
}
