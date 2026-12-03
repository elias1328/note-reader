// Pure timing/pitch judge. No DOM, no audio: fully testable with fake input.
// Times are in ms on one shared clock (the note times from toTimedNotes, shifted by the run start).

export const TIMING_VALUE = { perfect: 1, great: 0.8, good: 0.5 };

export class Judge {
  /**
   * @param notes  [{id, t, durMs, midi, hold}] sorted by t
   * @param opts   {windows:{perfect,great,good}, anyKey:boolean, holdRatio:number}
   */
  constructor(notes, opts) {
    this.notes = notes;
    this.w = opts.windows;
    this.anyKey = !!opts.anyKey;
    this.holdRatio = opts.holdRatio ?? 0.8;
    this.results = notes.map(() => null);
    this.held = new Map();      // midi -> note index being held
    this.lastWrong = null;      // {idx, t} for correction detection
    this.first = 0;             // first index that may still be unjudged
  }

  matches(n, midi) { return this.anyKey || n.midi === midi; }

  /** A key was pressed. Returns a judgement event. */
  noteOn(midi, t) {
    const good = this.w.good;
    let best = -1, bestWrong = -1;
    for (let i = this.first; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t - t > good) break;
      if (this.results[i] || Math.abs(t - n.t) > good) continue;
      if (this.matches(n, midi)) { if (best < 0 || Math.abs(t - n.t) < Math.abs(t - this.notes[best].t)) best = i; }
      else if (bestWrong < 0 || Math.abs(t - n.t) < Math.abs(t - this.notes[bestWrong].t)) bestWrong = i;
    }
    if (best >= 0) {
      // a wrong-pitch candidate that is clearly earlier must not be skipped: judge it as missed later
      const n = this.notes[best], delta = t - n.t, ad = Math.abs(delta);
      const timing = ad <= this.w.perfect ? 'perfect' : ad <= this.w.great ? 'great' : 'good';
      const r = { kind: 'hit', timing, delta, played: midi, short: false, t };
      this.results[best] = r;
      if (n.hold) this.held.set(midi, best);
      return { ...r, index: best };
    }
    if (bestWrong >= 0) {
      const r = { kind: 'wrong', played: midi, delta: t - this.notes[bestWrong].t, t };
      this.results[bestWrong] = r;
      this.lastWrong = { idx: bestWrong, t };
      return { ...r, index: bestWrong };
    }
    // the right key played just after a wrong one: no credit and no extra penalty
    const lw = this.lastWrong;
    if (lw && t - lw.t < 500 && this.matches(this.notes[lw.idx], midi)) return { kind: 'correction', index: lw.idx, played: midi, t };
    return { kind: 'stray', played: midi, t };
  }

  /** A key was released. Returns a 'short' event if a long note was let go too early. */
  noteOff(midi, t) {
    const i = this.held.get(midi);
    if (i === undefined) return null;
    this.held.delete(midi);
    const n = this.notes[i];
    if (t - n.t < n.durMs * this.holdRatio) { this.results[i].short = true; return { kind: 'short', index: i, t }; }
    return null;
  }

  /** Sustain pedal counts as holding: releasing keys while it is down is fine. */
  pedalHolds(midi) { this.held.delete(midi); }

  /** Call every frame: notes whose window has passed become misses. Returns new miss events. */
  update(now) {
    const out = [];
    while (this.first < this.notes.length && this.notes[this.first].t + this.w.good < now) {
      const i = this.first++;
      if (!this.results[i]) { this.results[i] = { kind: 'miss' }; out.push({ kind: 'miss', index: i }); }
    }
    return out;
  }

  get done() { return this.first >= this.notes.length; }
}
