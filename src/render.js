// Draws real notation on a canvas: staves, clefs, notes, rests, ledger lines and play feedback.
// The music scrolls at a constant speed (each beat takes the same width), so every note reaches the
// line exactly on its beat and the motion itself keeps time, like any rhythm game.
import { noteName, isBlack, defaultClef, spell, posOfDia, spelledName, keyAlter, letterOf } from './music.js';
import { engrave, shape, timeOf } from './notation.js';

export const COLORS = {
  paper: '#F7F3EA', ink: '#141414', done: '#9C9A94',
  correct: '#0072B2', wrong: '#D55E00', timing: '#E69F00', gold: '#E2B23A', playhead: 'rgba(0,114,178,0.35)',
};

export class StaffView {
  /** kind: 'treble' | 'bass' | 'grand' | 'rhythm' */
  constructor(canvas, kind) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.kind = kind;
    this.fifths = 0; this.spread = 1;
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1, r = this.cv.getBoundingClientRect();
    this.W = r.width; this.H = r.height;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const H = this.H;
    if (this.kind === 'grand') {
      this.SP = Math.min(22, H / 21);
      const top = (H - 13 * this.SP) / 2;
      this.bottom = { treble: top + 4 * this.SP, bass: top + 13 * this.SP };
    } else {
      this.SP = Math.min(26, H / 13);
      const mid = H / 2;
      this.bottom = { treble: mid + 2 * this.SP, bass: mid + 2 * this.SP, rhythm: mid };
    }
    this.metrics();
    if (this.ex) this.layout(this.ex);
  }
  /** Beat width (constant: the scroll speed never changes during a piece), clef panel and playhead. */
  metrics() {
    const SP = this.SP, nKey = Math.abs(this.fifths);
    this.U = SP * 3.8 * this.spread;
    this.keyX = (this.kind === 'grand' ? SP * 1.6 : SP * 1.3) + SP * 2.9;   // where the key signature starts
    this.panel = SP * (this.kind === 'grand' ? 4.8 : 4.2) + (nKey ? SP * (0.4 + nKey * 0.8) : 0);
    this.playX = Math.max(this.panel + SP * 4.5, this.W * 0.28);
    // a line of a page: the notes stand still and the line's bars fill the width
    if (this.page) { this.pageOff = this.panel - SP * 0.8; this.U = (this.W - SP - this.pageOff - SP * 3.2 - SP * 1.6) / Math.max(1, this.ex?.totalBeats ?? 4); }
  }

  y(pos, clef) { return clef === 'rhythm' ? this.bottom.rhythm : this.bottom[clef] - (pos * this.SP) / 2; }

  // ---------- layout of a scrolling exercise or song ----------
  layout(ex) {
    this.ex = ex;
    this.fifths = ex.key || 0;
    this.dynBeats = new Set(ex.events.filter(e => e.dynMark && !e.rest).map(e => Math.round(e.beat * 1000)));   // where a dynamic is written
    const durs = ex.events.filter(e => !e.rest).map(e => e.dur), minDur = durs.length ? Math.min(...durs) : 1;
    this.spread = minDur < 0.5 - 1e-6 ? 3 : minDur < 1 - 1e-6 ? 1.6 : 1;   // short notes get more room
    this.metrics();
    this.eng = engrave(ex);
    const m = this.SP * 1.6;                      // note head sits this far into its slot
    const x0 = this.SP * 3.2;                     // room for the time signature
    this.slots = ex.events.map(e => ({ x: x0 + e.beat * this.U, w: e.dur * this.U, head: x0 + m + e.beat * this.U, e }));
    const st = this.eng.starts;
    this.barX = st.slice(1).map((b, i) => ({ x: x0 + b * this.U, start: x0 + st[i] * this.U, bar: i }));
    this.firstHead = x0 + m;
    this.fillRests = this.kind === 'grand' && !ex.explicitRests ? silentRests(ex, this.slots) : [];
    // beams: their height and slant don't depend on scrolling, so decide them once, for the whole piece
    // (a beam that would run off the canvas goes to the other side of the notes instead)
    const out = ys => ys.some(y => y < this.SP * 0.6 || y > this.H - this.SP * 0.6);
    const setUp = (b, up) => { b.up = up; b.groups.forEach(gi => (this.eng.groups[gi].up = up)); };
    this.eng.beams.forEach(b => {
      b.cx = b.groups.map(gi => this.slots[this.eng.groups[gi].idx[0]].head);
      b._ys = this.beamY(b, b.cx);
      if (out(b._ys)) {
        setUp(b, !b.up);
        const other = this.beamY(b, b.cx);
        if (out(other)) setUp(b, !b.up); else b._ys = other;
      }
      b._xs = null;
    });
  }

  /** Content x for a time in beats: a straight line, so a note's head is at the playhead exactly on its beat. */
  xAt(beat) { return this.firstHead + beat * this.U; }
  scrollX(beat) { return this.xAt(beat); }

  /**
   * Draw one frame.
   * fx: per-note feedback, indexed like ex.events: {state:'hit'|'wrong'|'miss', timing, delta, played, at, name, short}
   * goldBars: Set of bar numbers played all-perfect.
   */
  frame(beat, fx, goldBars, now, ghosts = []) {
    const g = this.g, eng = this.eng, ev = this.ex.events;
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.W, this.H);
    // page: the music stands still and `beat` is the cursor (null: not on this line)
    const off = this.page ? this.pageOff : Math.round((this.playX - this.scrollX(beat)) * 2) / 2;
    const X = x => x + off, visible = x => x > this.panel - 60 && x < this.W + 60;
    this.barX.forEach(b => { if (goldBars.has(b.bar)) { g.fillStyle = 'rgba(226,178,58,0.18)'; g.fillRect(X(b.start), 0, b.x - b.start, this.H); } });
    this.drawStaffLines(0, this.W);
    if (this.ex.showTime !== false) this.timeSig(X(this.SP * 1.2));
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    this.barX.forEach((b, i) => this.barline(X(b.x), i === this.barX.length - 1 && this.ex.finalBar !== false));
    this.barMarks(X);
    // rests (a rest that fills its bar sits in the middle of the bar)
    this.slots.forEach((s, i) => {
      if (!s.e.rest) return;
      let x = X(s.head);
      if (eng.fullBar.has(i)) { const b = this.barX[s.e.bar]; if (b) x = X((b.start + b.x) / 2); }
      if (visible(x)) this.drawRest(s.e, x, eng.notes[i]);
    });
    for (const r of this.fillRests) { const x = X(r.x); if (visible(x)) this.drawRest(r, x, shape(r.dur)); }
    // beams first decide where their stems end
    const stemTo = new Map();
    // (where each beam goes was decided once, in layout: here it only moves with the music)
    eng.beams.forEach(b => {
      b._xs = null;
      const xs = b.cx.map(X);
      if (!xs.some(visible)) return;
      b._xs = xs;
      b.groups.forEach((gi, k) => stemTo.set(gi, b._ys[k]));
    });
    eng.groups.forEach((gr, gi) => {
      const x = X(this.slots[gr.idx[0]].head);
      if (!visible(x) && !stemTo.has(gi)) return;
      this.drawGroup(gr, gr.idx.map(i => ({ e: ev[i], n: eng.notes[i], f: fx[i] })), x, now, stemTo.get(gi));
    });
    eng.beams.forEach(b => { if (b._xs) this.drawBeam(b, fx, now); });
    eng.ties.forEach(([a, b]) => {
      const xa = X(this.slots[a].head), xb = X(this.slots[b].head);
      if (visible(xa) || visible(xb)) this.tie(xa, xb, eng.notes[a].pos, ev[a].clef, eng.groups[eng.notes[a].group]?.up);
    });
    (eng.slurs ?? []).forEach(([a, b]) => {
      const xa = X(this.slots[a].head), xb = X(this.slots[b].head);
      if (visible(xa) || visible(xb)) this.slur(a, b, xa, xb);
    });
    this.dynamics(X, visible);
    if (this.page) {
      if (beat != null) {
        const cx = X(this.xAt(beat));
        g.fillStyle = COLORS.playhead; g.globalAlpha = 0.85; g.fillRect(cx - 1.5, 0, 3, this.H); g.globalAlpha = 1;
        this.drawGhosts(ghosts, cx, now);
      }
    } else {
      g.fillStyle = COLORS.playhead; g.fillRect(this.playX - 1.5, 0, 3, this.H);
      this.drawGhosts(ghosts, this.playX, now);
    }
    this.drawPanel();
  }

  // ---------- markings (chapter 31 on) ----------
  /** A slur: a curve over (or under) the notes from a to b, on the side away from the stems. */
  slur(a, b, xa, xb) {
    const g = this.g, SP = this.SP, eng = this.eng, na = eng.notes[a], nb = eng.notes[b], clef = this.ex.events[a].clef;
    const up = eng.groups[na.group]?.up;   // stems up: the slur goes under the notes
    const d = up ? 1 : -1;
    const ya = this.y(na.pos, clef) + d * SP * 1.1, yb = this.y(nb.pos, clef) + d * SP * 1.1;
    const between = this.ex.events.map((e, i) => i).filter(i => i > a && i < b && this.ex.events[i].clef === clef && !this.ex.events[i].rest).map(i => this.y(eng.notes[i].pos, clef) + d * SP * 1.1);
    const extreme = up ? Math.max(ya, yb, ...between) : Math.min(ya, yb, ...between);
    const h = d * (SP * 0.9 + Math.abs(extreme - (ya + yb) / 2));
    g.fillStyle = COLORS.ink; g.beginPath(); g.moveTo(xa, ya);
    g.bezierCurveTo(xa + (xb - xa) * 0.25, ya + h, xb - (xb - xa) * 0.25, yb + h, xb, yb);
    g.bezierCurveTo(xb - (xb - xa) * 0.25, yb + h - d * SP * 0.25, xa + (xb - xa) * 0.25, ya + h - d * SP * 0.25, xa, ya);
    g.fill();
  }
  /** p, mf, f: under the treble staff (between the staves of a grand staff), where they change. */
  dynamics(X, visible) {
    const g = this.g, SP = this.SP, done = new Set();
    this.ex.events.forEach((e, i) => {
      if (!e.dynMark || e.rest || done.has(e.beat)) return;
      done.add(e.beat);
      const x = X(this.slots[i].head);
      if (!visible(x)) return;
      const y = this.kind === 'grand' ? (this.staffBottom('treble') + this.staffTop('bass')) / 2 : this.staffBottom(this.clefs()[0]) + SP * 2.6;
      g.fillStyle = COLORS.ink; g.font = `italic bold ${SP * 1.5}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(e.dynMark, x, y);
    });
  }
  /** Repeat signs, 1st and 2nd endings, Fine and D.C. al Fine. */
  barMarks(X) {
    const marks = this.ex.barMarks;
    if (!marks?.length) return;
    const g = this.g, SP = this.SP, clefs = this.clefs(), top = this.staffTop(clefs[0]), bot = this.staffBottom(clefs.at(-1));
    const dots = (x) => { g.fillStyle = COLORS.ink; for (const c of clefs) for (const p of [3, 5]) { g.beginPath(); g.arc(x, this.y(p, c), SP * 0.2, 0, Math.PI * 2); g.fill(); } };
    const text = (t, x, align) => { g.fillStyle = COLORS.ink; g.font = `italic bold ${SP * 1.05}px Georgia, "Times New Roman", serif`; g.textAlign = align; g.textBaseline = 'bottom'; g.fillText(t, x, top - SP * 0.5); };
    marks.forEach((m, bar) => {
      const b = this.barX[bar];
      if (!m || !b) return;
      const xs = X(b.start), xe = X(b.x);
      g.strokeStyle = COLORS.ink;
      // (at the very start: after the time signature, before the first note)
      if (m.repStart) { const x = Math.round(bar === 0 ? X(this.ex.showTime === false ? SP * 1.6 : SP * 3.0) : xs + SP * 0.3); g.lineWidth = 4; line(g, x, top, x, bot); g.lineWidth = 1.5; line(g, x + 5, top, x + 5, bot); dots(x + 10); }
      if (m.repEnd) { const x = Math.round(xe); g.fillStyle = COLORS.paper; g.fillRect(x - 3, top - 1, 12, bot - top + 2); g.lineWidth = 1.5; line(g, x - 2, top, x - 2, bot); g.lineWidth = 4; line(g, x + 4, top, x + 4, bot); dots(x - 8); }
      if (m.volta) {
        const y = top - SP * 3.2;
        g.lineWidth = 1.5; line(g, xs + 4, y + SP * 1.3, xs + 4, y); line(g, xs + 4, y, xe - 6, y);
        if (m.volta === 1) line(g, xe - 6, y, xe - 6, y + SP * 1.3);
        g.fillStyle = COLORS.ink; g.font = `bold ${SP * 0.95}px system-ui`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(`${m.volta}.`, xs + 8, y + SP * 0.2);
      }
      if (m.fine) text('Fine', xe, 'right');
      if (m.dc) text('D.C. al Fine', xe, 'right');
    });
  }

  drawStaffLines(x0, x1) {
    const g = this.g; g.strokeStyle = COLORS.ink; g.lineWidth = 1.1;
    for (const clef of this.clefs()) {
      if (clef === 'rhythm') { line(g, x0, this.y(0, 'rhythm'), x1, this.y(0, 'rhythm')); continue; }
      for (let p = 0; p <= 8; p += 2) line(g, x0, this.y(p, clef), x1, this.y(p, clef));
    }
  }
  clefs() { return this.kind === 'grand' ? ['treble', 'bass'] : [this.kind]; }
  /** Staff a played pitch is drawn on. */
  clefFor(midi) { return this.kind === 'grand' ? defaultClef(midi) : this.kind; }

  /**
   * A key you played, drawn where it really is: on its own staff (grand staff), with ledger lines and an accidental.
   * Notes more than 4 ledger lines away are not squeezed onto the staff (that would put them in the wrong place):
   * their name is written instead, with an arrow pointing the way.
   */
  playedMark(midi, x, color, cross) {
    const clef = this.clefFor(midi);
    if (clef === 'rhythm') return;
    const g = this.g, SP = this.SP, sp = spell(midi, this.fifths), pos = posOfDia(sp.dia, clef);
    if (pos < -8 || pos > 16) {
      const up = pos > 16, y = up ? this.staffTop(clef) - SP * 3.2 : this.staffBottom(clef) + SP * 3.2;   // clear of written notes on ledger lines
      g.fillStyle = color; g.font = `bold ${SP * 1.05}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${spelledName(sp.dia, sp.alter)} ${up ? '↑' : '↓'}`, x, y);
      return;
    }
    const y = this.y(pos, clef);
    this.ledgers(x, pos, clef, color);
    if (cross) xHead(g, x, y, SP * 0.5, color); else this.head(x, y, 1, color);
    if (sp.alter) this.accidental(sp.alter > 0 ? '#' : 'b', x - SP * 1.5, y, color);
  }

  /**
   * What you are playing right now: a see-through notehead on the staff, so you can see
   * where your note is compared with the written one. ghosts: [{midi, at, up}] (up = release time)
   */
  drawGhosts(ghosts, x, now) {
    if (this.kind === 'rhythm') return;
    const g = this.g;
    for (const gh of ghosts) {
      const a = gh.up ? Math.max(0, 1 - (now - gh.up) / 250) : 1;
      if (a <= 0) continue;
      g.globalAlpha = 0.55 * a;
      this.playedMark(gh.midi, x, COLORS.correct, false);
      g.globalAlpha = 1;
    }
  }
  staffTop(clef) { return clef === 'rhythm' ? this.y(0, 'rhythm') - this.SP : this.y(8, clef); }
  staffBottom(clef) { return clef === 'rhythm' ? this.y(0, 'rhythm') + this.SP : this.y(0, clef); }

  barline(x, final) {
    const g = this.g; x = Math.round(x); g.lineWidth = 2;   // whole pixels: thin lines between pixels look grey and blurred
    if (this.kind === 'grand') line(g, x, this.staffTop('treble'), x, this.staffBottom('bass'));
    else for (const c of this.clefs()) line(g, x, this.staffTop(c), x, this.staffBottom(c));
    if (final) { g.lineWidth = 5; line(g, x + 6, this.staffTop(this.clefs()[0]), x + 6, this.staffBottom(this.clefs().at(-1))); g.lineWidth = 2; }
  }

  timeSig(x) {
    const g = this.g, SP = this.SP; g.fillStyle = COLORS.ink;
    const [n, d] = this.ex ? timeOf(this.ex) : [4, 4];
    // each number is exactly two spaces tall: the top one fills the upper half of the staff, the bottom one the lower half
    for (const c of this.clefs()) {
      if (c === 'rhythm') { fitDigit(g, String(n), x, this.y(0, c) - SP * 2, SP * 2); fitDigit(g, String(d), x, this.y(0, c), SP * 2); continue; }
      fitDigit(g, String(n), x, this.y(8, c), SP * 2); fitDigit(g, String(d), x, this.y(4, c), SP * 2);
    }
  }

  /** Fixed left panel with clefs and key signature (notes scroll underneath it). */
  drawPanel() {
    const g = this.g, SP = this.SP;
    const fade = SP * 1.5;   // notes that have been played fade out before they reach the clef
    const grad = g.createLinearGradient(this.panel, 0, this.panel + fade, 0);
    grad.addColorStop(0, COLORS.paper); grad.addColorStop(1, 'rgba(247,243,234,0)');
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.panel, this.H);
    if (!this.page) g.fillStyle = grad, g.fillRect(this.panel, 0, fade, this.H);
    this.drawStaffLines(0, this.panel + (this.page ? 0 : fade));
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    if (this.kind === 'grand') this.system();
    this.drawClefs(this.kind === 'grand' ? SP * 1.6 : SP * 1.3);
    this.keySig(this.keyX);
  }
  /** Key signature: sharps or flats at their standard places (bass clef: two steps lower than treble). */
  keySig(x) {
    const f = this.fifths;
    if (!f) return;
    const pos = f > 0 ? [8, 5, 9, 6, 3, 7, 4] : [4, 7, 3, 6, 2, 5, 1];
    for (const c of this.clefs()) {
      if (c === 'rhythm') continue;
      for (let k = 0; k < Math.abs(f); k++) this.accidental(f > 0 ? '#' : 'b', x + k * this.SP * 0.8, this.y(pos[k] - (c === 'bass' ? 2 : 0), c), COLORS.ink);
    }
  }
  /** Grand staff: the brace and the line joining both staves. */
  system() {
    const g = this.g, SP = this.SP, top = this.staffTop('treble'), bot = this.staffBottom('bass');
    g.strokeStyle = COLORS.ink; g.lineWidth = 2; const lx = Math.round(SP * 1.15); line(g, lx, top, lx, bot);
    brace(g, SP * 0.12, top, bot, SP * 0.8);
  }

  drawClefs(x) {
    const g = this.g, SP = this.SP; g.fillStyle = COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const c of this.clefs()) {
      // Fonts draw these symbols at different sizes and heights, so each clef is placed by its own landmark:
      // the treble clef's curl wraps the G line, the bass clef's two dots sit either side of the F line.
      if (c === 'treble') drawClef(g, 'treble', x, this.y(2, c), SP);
      else if (c === 'bass') drawClef(g, 'bass', x + SP * 0.1, this.y(6, c), SP);
      else { g.fillRect(x + SP * 0.4, this.y(0, c) - SP, SP * 0.35, SP * 2); g.fillRect(x + SP * 1.1, this.y(0, c) - SP, SP * 0.35, SP * 2); }
    }
  }

  // ---------- notes ----------
  /** A single note or rest (static views: drills, lessons). e may carry spell/alter; f = feedback. */
  drawEvent(e, x, f, now) {
    const sh = shape(e.dur ?? 1);
    if (e.rest) return this.drawRest(e, x, sh);
    const sp = e.spell != null ? { dia: e.spell, alter: e.alter ?? 0 } : e.clef === 'rhythm' ? { dia: 0, alter: 0 } : spell(e.midi, this.fifths);
    const pos = e.clef === 'rhythm' ? 0 : posOfDia(sp.dia, e.clef);
    const acc = sp.alter !== keyAlter(letterOf(sp.dia), this.fifths) ? (sp.alter > 0 ? '#' : sp.alter < 0 ? 'b' : 'n') : null;   // only what the key signature doesn't say
    const gr = { clef: e.clef, base: sh.base, dots: sh.dots, lo: pos, hi: pos, up: e.clef === 'rhythm' || pos < 4, beam: -1 };
    this.drawGroup(gr, [{ e, n: { pos, acc, dia: sp.dia, alter: sp.alter }, f }], x, now);
  }

  /**
   * A chord (or single note): heads, ledger lines, accidentals, dots, one stem, a flag if not beamed,
   * and the play feedback for each note. notes: [{e, n: {pos, acc, dia, alter}, f}]. stemTo: y where a beam is.
   */
  drawGroup(gr, notes, x, now, stemTo = null) {
    const g = this.g, SP = this.SP, clef = gr.clef;
    const colorOf = f => (f?.state === 'hit' ? (now - f.at < 300 ? COLORS.correct : COLORS.done) : COLORS.ink);
    const sorted = [...notes].sort((a, b) => a.n.pos - b.n.pos);
    // seconds (neighbouring notes) can't share a column: one of them moves to the other side of the stem
    const W = SP * 1.18;
    sorted.forEach(o => { o.dx = 0; });
    if (gr.up) for (let k = 1; k < sorted.length; k++) { if (sorted[k].n.pos - sorted[k - 1].n.pos === 1 && !sorted[k - 1].dx) sorted[k].dx = W; }
    else for (let k = sorted.length - 2; k >= 0; k--) { if (sorted[k + 1].n.pos - sorted[k].n.pos === 1 && !sorted[k + 1].dx) sorted[k].dx = -W; }
    const ink = notes.every(o => o.f?.state === 'hit') ? colorOf(notes[0].f) : COLORS.ink;
    if (clef !== 'rhythm') { this.ledgers(x, gr.lo, clef, ink); this.ledgers(x, gr.hi, clef, ink); }
    // accidentals, top down, in columns so they don't collide
    let col = 0, lastPos = null;
    const minDx = Math.min(0, ...sorted.map(o => o.dx));
    [...sorted].reverse().forEach(o => {
      if (!o.n.acc) return;
      col = lastPos != null && lastPos - o.n.pos < 6 ? col + 1 : 0; lastPos = o.n.pos;
      this.accidental(o.n.acc, x + minDx - SP * 1.5 - col * SP * 0.95, this.y(o.n.pos, clef), colorOf(o.f));
    });
    for (const o of sorted) {
      const y = this.y(o.n.pos, clef), hx = x + o.dx, c = colorOf(o.f);
      if (o.f?.state === 'hit' && o.f.timing === 'perfect' && now - o.f.at < 260) this.glow(hx, y, 1 - (now - o.f.at) / 260);
      this.head(hx, y, gr.base, c);
      if (gr.dots) { g.fillStyle = c; g.beginPath(); g.arc(x + Math.max(0, ...sorted.map(s => s.dx)) + SP * 1.15, o.n.pos % 2 === 0 && clef !== 'rhythm' ? y - SP * 0.5 : y, SP * 0.17, 0, Math.PI * 2); g.fill(); }
    }
    // stem (and flag)
    if (gr.base < 4) {
      g.strokeStyle = ink; g.lineWidth = Math.max(1.5, SP * 0.09);
      const yLo = this.y(gr.lo, clef), yHi = this.y(gr.hi, clef), mid = clef === 'rhythm' ? yLo : this.y(4, clef);
      const flags = gr.beam < 0 ? (gr.base <= 0.25 ? 2 : gr.base <= 0.5 ? 1 : 0) : 0;
      const len = SP * (3.5 + (flags > 1 ? 0.8 : 0));
      if (gr.up) {
        const sx = x + SP * 0.56, end = stemTo ?? Math.min(yHi - len, mid);
        line(g, sx, yLo - SP * 0.1, sx, end);
        for (let k = 0; k < flags; k++) this.flag(sx, end + k * SP * 0.8, 1, ink);
      } else {
        const sx = x - SP * 0.56, end = stemTo ?? Math.max(yLo + len, mid);
        line(g, sx, yHi + SP * 0.1, sx, end);
        for (let k = 0; k < flags; k++) this.flag(sx, end - k * SP * 0.8, -1, ink);
      }
    }
    if (notes.some(o => o.e.stacc)) {   // staccato: a dot by the head, on the side away from the stem
      const yy = gr.up ? this.y(gr.lo, clef) + SP * 1.1 : this.y(gr.hi, clef) - SP * 1.1;
      g.fillStyle = ink; g.beginPath(); g.arc(x, yy, SP * 0.2, 0, Math.PI * 2); g.fill();
    }
    for (const o of sorted) this.feedback(o.e, o.n, x + o.dx, this.y(o.n.pos, clef), o.f, now, clef);
  }

  /** Ticks, timing marks, note names after a hit, rings and the ✕ for a wrong key. */
  feedback(e, n, x, y, f, now, clef) {
    if (!f) return;
    const SP = this.SP, g = this.g;
    if (f.state === 'hit') {
      tick(g, x - SP * 0.4, Math.min(this.staffTop(clef), y - SP) - SP * 1.1, SP * 0.8, COLORS.correct);
      if (f.timing !== 'perfect') {   // early/late mark
        g.strokeStyle = COLORS.timing; g.lineWidth = 3;
        const side = f.delta < 0 ? -1 : 1;
        line(g, x + side * SP * 1.0, y, x + side * SP * 1.9, y);
      }
      if (f.short) { g.fillStyle = COLORS.timing; g.font = `bold ${SP * 0.9}px system-ui`; g.textAlign = 'center'; g.fillText('short', x, this.staffBottom(clef) + SP * 1.6); }
      if (f.name && now - f.at < 650) {
        g.globalAlpha = Math.min(1, (650 - (now - f.at)) / 250);
        g.fillStyle = COLORS.correct; g.font = `bold ${SP * 1.1}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
        // under a dynamic (p, mf, f) the name goes above the staff instead, so the two don't overlap
        const overDyn = this.dynBeats?.has(Math.round(e.beat * 1000)) && (this.kind !== 'grand' || clef === 'treble');
        const ny = overDyn ? Math.min(this.staffTop(clef), y - SP) - SP * 2.7 : Math.max(y, this.staffBottom(clef)) + SP * 2.2;
        g.fillText(n.dia != null ? spelledName(n.dia, n.alter).replace(/\d+$/, '') + Math.floor(n.dia / 7) : noteName(e.midi), x, ny);
        g.globalAlpha = 1;
      }
    } else if (f.state === 'wrong') {
      ring(g, x, y, SP * 1.05, COLORS.wrong, false);
      // the key you played, as a ✕ on the staff where that note really is (right of the written note)
      if (clef !== 'rhythm' && f.played != null) this.playedMark(f.played, x + SP * (isBlack(f.played) ? 3 : 1.6), COLORS.wrong, true);
    } else if (f.state === 'miss') {
      ring(g, x, y, SP * 1.05, COLORS.wrong, true);
    }
  }

  /**
   * Where a beam goes, at each of its stems: a straight line that follows the notes (slanted by at most
   * one space) and leaves every stem at least a stem's length. Returns the y at each stem.
   */
  beamY(b, xs) {
    const eng = this.eng, SP = this.SP, d = b.up ? -1 : 1;
    const gs = b.groups.map(gi => eng.groups[gi]), sixteenth = gs.some(gr => gr.base <= 0.25);
    const len = SP * (3.0 + (sixteenth ? 0.6 : 0));
    const ideal = gs.map(gr => this.y(b.up ? gr.hi : gr.lo, gr.clef) + d * len);
    const span = xs.at(-1) - xs[0] || 1;
    const rise = Math.max(-SP, Math.min(SP, ideal.at(-1) - ideal[0]));
    let line = xs.map(x => ideal[0] + (rise * (x - xs[0])) / span);
    // move the whole line out until no stem is shorter than len
    const push = b.up ? Math.min(0, ...ideal.map((y, k) => y - line[k])) : Math.max(0, ...ideal.map((y, k) => y - line[k]));
    line = line.map(y => y + push);
    return line;
  }
  drawBeam(b, fx, now) {
    const g = this.g, SP = this.SP, eng = this.eng, t = SP * 0.48, dir = b.up ? 1 : -1;
    const xs = b._xs.map(x => x + (b.up ? SP * 0.56 : -SP * 0.56)), ys = b._ys;
    const done = b.groups.every(gi => eng.groups[gi].idx.every(i => fx[i]?.state === 'hit'));
    g.fillStyle = done ? COLORS.done : COLORS.ink;
    // a slanted bar (parallelogram) from stem x1 to x2; y follows the beam line
    const yAt = x => ys[0] + ((ys.at(-1) - ys[0]) * (x - xs[0])) / ((xs.at(-1) - xs[0]) || 1);
    const bar = (x1, x2, level) => {
      const off = dir * level * SP * 0.75, w = Math.max(1.5, SP * 0.09) / 2, a = Math.min(x1, x2) - (x1 < x2 ? 0 : 0), z = Math.max(x1, x2) + w;
      const ya = yAt(a) + off, yz = yAt(z) + off, th = b.up ? t : -t;
      g.beginPath(); g.moveTo(a, ya); g.lineTo(z, yz); g.lineTo(z, yz + th); g.lineTo(a, ya + th); g.closePath(); g.fill();
    };
    bar(xs[0], xs.at(-1), 0);
    // second beam: between neighbouring sixteenths; a lone sixteenth gets a short stub towards its neighbour
    const six = b.groups.map(gi => eng.groups[gi].base <= 0.25);
    for (let k = 0; k < six.length; k++) {
      if (!six[k]) continue;
      if (six[k + 1]) { bar(xs[k], xs[k + 1], 1); continue; }
      if (k > 0 && six[k - 1]) continue;
      const toward = k + 1 < xs.length ? xs[k] + SP * 0.9 : xs[k] - SP * 0.9;
      bar(xs[k], toward, 1);
    }
  }
  flag(x, y, dir, color) {
    const g = this.g, SP = this.SP; g.fillStyle = color; g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + SP * 0.1, y + dir * SP * 0.9, x + SP * 1.1, y + dir * SP * 1.2, x + SP * 0.7, y + dir * SP * 2.6);
    g.bezierCurveTo(x + SP * 0.95, y + dir * SP * 1.5, x + SP * 0.3, y + dir * SP * 1.3, x, y + dir * SP * 1.1);
    g.closePath(); g.fill();
  }
  /** A tie: a thin crescent between two heads, on the side away from the stems. */
  tie(x1, x2, pos, clef, up) {
    const g = this.g, SP = this.SP, y = this.y(pos, clef), d = up ? 1 : -1;
    const a = x1 + SP * 0.7, b = x2 - SP * 0.7, yy = y + d * SP * 0.55, h = d * Math.min(SP * 1.2, SP * 0.4 + (b - a) * 0.08);
    g.fillStyle = COLORS.ink; g.beginPath(); g.moveTo(a, yy);
    g.quadraticCurveTo((a + b) / 2, yy + h, b, yy);
    g.quadraticCurveTo((a + b) / 2, yy + h - d * SP * 0.22, a, yy);
    g.fill();
  }

  head(x, y, dur, color) {
    const g = this.g, SP = this.SP;
    g.save(); g.translate(x, y); g.fillStyle = color; g.beginPath();
    if (dur >= 4) {
      // whole note: wider and rounder than the other heads, not tilted, with a slanted hole
      g.ellipse(0, 0, SP * 0.82, SP * 0.5, 0, 0, Math.PI * 2);
      g.ellipse(0, 0, SP * 0.44, SP * 0.3, -1.0, 0, Math.PI * 2);
    } else if (dur >= 2) {
      // half note: tilted head with a narrower, more slanted hole (thick at the sides, thin top and bottom)
      g.rotate(-0.35); g.ellipse(0, 0, SP * 0.62, SP * 0.44, 0, 0, Math.PI * 2);
      g.rotate(-0.25); g.ellipse(0, 0, SP * 0.5, SP * 0.25, 0, 0, Math.PI * 2);
    } else {
      g.rotate(-0.35); g.ellipse(0, 0, SP * 0.62, SP * 0.44, 0, 0, Math.PI * 2);
    }
    g.fill('evenodd');
    g.restore();
  }
  ledgers(x, pos, clef, color) {
    if (clef === 'rhythm') return;
    const g = this.g, SP = this.SP; g.strokeStyle = color; g.lineWidth = 1.3;
    for (let p = -2; p >= pos; p -= 2) line(g, x - SP, this.y(p, clef), x + SP, this.y(p, clef));
    for (let p = 10; p <= pos; p += 2) line(g, x - SP, this.y(p, clef), x + SP, this.y(p, clef));
  }
  /** ♯ ♭ ♮ centred on a line or space (the flat's bowl sits on it, so the flat is drawn a little higher). */
  accidental(kind, x, y, color) {
    const g = this.g, SP = this.SP; g.fillStyle = color; g.font = `${SP * 1.8}px "Segoe UI Symbol", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(kind === '#' ? '♯' : kind === 'b' ? '♭' : '♮', x, kind === 'b' ? y - SP * 0.35 : y);
  }
  sharp(x, y, color) { this.accidental('#', x - this.SP * 1.5, y, color); }
  drawRest(e, x, sh = shape(e.dur)) {
    const g = this.g, SP = this.SP, clef = this.clefs().includes(e.clef) ? e.clef : this.clefs()[0];
    const mid = clef === 'rhythm' ? this.y(0, 'rhythm') : this.y(4, clef), full = sh.full || this.eng?.fullBar?.has?.(this.ex?.events.indexOf(e));
    g.fillStyle = COLORS.ink; g.strokeStyle = COLORS.ink;
    if (sh.base >= 4 || full) g.fillRect(x - SP * 0.6, clef === 'rhythm' ? mid : mid - SP, SP * 1.2, SP * 0.5);   // whole rest hangs from a line (the 4th, or the single rhythm line)
    else if (sh.base >= 2) g.fillRect(x - SP * 0.6, mid - SP * 0.5, SP * 1.2, SP * 0.5); // half rest sits on a line
    else if (sh.base >= 1) {                                                             // quarter rest
      g.lineWidth = SP * 0.28; g.lineCap = 'round'; g.beginPath();
      g.moveTo(x - SP * 0.3, mid - SP * 1.5); g.lineTo(x + SP * 0.3, mid - SP * 0.7);
      g.lineTo(x - SP * 0.25, mid - SP * 0.1); g.lineTo(x + SP * 0.3, mid + SP * 0.6);
      g.stroke(); g.lineWidth = SP * 0.22; g.beginPath();
      g.moveTo(x + SP * 0.3, mid + SP * 0.6); g.quadraticCurveTo(x - SP * 0.6, mid + SP * 0.4, x - SP * 0.1, mid + SP * 1.3); g.stroke();
      g.lineCap = 'butt';
    } else {                                                                             // eighth (one hook) or sixteenth (two)
      const hooks = sh.base <= 0.25 ? 2 : 1;
      g.lineWidth = Math.max(1.6, SP * 0.12);
      line(g, x + SP * 0.45, mid - SP * 0.75, x - SP * 0.05, mid + SP * (hooks > 1 ? 1.5 : 1.0));
      for (let k = 0; k < hooks; k++) {
        const hy = mid - SP * 0.65 + k * SP * 0.9, hx = x + SP * 0.42 - k * SP * 0.22;
        g.beginPath(); g.arc(hx - SP * 0.5, hy - SP * 0.05, SP * 0.2, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(hx - SP * 0.6, hy + SP * 0.05); g.quadraticCurveTo(hx - SP * 0.2, hy + SP * 0.25, hx, hy - SP * 0.1); g.stroke();
      }
    }
    if (sh.dots && !full) { g.beginPath(); g.arc(x + SP * 0.9, mid - SP * 0.5, SP * 0.17, 0, Math.PI * 2); g.fill(); }
  }
  glow(x, y, a) {
    const g = this.g, r = this.SP * 2.4, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(226,178,58,${0.75 * a})`); gr.addColorStop(1, 'rgba(226,178,58,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ---------- static single-note view (drills, onboarding, stats) ----------
  /**
   * notes: [{midi, clef, dur?, rest?, f?, x?, color?, label?, ring?}] drawn at fixed positions.
   * ghosts: what you play, drawn at ghostX (default: right of the last note).
   */
  still(notes, now = performance.now(), ghosts = [], ghostX = null) {
    const g = this.g;
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.W, this.H);
    this.drawStaffLines(0, this.W);
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    if (this.kind === 'grand') this.system();
    this.drawClefs(this.kind === 'grand' ? this.SP * 1.6 : this.SP * 1.3);
    this.keySig(this.keyX);
    const n = notes.length, x0 = this.panel + this.SP * 3, span = this.W - x0 - this.SP * 3;
    notes.forEach((nt, i) => {
      const x = nt.x ?? (n === 1 ? x0 + span / 2 : x0 + (span * i) / Math.max(1, n - 1));
      this.drawEvent({ midi: nt.midi, clef: nt.clef, dur: nt.dur ?? 1, rest: !!nt.rest, spell: nt.spell, alter: nt.alter }, x, nt.f, now);
      if (nt.rest) { if (nt.label) this.label(x, nt.label, this.clefs()[0]); return; }
      const d = nt.spell ?? spell(nt.midi, this.fifths).dia;
      const y = this.clefs().includes(nt.clef) ? this.y(nt.clef === 'rhythm' ? 0 : posOfDia(d, nt.clef), nt.clef) : 0;
      if (nt.color) this.head(x, y, nt.dur ?? 1, nt.color);
      if (nt.ring) ring(g, x, y, this.SP * 1.2, nt.ring, false);
      if (nt.label) this.label(x, nt.label, nt.clef);
      nt._x = x;
    });
    if (ghosts.length) {
      const last = notes.at(-1)?._x;
      this.drawGhosts(ghosts, ghostX ?? (last != null ? Math.min(this.W - this.SP * 2, last + this.SP * 3) : this.W / 2), now);
    }
  }
  label(x, text, clef) {
    const g = this.g; g.fillStyle = '#4a4740'; g.font = `600 ${Math.max(13, this.SP * 0.85)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'top';
    const bottom = this.kind === 'grand' ? this.staffBottom('bass') : this.staffBottom(clef === 'rhythm' ? 'rhythm' : clef);
    g.fillText(text, x, Math.min(this.H - this.SP * 1.4, bottom + this.SP * 2.4));
  }
}

/**
 * Grand staff: in each bar, beats where one staff has nothing get rests on that staff, like printed piano music.
 * A completely empty bar gets one whole rest in the middle of the bar. Returns [{x, clef, dur, rest:true}].
 */
export function silentRests(ex, slots) {
  const out = [], bpb = ex.beatsPerBar || 4;
  for (let bar = 0; bar < ex.bars; bar++) {
    const idx = ex.events.map((e, i) => i).filter(i => ex.events[i].bar === bar);
    if (!idx.length) continue;
    const start = slots[idx[0]].x, end = slots[idx.at(-1)].x + slots[idx.at(-1)].w;
    for (const clef of ['treble', 'bass']) {
      const busy = new Set();
      for (const i of idx) { const e = ex.events[i]; if (e.clef === clef) for (let b = 0; b < e.dur; b++) busy.add(Math.round(e.beat - bar * bpb + b)); }
      if (!busy.size) { out.push({ x: (start + end) / 2, clef, dur: 4, rest: true }); continue; }
      for (let b = 0; b < bpb; b++) {
        if (busy.has(b)) continue;
        const at = idx.find(i => Math.round(ex.events[i].beat - bar * bpb) === b);
        const half = b % 2 === 0 && !busy.has(b + 1) && b + 1 < bpb;   // two free beats starting on 1 or 3: one half rest
        if (at != null) out.push({ x: slots[at].head, clef, dur: half ? 2 : 1, rest: true });
        if (half) b++;
      }
    }
  }
  return out;
}

/** A piano brace: two curves meeting in a point at the middle, thick in the middle of each half. */
function brace(g, x, top, bottom, w) {
  const mid = (top + bottom) / 2, h = mid - top, t = w * 0.75;
  g.fillStyle = COLORS.ink; g.beginPath();
  g.moveTo(x + w, top);
  g.bezierCurveTo(x + w * 0.1, top + h * 0.2, x + w * 0.9, mid - h * 0.3, x, mid);
  g.bezierCurveTo(x + w * 0.9, mid + h * 0.3, x + w * 0.1, bottom - h * 0.2, x + w, bottom);
  g.bezierCurveTo(x + w * 0.1 + t, bottom - h * 0.25, x + w * 0.9 + t, mid + h * 0.25, x, mid);
  g.bezierCurveTo(x + w * 0.9 + t, mid - h * 0.25, x + w * 0.1 + t, top + h * 0.25, x + w, top);
  g.fill();
}

const digitBox = new Map();
/** A time-signature digit whose ink spans exactly from top to top+height, centred on x. */
function fitDigit(g, d, x, top, height) {
  const F = '"Times New Roman", Georgia, serif';
  if (!digitBox.has(d)) { g.font = `bold 100px ${F}`; const m = g.measureText(d); digitBox.set(d, { asc: m.actualBoundingBoxAscent, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent }); }
  const b = digitBox.get(d), k = height / b.h;
  g.font = `bold ${100 * k}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(d, x, top + b.asc * k);
}

