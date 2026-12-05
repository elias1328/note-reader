// Generates fresh, musical exercises so the player can never memorise them.
import { playable, unroll } from './notation.js';
import { makeRng } from './rng.js';
import { harmonize } from './harmony.js';

/**
 * @returns {{seed, bpm, chapter, beatsPerBar, bars, totalBeats, events: Array<{beat, dur, rest, midi, clef, bar}>}}
 * `weights` maps item index -> extra weight (weak notes come up more often).
 * `open`: a piece of an endless stream, so no closing whole note and no forced last note;
 * `from`: the pitch the previous piece ended on, so the melody carries on from there.
 * `variant`: for a chapter in several keys (ch.variants), which one; by default the seed picks.
 */
export function generate(ch, { seed = Date.now(), bpm = ch.tempos?.[0] ?? 60, weights = null, bars = ch.bars, open = false, from = null, variant = null } = {}) {
  const rng = makeRng(seed);
  if (ch.variants) ({ ch, weights } = inVariant(ch, weights, variant ?? rng.int(ch.variants.length)));
  if (ch.forms) return withForm(ch, { seed, bpm, weights, from }, rng);
  const time = ch.time ?? [4, 4], L = (time[0] * 4) / time[1];
  // 1. rhythm: one cell per bar, phrases of 4 bars end on a cadence cell
  const rhythm = [];
  for (let b = 0; b < bars; b++) {
    const last = !open && b === bars - 1, phraseEnd = b % 4 === 3;
    let cell = last ? (ch.finalCell ?? [L]) : phraseEnd ? rng.pick(ch.cadences) : rng.pick(ch.cells);
    if (b === 0 && cell[0] < 0) cell = rng.pick(ch.cells.filter(c => c[0] > 0)); // never start with a rest
    rhythm.push(cell);
  }
  const events = [];
  let beat = 0;
  rhythm.forEach((cell, bar) => {
    for (const v of cell) { events.push({ beat, dur: Math.abs(v), rest: v < 0, midi: null, clef: null, bar }); beat += Math.abs(v); }
  });
  const notes = events.filter(e => !e.rest);
  // 2. pitches
  if (ch.mode === 'rhythm') notes.forEach(e => { e.clef = 'rhythm'; });
  else if (ch.mode === 'landmarks') pickLandmarks(ch, notes, rng, weights, !open);
  else if (ch.mode === 'alternate') alternate(ch, notes, rng, weights, bars, open);
  else if (ch.mode === 'together') {
    const pool = clef => ch.items.map((it, i) => ({ ...it, i })).filter(it => it.clef === clef).sort((a, b) => a.midi - b.midi);
    melody(pool('treble'), notes, rng, weights, ch.maxLeap ?? 1, { end: !open, from, home: homeOf(ch, 'treble') });
    events.forEach(e => { if (e.rest) e.clef = 'treble'; });
    events.push(...leftHand(ch, events, pool('bass'), rng, weights, bars, L, open));
    events.sort((a, b) => a.beat - b.beat || (a.clef === 'treble' ? -1 : 1));
  }
  else if (ch.mode === 'harmony') harmonize(ch, { events, notes, rng, weights, bars, L, open, from }, { melody, setPitch });
  else melody(ch.items.map((it, i) => ({ ...it, i })).sort((a, b) => a.midi - b.midi), notes, rng, weights, ch.maxLeap ?? 1, { end: !open, from, home: homeOf(ch, ch.items[0]?.clef), leapy: ch.intervals });
  // rests are drawn on the staff of the hand that is playing around them (hands together: the right hand's)
  let clef = notes[0]?.clef;
  events.forEach(e => { if (e.rest) e.clef = e.clef ?? clef; else clef = e.clef; });
  // 3. ties (chapter 11 on): join a note to the next one, over the bar line or over the middle of the bar
  if (ch.ties) addTies(events, rng, ch.ties, L);
  return { seed, bpm, chapter: ch.id, beatsPerBar: L, time, key: ch.key ?? 0, variant: ch.variantIndex ?? null, ...(ch.keyName ? { keyName: ch.keyName } : {}), bars, totalBeats: beat, events };
}

/** One key of a chapter in several keys: its own items (weights follow the notes), key signature and home. */
export function inVariant(ch, weights, k) {
  const v = ch.variants[k % ch.variants.length], variantIndex = k % ch.variants.length;
  if (!v.items) return { ch: { ...ch, ...v, variants: null, variantIndex }, weights };   // same notes, another time or pattern
  const at = v.items.map(it => ch.items.findIndex(u => u.midi === it.midi && u.clef === it.clef));
  return { ch: { ...ch, ...v, variants: null, variantIndex }, weights: weights && Object.fromEntries(at.map((i, j) => [j, weights[i] ?? 0])) };
}

