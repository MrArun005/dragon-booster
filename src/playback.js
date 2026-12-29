// The guest's view of a race that the host decides. Steps arrive in clumps over
// a mobile network; they are played at an even pace a moment behind, and the
// picture is carried forward by the bit of time that no whole step covers yet.
const LEAST = 0.05, MOST = 0.2, BEYOND = 0.12;
export class Playback {
  constructor() {
    this.queue = [];
    this.queued = this.left = 0;
    this.target = LEAST;
    this.playing = false;
  }
  push(step) {
    this.queue.push(step);
    this.queued += step.dt;
  }
  /** Moves on by about `real` seconds. Returns the race time that was shown. */
  advance(real, apply) {
    const ahead = this.queued - this.left;
    if (!this.playing) {
      if (ahead < this.target) return 0;
      this.playing = true;
    }
    const speed = ahead > 0.5 ? 4 : Math.max(0.9, Math.min(1.25, 1 + (ahead - this.target) * 1.5));
    const shown = Math.max(0, Math.min(real * speed, ahead + BEYOND));
    this.left += shown;
    while (this.queue.length && this.queue[0].dt <= this.left) {
      const step = this.queue.shift();
      this.queued -= step.dt;
      this.left -= step.dt;
      apply(step);
    }
    if (!this.queue.length) this.queued = 0;
    // Wait a little longer on a network that keeps running dry.
    this.target = this.left - this.queued > 0.03
      ? Math.min(MOST, this.target + real * 0.6)
      : Math.max(LEAST, this.target - real * 0.004);
    return shown;
  }
}
/** Shows everybody `t` seconds further on. Call the answer to put them back. */
export function glide(race, t) {
  if (!(t > 0) || !race.running) return () => {};
  const was = [];
  for (const r of race.riders) {
    was.push([r, r.s, r.d]);
    if (r.state === "ride") {
      r.s += r.v * Math.cos(r.psi) * t;
      r.d += (r.v * Math.sin(r.psi) + r.push) * t;
    } else if (r.state === "fall") r.s += r.v * t;
  }
  for (const c of race.cars) {
    was.push([c, c.s, c.d]);
    c.s += c.v * c.dir * t;
  }
  return () => {
    for (const [o, s, d] of was) {
      o.s = s;
      o.d = d;
    }
  };
}