function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function ring(g, x, y, r, color, dashed) {
  g.strokeStyle = color; g.lineWidth = 2.2; g.setLineDash(dashed ? [4, 4] : []);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
}
function xHead(g, x, y, r, color) {
  g.strokeStyle = color; g.lineWidth = 3; line(g, x - r, y - r, x + r, y + r); line(g, x - r, y + r, x + r, y - r);
}
function tick(g, x, y, s, color) {
  g.strokeStyle = color; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.35, y + s * 0.35); g.lineTo(x + s, y - s * 0.4); g.stroke();
}

export const CLEF_FONT = '"Segoe UI Symbol", "Noto Music", "Apple Symbols", "Bravura", serif';
const CLEF_CHAR = { treble: '𝄞', bass: '𝄢' };
const clefInfo = new Map();

/** Measure a clef symbol once: its ink box and where its landmark (curl or dots) is, in px at 200px font size. */
export function measureClef(kind) {
  if (clefInfo.has(kind)) return clefInfo.get(kind);
  const ch = CLEF_CHAR[kind], S = 200, cv = document.createElement('canvas');
  const g = cv.getContext('2d'); g.font = `${S}px ${CLEF_FONT}`;
  const m = g.measureText(ch), asc = m.actualBoundingBoxAscent, h = asc + m.actualBoundingBoxDescent;
  cv.width = Math.ceil((m.actualBoundingBoxRight || S) + (m.actualBoundingBoxLeft || 0) + 20); cv.height = Math.ceil(h + 20);
  g.font = `${S}px ${CLEF_FONT}`; g.fillStyle = '#000'; g.fillText(ch, 10 + (m.actualBoundingBoxLeft || 0), 10 + asc);
  const W = cv.width, H = cv.height, a = g.getImageData(0, 0, W, H).data;
  const parts = want => {   // connected areas of ink (want=true) or of enclosed paper (want=false)
    const seen = new Uint8Array(W * H), out = [];
    for (let i = 0; i < W * H; i++) {
      if (seen[i] || (a[i * 4 + 3] > 128) !== want) continue;
      const st = [i]; seen[i] = 1; let n = 0, sy = 0, edge = false;
      while (st.length) {
        const j = st.pop(), x = j % W, y = (j / W) | 0; n++; sy += y;
        if (!x || !y || x === W - 1 || y === H - 1) edge = true;
        for (const q of [j - 1, j + 1, j - W, j + W]) if (q >= 0 && q < W * H && !seen[q] && (a[q * 4 + 3] > 128) === want && Math.abs((q % W) - x) <= 1) { seen[q] = 1; st.push(q); }
      }
      if (!edge && n > 30) out.push({ n, y: sy / n - 10 });
    }
    return out.sort((p, q) => p.n - q.n);
  };
  let info = { asc, h, anchor: null, unit: null };
  if (h > 0) {
    if (kind === 'treble') {
      // the curl's eye: the smallest enclosed hole in the lower-middle of the symbol; the symbol is ~7 spaces tall
      const eye = parts(false).find(p => p.y > h * 0.45 && p.y < h * 0.8);
      if (eye) info = { asc, h, anchor: eye.y, unit: h / 7.02 };
    } else {
      // the two dots: the two smallest pieces of ink; they are one space apart
      const dots = parts(true).slice(0, 2);
      if (dots.length === 2 && Math.abs(dots[0].y - dots[1].y) > 1) info = { asc, h, anchor: (dots[0].y + dots[1].y) / 2, unit: Math.abs(dots[0].y - dots[1].y) };
    }
  }
  if (info.anchor == null) {   // fallback: standard (SMuFL) proportions
    info = kind === 'treble' ? { asc, h, anchor: h * (4.39 / 7.02), unit: h / 7.02 } : { asc, h, anchor: h * (1.04 / 3.06), unit: h / 3.06 };
  }
  clefInfo.set(kind, info);
  return info;
}

/** Draw a clef with its landmark on lineY (G line for treble, F line for bass), sized to the staff space SP. */
function drawClef(g, kind, x, lineY, SP) {
  const c = measureClef(kind), k = SP / c.unit;
  g.font = `${200 * k}px ${CLEF_FONT}`;
  g.textBaseline = 'alphabetic';
  g.fillText(CLEF_CHAR[kind], x, lineY - c.anchor * k + c.asc * k);
}
