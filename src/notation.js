// Engraving decisions, without drawing: where each note sits, which accidental it needs, its shape
// (note value and dots), which notes form a chord, stem directions, beams and ties.
// Pure functions, so the rules of notation can be tested in Node.
import { spell, posOfDia, keyAlter, letterOf } from './music.js';

const BASES = [4, 2, 1, 0.5, 0.25];
const EPS = 1e-6;

/** A duration in beats as a written note value: base (4 = whole ... 0.25 = sixteenth) and dots. */
export function shape(dur) {
  for (const base of BASES) {
    if (Math.abs(dur - base) < EPS) return { base, dots: 0 };
    if (Math.abs(dur - base * 1.5) < EPS) return { base, dots: 1 };
  }
  return { base: BASES.find(b => b <= dur + EPS) ?? 0.25, dots: 0 };
}

export const timeOf = ex => ex.time ?? [ex.beatsPerBar ?? 4, 4];
/** Bar length in beats (a beat = a quarter note). */
export const barBeats = ex => ex.beatsPerBar ?? 4;
/** Beat where each bar starts, then the end. A pickup (upbeat) makes a short first bar. */
export function barStarts(ex) {
  const L = barBeats(ex), out = [];
  let b = 0;
  if (ex.pickup) { out.push(0); b = ex.pickup; }
  while (b < ex.totalBeats - EPS) { out.push(b); b += L; }
  out.push(ex.totalBeats);
  return out;
}
/** Beams group notes by the beat (or by the whole bar in x/8 time, where the beat is a dotted quarter). */
const beamUnit = ex => ex.beamUnit ?? (timeOf(ex)[1] === 8 ? barBeats(ex) : 1);

const ACC = { 1: '#', [-1]: 'b', 0: 'n' };

/**
 * Engrave an exercise or song.
 * notes[i] (per event): {pos, dia, alter, acc: '#'|'b'|'n'|null, base, dots, group}
 * groups: chords [{beat, clef, idx, base, dots, up, beam}] (rests are not in groups)
 * beams: [{clef, groups: [g...], up}]; ties: [[fromEvent, toEvent]]; fullBar: Set of rest events that fill a bar.
 */
export function engrave(ex) {
  const fifths = ex.key || 0, ev = ex.events;
  const notes = ev.map(() => null), groups = [], ties = [], fullBar = new Set();
  const starts = barStarts(ex);
  const barSpan = bar => [starts[bar] ?? 0, starts[bar + 1] ?? ex.totalBeats];
  // accidentals: the key signature, then whatever has been written earlier in the same bar (per staff and line)
  let memoBar = -1, memo = new Map();
  ev.forEach((e, i) => {
    const sh = shape(e.dur);
    if (e.rest) {
      const [a, b] = barSpan(e.bar);
      if (Math.abs(e.beat - a) < EPS && Math.abs(e.dur - (b - a)) < EPS && Math.abs(b - a - barBeats(ex)) < EPS) fullBar.add(i);   // not a pickup
      notes[i] = { ...sh, rest: true };
      return;
    }
    if (e.bar !== memoBar) { memoBar = e.bar; memo = new Map(); }
    const sp = e.spell != null ? { dia: e.spell, alter: e.alter ?? 0 } : e.midi != null ? spell(e.midi, fifths) : { dia: 0, alter: 0 };
    const pos = e.clef === 'rhythm' ? 0 : posOfDia(sp.dia, e.clef), k = `${e.clef}:${sp.dia}`;
    const prevailing = memo.has(k) ? memo.get(k) : keyAlter(letterOf(sp.dia), fifths);
    const acc = !e.tie && sp.alter !== prevailing ? ACC[sp.alter] : null;
    memo.set(k, sp.alter);
    notes[i] = { pos, dia: sp.dia, alter: sp.alter, acc, ...sh, group: -1 };
  });
  // chords: notes of one staff that start together with the same length
  ev.forEach((e, i) => {
    if (e.rest) return;
    const g = groups.findLast(g => g.clef === e.clef && Math.abs(g.beat - e.beat) < EPS && Math.abs(g.dur - e.dur) < EPS);
    if (g) { g.idx.push(i); notes[i].group = groups.indexOf(g); return; }
    notes[i].group = groups.length;
    groups.push({ beat: e.beat, dur: e.dur, clef: e.clef, idx: [i], base: notes[i].base, dots: notes[i].dots, beam: -1 });
  });
  for (const g of groups) {
    const ps = g.idx.map(i => notes[i].pos);
    g.lo = Math.min(...ps); g.hi = Math.max(...ps);
    g.up = g.clef === 'rhythm' || (g.lo + g.hi) / 2 < 4;   // the note furthest from the middle line decides
  }
  // beams: eighths and shorter, back to back in one staff, inside one beat (no rest between)
  const unit = beamUnit(ex), beams = [];
  const unitKey = g => { const e = ev[g.idx[0]], [a] = barSpan(e.bar); return `${e.bar}:${Math.floor((g.beat - a) / unit + EPS)}`; };
  const byClef = {};
  groups.forEach((g, gi) => (byClef[g.clef] ??= []).push(gi));
  for (const list of Object.values(byClef)) {
    let run = [];
    const flush = () => { if (run.length >= 2) beams.push({ clef: groups[run[0]].clef, groups: run }); run = []; };
    list.forEach(gi => {
      const g = groups[gi];
      if (g.base >= 1) { flush(); return; }
      const prev = run.length ? groups[run.at(-1)] : null;
      const restBetween = prev && ev.some(e => e.rest && e.clef === g.clef && e.beat > prev.beat + EPS && e.beat < g.beat - EPS);
      if (prev && (Math.abs(prev.beat + prev.dur - g.beat) > EPS || unitKey(prev) !== unitKey(g) || restBetween)) flush();
      run.push(gi);
    });
    flush();
  }
  beams.forEach((b, bi) => {
    const ps = b.groups.flatMap(gi => groups[gi].idx.map(i => notes[i].pos));
    b.up = b.clef === 'rhythm' || (Math.min(...ps) + Math.max(...ps)) / 2 < 4;
    b.groups.forEach(gi => { groups[gi].beam = bi; groups[gi].up = b.up; });
  });
  // ties: a tied note continues the same pitch on the same staff that ends where it starts
  ev.forEach((e, i) => {
    if (!e.tie || e.rest) return;
    for (let j = i - 1; j >= 0; j--) {
      const p = ev[j];
      if (!p.rest && p.clef === e.clef && p.midi === e.midi && Math.abs(p.beat + p.dur - e.beat) < EPS) { ties.push([j, i]); break; }
    }
  });
  return { notes, groups, beams, ties, fullBar, starts };
}

/** Notes that are played (not rests, not tied continuations), merged with their ties: for judging. */
export function playable(ex) {
  const out = [];
  ex.events.forEach((e, i) => {
    if (e.rest) return;
    if (e.tie) {
      const p = out.findLast(n => n.e.clef === e.clef && n.e.midi === e.midi && Math.abs(n.end - e.beat) < EPS);
      if (p) { p.dur += e.dur; p.end += e.dur; return; }
    }
    out.push({ e, i, dur: e.dur, end: e.beat + e.dur });
  });
  return out;
}
