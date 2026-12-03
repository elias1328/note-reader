// Draws real notation on a canvas: staves, clefs, notes, rests, ledger lines and play feedback.
// The music scrolls at a constant speed (each beat takes the same width), so every note reaches the
// line exactly on its beat and the motion itself keeps time, like any rhythm game.
import { staffPos, noteName, isBlack, defaultClef } from './music.js';

export const COLORS = {
  paper: '#F7F3EA', ink: '#141414', done: '#9C9A94',
  correct: '#0072B2', wrong: '#D55E00', timing: '#E69F00', gold: '#E2B23A', playhead: 'rgba(0,114,178,0.35)',
};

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
    this.U = this.SP * 3.8;                       // width of one beat (constant: the scroll speed never changes)
    this.panel = this.SP * (this.kind === 'grand' ? 4.8 : 4.2);   // fixed clef area on the left (the grand staff's clefs sit further in, after the brace)
    this.playX = Math.max(this.panel + this.SP * 3, this.W * 0.28);
    if (this.ex) this.layout(this.ex);
  }

  y(pos, clef) { return clef === 'rhythm' ? this.bottom.rhythm : this.bottom[clef] - (pos * this.SP) / 2; }

  // ---------- layout of a scrolling exercise ----------
  layout(ex) {
    this.ex = ex;
    const m = this.SP * 1.6;                      // note head sits this far into its slot
    const x0 = this.SP * 3.2;                     // room for the time signature
    this.slots = ex.events.map(e => ({ x: x0 + e.beat * this.U, w: e.dur * this.U, head: x0 + m + e.beat * this.U, e }));
    this.barX = [];
    this.slots.forEach((s, i) => { const nx = this.slots[i + 1]; if (!nx || nx.e.bar !== s.e.bar) this.barX.push({ x: s.x + s.w, bar: s.e.bar }); });
    this.firstHead = this.slots[0].head;
    this.fillRests = this.kind === 'grand' ? silentRests(ex, this.slots) : [];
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
    // the staff that is silent still shows its rests (a whole rest for an empty bar)
    for (const r of this.fillRests) { const x = X(r.x); if (x > this.panel - 40 && x < this.W + 40) this.drawRest(r, x); }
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
   * A key you played, drawn where it really is: on its own staff (grand staff), with ledger lines and a sharp.
   * Notes more than 4 ledger lines away are not squeezed onto the staff (that would put them in the wrong place):
   * their name is written instead, with an arrow pointing the way.
   */
  playedMark(midi, x, color, cross) {
    const clef = this.clefFor(midi);
    if (clef === 'rhythm') return;
    const g = this.g, SP = this.SP, pos = staffPos(midi, clef);
    if (pos < -8 || pos > 16) {
      const up = pos > 16, y = up ? this.staffTop(clef) - SP * 3.2 : this.staffBottom(clef) + SP * 3.2;   // clear of written notes on ledger lines
      g.fillStyle = color; g.font = `bold ${SP * 1.05}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${noteName(midi)} ${up ? '↑' : '↓'}`, x, y);
      return;
    }
    const y = this.y(pos, clef);
    this.ledgers(x, pos, clef, color);
    if (cross) xHead(g, x, y, SP * 0.5, color); else this.head(x, y, 1, color);
    if (isBlack(midi)) this.sharp(x, y, color);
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
    // each digit is exactly two spaces tall: the top one fills the upper half of the staff, the bottom one the lower half
    for (const c of this.clefs()) {
      if (c === 'rhythm') { fitDigit(g, '4', x, this.y(0, c) - SP * 2, SP * 2); fitDigit(g, '4', x, this.y(0, c), SP * 2); continue; }
      fitDigit(g, '4', x, this.y(8, c), SP * 2); fitDigit(g, '4', x, this.y(4, c), SP * 2);
    }
  }

  /** Fixed left panel with clefs (notes scroll underneath it). */
  drawPanel() {
    const g = this.g, SP = this.SP;
    const fade = SP * 1.5;   // notes that have been played fade out before they reach the clef
    const grad = g.createLinearGradient(this.panel, 0, this.panel + fade, 0);
    grad.addColorStop(0, COLORS.paper); grad.addColorStop(1, 'rgba(247,243,234,0)');
    g.fillStyle = COLORS.paper; g.fillRect(0, 0, this.panel, this.H);
    g.fillStyle = grad; g.fillRect(this.panel, 0, fade, this.H);
    this.drawStaffLines(0, this.panel + fade);
    g.strokeStyle = COLORS.ink; g.lineWidth = 1.3;
    if (this.kind === 'grand') this.system();
    this.drawClefs(this.kind === 'grand' ? SP * 1.6 : SP * 1.3);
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
      // the key you played, as a ✕ on the staff where that note really is (right of the written note)
      if (clef !== 'rhythm' && f.played != null) this.playedMark(f.played, x + SP * (isBlack(f.played) ? 3 : 1.6), COLORS.wrong, true);
    } else if (f.state === 'miss') {
      ring(g, x, y, SP * 1.05, COLORS.wrong, true);
    }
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
  stem(x, y, pos, dur, color, clef) {
    if (dur >= 4) return;
    const g = this.g, SP = this.SP; g.strokeStyle = color; g.lineWidth = Math.max(1.5, SP * 0.09);
    const up = clef === 'rhythm' || pos < 4;
    const mid = clef === 'rhythm' ? y : this.y(4, clef);
    // standard length is 3.5 spaces; notes far outside the staff get a stem that reaches the middle line
    if (up) line(g, x + SP * 0.56, y - SP * 0.1, x + SP * 0.56, Math.min(y - SP * 3.5, mid));
    else line(g, x - SP * 0.56, y + SP * 0.1, x - SP * 0.56, Math.max(y + SP * 3.5, mid));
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
    if (e.dur >= 4) g.fillRect(x - SP * 0.6, clef === 'rhythm' ? mid : mid - SP, SP * 1.2, SP * 0.5);   // whole rest hangs from a line (the 4th, or the single rhythm line)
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
    if (this.kind === 'grand') this.system();
    this.drawClefs(this.kind === 'grand' ? this.SP * 1.6 : this.SP * 1.3);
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