// ---------- the page (chapters 31-32): a form with repeats, and markings ----------
/** Bars a..b of a piece (renumbered from 0). */
function sliceBars(ex, a, b) {
  const evs = ex.events.filter(e => e.bar >= a && e.bar < b), shift = evs[0]?.beat ?? 0;
  return { ...ex, bars: b - a, totalBeats: evs.reduce((t, e) => Math.max(t, e.beat + e.dur), 0) - shift, events: evs.map(e => ({ ...e, beat: e.beat - shift, bar: e.bar - a })) };
}
/** Pieces one after another. */
function joinBars(...parts) {
  const out = { ...parts[0], events: [], bars: 0, totalBeats: 0 };
  for (const p of parts) {
    out.events.push(...p.events.map(e => ({ ...e, beat: e.beat + out.totalBeats, bar: e.bar + out.bars })));
    out.bars += p.bars; out.totalBeats += p.totalBeats;
  }
  return out;
}
const lastPitchOf = ex => ex.events.filter(e => !e.rest && e.clef === 'treble').at(-1)?.midi ?? null;

/**
 * A piece with a form, written as on a page and returned as played (see unroll):
 * repeat: 4 bars, played twice; volta: 1st and 2nd endings; dc: A (to Fine) B, D.C. al Fine;
 * binary: A and B, each repeated; long: 8 bars, then 8 more.
 */
function withForm(ch, opts, rng) {
  const plain = { ...ch, forms: null };
  let n = 0;
  const part = (bars, open, from = null) => generate(plain, { ...opts, seed: (opts.seed + 7919 * ++n) >>> 0, bars, open, from });
  const form = rng.pick(ch.forms), marks = [];
  let written;
  if (form === 'repeat') { written = part(4, false); marks[0] = { repStart: true }; marks[3] = { repEnd: true }; }
  else if (form === 'volta') {
    const a = part(4, false), first = part(1, true, lastPitchOf(sliceBars(a, 0, 3)));
    written = joinBars(sliceBars(a, 0, 3), first, sliceBars(a, 3, 4));
    marks[0] = { repStart: true }; marks[3] = { volta: 1, repEnd: true }; marks[4] = { volta: 2 };
  } else if (form === 'dc') {
    const a = part(4, false), b = part(4, true, lastPitchOf(a));
    written = joinBars(a, b); marks[3] = { fine: true }; marks[7] = { dc: true };
  } else if (form === 'binary') {
    const a = part(4, false), b = part(4, false, lastPitchOf(a));
    written = joinBars(a, b); marks[0] = { repStart: true }; marks[3] = { repEnd: true }; marks[4] = { repStart: true }; marks[7] = { repEnd: true };
  } else written = joinBars(part(8, true), part(8, false));
  written.barMarks = marks; written.form = form;
  if (ch.markings) addMarkings(written, rng);
  return unroll(written);
}

/** Dynamics at the start of each 4-bar phrase (and a change in the middle now and then), slurs over steps, staccato dots. */
function addMarkings(ex, rng) {
  const rh = ex.events.filter(e => e.clef === 'treble' && !e.rest), levels = ['p', 'mf', 'f'];
  let last = null;
  for (let b = 0; b < ex.bars; b += 2) {
    if (b % 4 && rng.next() < 0.6) continue;   // a new phrase always says how loud
    const first = rh.find(e => e.bar === b);
    if (!first) continue;
    const dyn = rng.pick(levels.filter(l => l !== last));
    first.dynMark = dyn; last = dyn;
    const lh = ex.events.find(e => e.clef === 'bass' && !e.rest && e.bar === b && e.beat === first.beat);
    if (lh) lh.dynMark = dyn;
  }
  // slurs: two to four notes moving by step inside a bar; staccato: some single quarters and eighths outside slurs
  for (let i = 0; i < rh.length - 1; i++) {
    const run = [rh[i]];
    while (run.length < 4 && rh[i + run.length] && rh[i + run.length].bar === rh[i].bar && Math.abs(rh[i + run.length].midi - run.at(-1).midi) <= 2 && rh[i + run.length].midi !== run.at(-1).midi && !rh[i + run.length].tie) run.push(rh[i + run.length]);
    if (run.length >= 2 && rng.next() < 0.35) { run[0].slur = 'start'; run.at(-1).slurEnd = true; i += run.length - 1; continue; }
    if (rh[i].dur <= 1 && !rh[i].tie && !rh[i + 1].tie && rng.next() < 0.2) rh[i].stacc = true;
  }
  const now = {};
  for (const e of ex.events) { if (e.rest) continue; if (e.dynMark) now[e.clef] = e.dynMark; if (now[e.clef]) e.dyn = now[e.clef]; }
}

