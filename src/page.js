// The page (chapters 31-32): the music stands still, written once, in lines of a few bars, as on paper.
// A cursor moves through it with the beat and jumps back where repeat signs say so.
// Two lines are on screen: the one you are playing and the one that comes next. As soon as you are on a line,
// the other one turns to whatever follows (a "half-page turn"), so you can always read ahead.
// Same interface as StaffView (layout, frame, resize), so the run and practice screens can use either.
import { StaffView } from './render.js';
import { barStarts } from './notation.js';

const EPS = 1e-6;

export class PageView {
  /** stage: the element to fill (its canvas is replaced by one canvas per line). */
  constructor(stage, kind) {
    this.stage = stage; this.kind = kind;
    stage.classList.add('page');
    stage.querySelector('canvas')?.remove();
    this.views = [0, 1].map(() => {
      const cv = document.createElement('canvas');
      cv.className = 'pageline';
      stage.prepend(cv);
      const v = new StaffView(cv, kind);
      v.page = true;
      return v;
    }).reverse();
    this.shown = [null, null];   // which line each view shows
  }

  resize() { this.views.forEach(v => v.resize()); if (this.ex) this.layout(this.ex); }

  /** ex: the music as played (with ex.written and ex.order from unroll), or plain music (played as written). */
  layout(ex) {
    this.ex = ex;
    const w = ex.written ?? ex;
    this.w = w;
    const starts = barStarts(w);
    this.starts = starts;
    const durs = w.events.filter(e => !e.rest).map(e => e.dur);
    // bars in a line: as many as fit with room for the shortest notes (2 to 6)
    const v = this.views[0], minDur = Math.min(...durs), L = w.beatsPerBar ?? 4;
    const minU = v.SP * 2.6 * (minDur < 0.5 - EPS ? 3 : minDur < 1 - EPS ? 1.6 : 1);
    const avail = v.W - v.SP * (Math.abs(w.key || 0) * 0.8 + 11);
    const per = Math.max(1, Math.min(6, Math.floor(avail / (L * minU))));
    const nBars = starts.length - 1;
    this.lines = [];
    for (let a = 0; a < nBars; a += per) this.lines.push([a, Math.min(nBars, a + per)]);
    this.lineOf = bar => Math.min(this.lines.length - 1, Math.floor(bar / per));
    // each line as its own little score: its bars, its events, its marks
    this.sub = this.lines.map(([a, b], k) => {
      const first = w.events.findIndex(e => e.bar >= a), shift = starts[a];
      const idx = w.events.map((e, i) => i).filter(i => w.events[i].bar >= a && w.events[i].bar < b);
      return {
        first, idx,
        ex: { ...w, pickup: a === 0 ? w.pickup ?? 0 : 0, bars: b - a, totalBeats: starts[b] - shift, showTime: k === 0, finalBar: b === nBars,
          barMarks: (w.barMarks ?? []).slice(a, b), events: idx.map(i => ({ ...w.events[i], beat: w.events[i].beat - shift, bar: w.events[i].bar - a })) },
      };
    });
    this.order = ex.order ?? Array.from({ length: nBars }, (_, b) => ({ w: b, start: starts[b], len: starts[b + 1] - starts[b] }));
    this.shown = [null, null];
  }

  /** Where the cursor is: the played bar, its written bar and the written beat. */
  where(beat) {
    const o = this.order;
    let k = o.findLastIndex(x => x.start <= beat + EPS);
    if (k < 0) k = 0;
    const off = Math.max(-0.75, beat - o[k].start);
    return { played: k, bar: o[k].w, wbeat: this.starts[o[k].w] + Math.min(off, o[k].len - EPS) };
  }

  frame(beat, fx, goldBars, now, ghosts = []) {
    const at = this.where(beat), cur = this.lineOf(at.bar);
    // the next line to read: the line of the next played bar that is not on this line
    let next = null;
    for (let k = at.played + 1; k < this.order.length; k++) { const l = this.lineOf(this.order[k].w); if (l !== cur) { next = l; break; } }
    // the current line stays where it is; the other view turns to the next one
    let slot = this.shown.indexOf(cur);
    if (slot < 0) slot = this.shown[0] === next && next != null ? 1 : 0;
    this.show(slot, cur);
    this.show(1 - slot, next);
    // feedback per written note: from the latest pass through it (notes still to come on this pass are clean)
    const fxW = new Array(this.w.events.length).fill(null);
    if (this.ex.written) {
      this.ex.events.forEach((e, i) => { if (e.bar < at.played) { if (fx[i]) fxW[e.w] = fx[i]; } else if (e.bar === at.played) fxW[e.w] = fx[i]; });
    } else fx.forEach((f, i) => (fxW[i] = f));
    this.views.forEach((v, s) => {
      const line = this.shown[s];
      if (line == null) { v.g.fillStyle = '#F7F3EA'; v.g.fillRect(0, 0, v.W, v.H); return; }
      const sub = this.sub[line];
      const subFx = sub.idx.map(i => fxW[i]);
      const cursor = line === cur ? at.wbeat - this.starts[this.lines[line][0]] : null;
      const gold = new Set([...goldBars].map(pb => this.order[pb]?.w).filter(b => b != null && b >= this.lines[line][0] && b < this.lines[line][1]).map(b => b - this.lines[line][0]));
      v.frame(cursor, subFx, gold, now, line === cur ? ghosts : []);
    });
  }

  show(slot, line) {
    if (this.shown[slot] === line) return;
    this.shown[slot] = line;
    if (line != null) this.views[slot].layout(this.sub[line].ex);
  }
}
