// Draws real notation on a canvas: staves, clefs, notes, rests, ledger lines and play feedback.
// Spacing is engraved (based on note length), not proportional to time: rhythm is read from the symbols.
import { staffPos, noteName, isBlack, defaultClef } from './music.js';

export const COLORS = {
  paper: '#F7F3EA', ink: '#141414', done: '#9C9A94',
  correct: '#0072B2', wrong: '#D55E00', timing: '#E69F00', gold: '#E2B23A', playhead: 'rgba(0,114,178,0.35)',
};
const SLOT = { 1: 1, 2: 1.45, 3: 1.75, 4: 2.0 };   // slot width per duration, in units

export class StaffView {
  /** kind: 'treble' | 'grand' | 'rhythm' */
  constructor(canvas, kind) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.kind = kind;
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
    this.U = this.SP * 4.4;                       // width of a quarter-note slot
    this.panel = this.SP * 4.2;                   // fixed clef area on the left
    this.playX = Math.max(this.panel + this.SP * 3, this.W * 0.28);
    if (this.ex) this.layout(this.ex);
  }

  y(pos, clef) { return clef === 'rhythm' ? this.bottom.rhythm : this.bottom[clef] - (pos * this.SP) / 2; }

  // ---------- layout of a scrolling exercise ----------
  layout(ex) {
    this.ex = ex;
    const m = this.SP * 1.6;                      // note head sits this far into its slot
    let x = this.SP * 3.2;                        // room for the time signature
    this.slots = ex.events.map(e => {
      const s = { x, w: SLOT[e.dur] * this.U, head: x + m, e };
      x += s.w; return s;
    });
    this.barX = [];
    this.slots.forEach((s, i) => { const nx = this.slots[i + 1]; if (!nx || nx.e.bar !== s.e.bar) this.barX.push({ x: s.x + s.w, bar: s.e.bar }); });
    this.firstHead = this.slots[0].head;
  }

  /** Content x for a time in beats (piecewise linear between note heads). */
  xAt(beat) {
    const s = this.slots;
    if (beat <= 0) return this.firstHead + beat * this.U;
    for (const sl of s) if (beat < sl.e.beat + sl.e.dur) return sl.head + ((beat - sl.e.beat) / sl.e.dur) * sl.w;
    const last = s[s.length - 1];
    return last.head + last.w + (beat - last.e.beat - last.e.dur) * this.U;
  }

  /**
   * Scroll position with smoothed speed: averaging over a short window removes the sudden speed
   * changes between short and long notes, so the staff glides instead of jerking.
   */
  scrollX(beat) {
    const h = 0.45, n = 9;
    let s = 0;
    for (let i = 0; i < n; i++) s += this.xAt(beat - h + (2 * h * i) / (n - 1));
    return s / n;
  }

  /**
   * Draw one frame.
   * fx: per-note feedback, indexed like ex.events: {state:'hit'|'wrong'|'miss', timing, delta, played, at, name, short}
   * goldBars: Set of bar numbers played all-perfect.
   */
  frame(beat, fx, goldBars, now, ghosts = []) {
    const g = this.g;
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.W, this.H);
    const off = Math.round((this.playX - this.scrollX(beat)) * 2) / 2;
    const X = x => x + off;
    // gold bars
    let prevX = this.slots[0].x;
    this.barX.forEach(b => {
      if (goldBars.has(b.bar)) { g.fillStyle = 'rgba(226,178,58,0.18)'; g.fillRect(X(prevX), 0, b.x - prevX, this.H); }
      prevX = b.x;
    });
    this.drawStaffLines(0, this.W);
    // time signature
    this.timeSig(X(this.SP * 1.2));
    // bar lines
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    this.barX.forEach((b, i) => this.barline(X(b.x), i === this.barX.length - 1));
    // notes and rests
    this.slots.forEach((s, i) => {
      const x = X(s.head);
      if (x < this.panel - 40 || x > this.W + 40) return;
      this.drawEvent(s.e, x, fx[i], now);
    });
    // playhead
    g.fillStyle = COLORS.playhead; g.fillRect(this.playX - 1.5, 0, 3, this.H);
    this.drawGhosts(ghosts, this.playX, now);
    this.drawPanel();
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
   * What you are playing right now: a see-through notehead on the staff, so you can see
   * where your note is compared with the written one. ghosts: [{midi, at, up}] (up = release time)
   */
  drawGhosts(ghosts, x, now) {
    if (this.kind === 'rhythm') return;
    const g = this.g;
    for (const gh of ghosts) {
      const a = gh.up ? Math.max(0, 1 - (now - gh.up) / 250) : 1;
      if (a <= 0) continue;
      const clef = this.clefFor(gh.midi), pos = Math.max(-10, Math.min(18, staffPos(gh.midi, clef))), y = this.y(pos, clef);
      g.globalAlpha = 0.55 * a;
      this.ledgers(x, pos, clef, COLORS.correct);
      this.head(x, y, 1, COLORS.correct);
      if (isBlack(gh.midi)) this.sharp(x, y, COLORS.correct);
      g.globalAlpha = 1;
    }
  }
  staffTop(clef) { return clef === 'rhythm' ? this.y(0, 'rhythm') - this.SP : this.y(8, clef); }
  staffBottom(clef) { return clef === 'rhythm' ? this.y(0, 'rhythm') + this.SP : this.y(0, clef); }

  barline(x, final) {
    const g = this.g;
    if (this.kind === 'grand') line(g, x, this.staffTop('treble'), x, this.staffBottom('bass'));
    else for (const c of this.clefs()) line(g, x, this.staffTop(c), x, this.staffBottom(c));
    if (final) { g.lineWidth = 4; line(g, x + 5, this.staffTop(this.clefs()[0]), x + 5, this.staffBottom(this.clefs().at(-1))); g.lineWidth = 1.3; }
  }

  timeSig(x) {
    const g = this.g; g.fillStyle = COLORS.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${this.SP * 2.1}px Georgia, serif`;
    for (const c of this.clefs()) {
      if (c === 'rhythm') { g.fillText('4', x, this.y(0, c) - this.SP); g.fillText('4', x, this.y(0, c) + this.SP); continue; }
      g.fillText('4', x, this.y(6, c)); g.fillText('4', x, this.y(2, c));
    }
  }

  /** Fixed left panel with clefs (notes scroll underneath it). */
  drawPanel() {
    const g = this.g, SP = this.SP;
    const grad = g.createLinearGradient(this.panel, 0, this.panel + 24, 0);
    grad.addColorStop(0, COLORS.paper); grad.addColorStop(1, 'rgba(247,243,234,0)');
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.panel, this.H);
    g.fillStyle = grad; g.fillRect(this.panel, 0, 24, this.H);
    this.drawStaffLines(0, this.panel + 24);
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    if (this.kind === 'grand') { line(g, SP * 0.8, this.staffTop('treble'), SP * 0.8, this.staffBottom('bass')); }
    this.drawClefs(SP * 1.3);
  }

  drawClefs(x) {
    const g = this.g, SP = this.SP; g.fillStyle = COLORS.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const c of this.clefs()) {
      if (c === 'treble') { g.font = `${SP * 4.7}px "Segoe UI Symbol", "Noto Music", "Apple Symbols", serif`; g.fillText('𝄞', x, this.y(0, c) + SP * 0.75); }
      else if (c === 'bass') { g.font = `${SP * 3.6}px "Segoe UI Symbol", "Noto Music", "Apple Symbols", serif`; g.fillText('𝄢', x + SP * 0.1, this.y(0, c) - SP * 1.15); }
      else { g.fillRect(x + SP * 0.4, this.y(0, c) - SP, SP * 0.35, SP * 2); g.fillRect(x + SP * 1.1, this.y(0, c) - SP, SP * 0.35, SP * 2); }
    }
  }

  // ---------- notes ----------
  drawEvent(e, x, f, now) {
    if (e.rest) return this.drawRest(e, x);
    const clef = e.clef, pos = clef === 'rhythm' ? 0 : staffPos(e.midi, clef);
    const y = this.y(pos, clef);
    let color = COLORS.ink;
    if (f?.state === 'hit') color = now - f.at < 300 ? COLORS.correct : COLORS.done;
    if (f?.state === 'hit' && f.timing === 'perfect' && now - f.at < 260) this.glow(x, y, 1 - (now - f.at) / 260);
    this.ledgers(x, pos, clef, color);
    this.head(x, y, e.dur, color);
    this.stem(x, y, pos, e.dur, color, clef);
    if (e.midi != null && isBlack(e.midi)) this.sharp(x, y, color);
    if (!f) return;
    const SP = this.SP, g = this.g;
    if (f.state === 'hit') {
      tick(g, x - SP * 0.4, this.staffTop(clef) - SP * 1.1, SP * 0.8, COLORS.correct);
      if (f.timing !== 'perfect') {   // early/late mark
        g.strokeStyle = COLORS.timing; g.lineWidth = 3;
        const side = f.delta < 0 ? -1 : 1;
        line(g, x + side * SP * 1.0, y, x + side * SP * 1.9, y);
      }
      if (f.short) { g.fillStyle = COLORS.timing; g.font = `bold ${SP * 0.9}px system-ui`; g.textAlign = 'center'; g.fillText('short', x, this.staffBottom(clef) + SP * 1.6); }
      if (f.name && now - f.at < 650) {
        g.globalAlpha = Math.min(1, (650 - (now - f.at)) / 250);
        g.fillStyle = COLORS.correct; g.font = `bold ${SP * 1.1}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(noteName(e.midi), x, Math.max(y, this.staffBottom(clef)) + SP * 2.2);
        g.globalAlpha = 1;
      }
    } else if (f.state === 'wrong') {
      ring(g, x, y, SP * 1.05, COLORS.wrong, false);
      if (clef !== 'rhythm' && f.played != null) {
        const pp = Math.max(-8, Math.min(16, staffPos(f.played, clef)));
        const py = this.y(pp, clef);
        this.ledgers(x + SP * 1.6, pp, clef, COLORS.wrong);
        xHead(g, x + SP * 1.6, py, SP * 0.5, COLORS.wrong);
      }
    } else if (f.state === 'miss') {
      ring(g, x, y, SP * 1.05, COLORS.wrong, true);
    }
  }

  head(x, y, dur, color) {
    const g = this.g, SP = this.SP;
    g.save(); g.translate(x, y); g.rotate(-0.35);
    g.beginPath(); g.ellipse(0, 0, SP * 0.62, SP * 0.44, 0, 0, Math.PI * 2);
    if (dur >= 2) { g.strokeStyle = color; g.lineWidth = SP * 0.16; g.stroke(); } else { g.fillStyle = color; g.fill(); }
    g.restore();
  }
  stem(x, y, pos, dur, color, clef) {
    if (dur >= 4) return;
    const g = this.g, SP = this.SP; g.strokeStyle = color; g.lineWidth = 1.5;
    const up = clef === 'rhythm' || pos < 4;
    if (up) line(g, x + SP * 0.56, y - SP * 0.1, x + SP * 0.56, y - SP * 3.4);
    else line(g, x - SP * 0.56, y + SP * 0.1, x - SP * 0.56, y + SP * 3.4);
  }
  ledgers(x, pos, clef, color) {
    if (clef === 'rhythm') return;
    const g = this.g, SP = this.SP; g.strokeStyle = color; g.lineWidth = 1.3;
    for (let p = -2; p >= pos; p -= 2) line(g, x - SP, this.y(p, clef), x + SP, this.y(p, clef));
    for (let p = 10; p <= pos; p += 2) line(g, x - SP, this.y(p, clef), x + SP, this.y(p, clef));
  }
  sharp(x, y, color) {
    const g = this.g, SP = this.SP; g.fillStyle = color; g.font = `${SP * 1.8}px "Segoe UI Symbol", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('♯', x - SP * 1.5, y);
  }
  drawRest(e, x) {
    const g = this.g, SP = this.SP, clef = this.clefs().includes(e.clef) ? e.clef : this.clefs()[0];
    const mid = clef === 'rhythm' ? this.y(0, 'rhythm') : this.y(4, clef);
    g.fillStyle = COLORS.ink; g.strokeStyle = COLORS.ink;
    if (e.dur >= 4) g.fillRect(x - SP * 0.6, mid - SP, SP * 1.2, SP * 0.5);          // whole rest hangs from a line
    else if (e.dur >= 2) g.fillRect(x - SP * 0.6, mid - SP * 0.5, SP * 1.2, SP * 0.5); // half rest sits on a line
    else {                                                                              // quarter rest
      g.lineWidth = SP * 0.28; g.lineCap = 'round'; g.beginPath();
      g.moveTo(x - SP * 0.3, mid - SP * 1.5); g.lineTo(x + SP * 0.3, mid - SP * 0.7);
      g.lineTo(x - SP * 0.25, mid - SP * 0.1); g.lineTo(x + SP * 0.3, mid + SP * 0.6);
      g.stroke(); g.lineWidth = SP * 0.22; g.beginPath();
      g.moveTo(x + SP * 0.3, mid + SP * 0.6); g.quadraticCurveTo(x - SP * 0.6, mid + SP * 0.4, x - SP * 0.1, mid + SP * 1.3); g.stroke();
      g.lineCap = 'butt';
    }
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
    if (this.kind === 'grand') line(g, this.SP * 0.8, this.staffTop('treble'), this.SP * 0.8, this.staffBottom('bass'));
    this.drawClefs(this.SP * 1.3);
    const n = notes.length, x0 = this.panel + this.SP * 3, span = this.W - x0 - this.SP * 3;
    notes.forEach((nt, i) => {
      const x = nt.x ?? (n === 1 ? x0 + span / 2 : x0 + (span * i) / Math.max(1, n - 1));
      this.drawEvent({ midi: nt.midi, clef: nt.clef, dur: nt.dur ?? 1, rest: !!nt.rest }, x, nt.f, now);
      if (nt.rest) { if (nt.label) this.label(x, nt.label, this.clefs()[0]); return; }
      const y = this.clefs().includes(nt.clef) ? this.y(nt.clef === 'rhythm' ? 0 : staffPos(nt.midi, nt.clef), nt.clef) : 0;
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