const itemWeight = (weights, i) => 1 + (weights?.[i] ?? 0);
/** A note takes an item's pitch, staff and (for black keys) spelling. */
function setPitch(e, it) {
  e.midi = it.midi; e.clef = it.clef;
  if (it.spell != null) { e.spell = it.spell; e.alter = it.alter; } else { delete e.spell; delete e.alter; }
}

// How well two notes sound together, by the distance in semitones (octaves folded):
// unison/octave, 3rds, 5ths and 6ths sound good; 2nds, 7ths and the tritone clash.
const CONSONANCE = [1, 0.05, 0.15, 1, 1, 0.45, 0.05, 1, 1, 1, 0.15, 0.05];
// upper note first: a 4th above the bass is weaker than a 5th
const blend = (upper, lower) => CONSONANCE[(((upper - lower) % 12) + 12) % 12];

/**
 * Hands together: the left hand under a right-hand melody (already written in rhEvents).
 * Its rhythm comes from ch.lhCells (long notes in chapter 16, moving quarters in 17); each note is chosen
 * to sound good with everything the right hand plays during it, moving smoothly (at most ch.lhLeap steps),
 * and it ends on the home note.
 */
function leftHand(ch, rhEvents, pool, rng, weights, bars, L, open) {
  const out = [];
  let beat = 0;
  for (let bar = 0; bar < bars; bar++) {
    const last = !open && bar === bars - 1;
    const cell = last ? [L] : rng.pick(ch.lhCells);
    for (const d of cell) { out.push({ beat, dur: d, rest: false, midi: null, clef: 'bass', bar }); beat += d; }
  }
  const home = homeOf(ch, 'bass') ?? pool[0].midi, leap = ch.lhLeap ?? 2;
  let p = pool.findIndex(it => it.midi === home);
  out.forEach((e, k) => {
    const rh = rhEvents.filter(r => !r.rest && r.beat < e.beat + e.dur - 1e-6 && r.beat + r.dur > e.beat + 1e-6);
    if (k === out.length - 1 && !open) { setPitch(e, pool.find(it => it.midi === home) ?? { midi: home, clef: 'bass' }); return; }
    const opts = pool.map((it, j) => j).filter(j => k === 0 || Math.abs(j - p) <= leap);
    const w = opts.map(j => {
      // the note sounding when this one starts matters most; a repeated note is fine for long notes, less so for quarters
      const fit = rh.reduce((t, r) => t * (r.beat <= e.beat + 1e-6 ? blend(r.midi, pool[j].midi) ** 3 : 0.5 + blend(r.midi, pool[j].midi) / 2), 1);
      const move = k === 0 ? 1 : j === p ? (e.dur >= 2 ? 0.8 : 0.3) : Math.abs(j - p) === 1 ? 1 : 0.6;
      return Math.max(1e-4, fit) * move * itemWeight(weights, pool[j].i);
    });
    p = opts[rng.weighted(w)];
    setPitch(e, pool[p]);
  });
  return out;
}

/**
 * Tie some notes to the next note: the next note takes the same pitch and is held, not played again.
 * Only where a tie is how music is really written: across a bar line, or (in 4/4) across the middle of the bar.
 * Never the first or last note, never more than one tie in a row.
 */
export function addTies(events, rng, chance, L) {
  for (let i = 1; i < events.length - 2; i++) {
    const a = events[i], b = events[i + 1];
    if (a.rest || b.rest || a.tie || a.clef !== b.clef || b.beat + b.dur >= events.at(-1).beat + events.at(-1).dur) continue;
    const pos = b.beat - b.bar * L, overBar = b.bar !== a.bar, overMiddle = L === 4 && Math.abs(pos - 2) < 1e-6 && a.dur <= 1;
    if (!(overBar || overMiddle) || Math.abs(a.midi - b.midi) > 2 || rng.int(1000) / 1000 >= chance) continue;
    setPitch(b, a); b.tie = true;
    i++;   // the note after the tie is played normally
  }
}

/**
 * Stepwise melody over `pool` (sorted low to high), moving at most `maxLeap` items at a time,
 * ending on pool[0] (the C of the hand position).
 */
/** The note a chapter's music ends on (its home key), per staff; default: the lowest note. */
const homeOf = (ch, clef) => (typeof ch.home === 'object' ? ch.home?.[clef] : ch.home) ?? null;

// fit(e, item): how well an item suits note e (harmony chapters: chord tones on the beat), as a weight factor
function melody(pool, notes, rng, weights, maxLeap, { end = true, from = null, home = null, leapy = false, fit = null } = {}) {
  const n = pool.length;
  if (!notes.length) return;
  const idx = [];
  let p = rng.pick([0, 2, 4].filter(x => x < n));
  if (fit) p = rng.weighted(pool.map((it, x) => fit(notes[0], it) * (x < n / 2 + 1 ? 1 : 0.4)));
  if (from != null) {   // carry on from the previous note: start within one leap of it
    const near = pool.reduce((b, it, i) => (Math.abs(it.midi - from) < Math.abs(pool[b].midi - from) ? i : b), 0);
    const opts = [];
    for (let d = -maxLeap; d <= maxLeap; d++) if (near + d >= 0 && near + d < n && (n === 1 || near + d !== near)) opts.push(near + d);
    p = opts.length ? rng.pick(opts) : near;
  }
  for (let k = 0; k < notes.length; k++) {
    if (k > 0 && n > 1 && pool[p].lead && pool[p + 1]?.midi === pool[p].midi + 1 && rng.next() < 0.85) p++;   // a leading note goes home
    else if (k > 0 && n > 1) {
      const opts = [];
      for (let d = -maxLeap; d <= maxLeap; d++) if (p + d >= 0 && p + d < n) opts.push(p + d);
      // repeats are possible but less likely; steps are preferred over skips; weak notes come up more
      // (interval chapters: skips and leaps as often as steps)
      // (and seldom straight from G to G♯ or back: a chromatic slide sounds like a mistake)
      const slide = x => Math.abs(pool[x].midi - pool[p].midi) === 1 && (pool[x].lead ? pool[x].midi > pool[p].midi : pool[p].lead && pool[p].midi > pool[x].midi);
      const w = opts.map(x => (x === p ? (leapy ? 0.15 : 0.35) : Math.abs(x - p) === 1 ? (leapy ? 0.6 : 1) : leapy ? 1 : 0.45) * (slide(x) ? 0.1 : 1) * (fit ? fit(notes[k], pool[x]) : 1) * itemWeight(weights, pool[x].i));
      p = opts[rng.weighted(w)];
    }
    idx.push(p);
  }
  if (!end) { notes.forEach((e, k) => { setPitch(e, pool[idx[k]]); }); return; }
  const h = home != null ? pool.findIndex(it => it.midi === home) : -1;
  idx[idx.length - 1] = h >= 0 ? h : 0;
  const lim = Math.max(1, maxLeap);
  for (let k = idx.length - 2; k >= 0; k--) {
    const d = idx[k] - idx[k + 1];
    if (Math.abs(d) > lim) idx[k] = idx[k + 1] + Math.sign(d) * lim;
    if (pool[idx[k]].lead && idx[k + 1] === idx[k] - 1) idx[k] += idx[k] + 1 < n && idx[k] + 1 - idx[k + 1] <= lim ? 1 : -1;   // no G♯ down to G
  }
  notes.forEach((e, k) => { setPitch(e, pool[idx[k]]); });
}

// Both staves: two bars right hand (treble), two bars left hand (bass), ... ending in the right hand.
function alternate(ch, notes, rng, weights, bars, open = false) {
  const pools = { treble: [], bass: [] };
  ch.items.forEach((it, i) => pools[it.clef].push({ ...it, i }));
  for (const k in pools) pools[k].sort((a, b) => a.midi - b.midi);
  const segs = Math.ceil(bars / 2);
  for (let s = 0; s < segs; s++) {
    const clef = (segs - 1 - s) % 2 === 0 ? 'treble' : 'bass';
    const seg = notes.filter(e => Math.floor(e.bar / 2) === s);
    melody(pools[clef], seg, rng, weights, ch.maxLeap ?? 1, { end: !open, home: homeOf(ch, clef), leapy: ch.intervals });
  }
}

// Landmarks: one per beat, never the same item twice in a row, weak items more often, ending on middle C.
function pickLandmarks(ch, notes, rng, weights, end = true) {
  let prev = -1;
  const final = end ? ch.items.findIndex(it => it.clef === 'treble' && it.midi === 60) : -1;
  notes.forEach((e, k) => {
    let i;
    if (k === notes.length - 1 && final >= 0) i = final;
    else {
      const w = ch.items.map((_, j) => (j === prev || (k === notes.length - 2 && j === final) ? 0 : itemWeight(weights, j)));
      i = rng.weighted(w);
    }
    e.midi = ch.items[i].midi; e.clef = ch.items[i].clef; prev = i;
  });
}

/** Convert an exercise to timed notes for the judge (ms from beat 0). */
export function toTimedNotes(ex) {
  const beatMs = 60000 / ex.bpm;
  // tied notes are one key press, held for the whole tie
  return playable(ex).map(({ e, dur }, i) => ({
    id: i, t: e.beat * beatMs, durMs: dur * beatMs, midi: e.midi, clef: e.clef, bar: e.bar, hold: dur >= 2, event: e,
  }));
}
