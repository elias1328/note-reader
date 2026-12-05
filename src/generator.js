// Generates fresh, musical exercises so the player can never memorise them.
import { playable } from './notation.js';
import { makeRng } from './rng.js';

/**
 * @returns {{seed, bpm, chapter, beatsPerBar, bars, totalBeats, events: Array<{beat, dur, rest, midi, clef, bar}>}}
 * `weights` maps item index -> extra weight (weak notes come up more often).
 * `open`: a piece of an endless stream, so no closing whole note and no forced last note;
 * `from`: the pitch the previous piece ended on, so the melody carries on from there.
 */
export function generate(ch, { seed = Date.now(), bpm = ch.tempos?.[0] ?? 60, weights = null, bars = ch.bars, open = false, from = null } = {}) {
  const rng = makeRng(seed);
  // 1. rhythm: one cell per bar, phrases of 4 bars end on a cadence cell
  const rhythm = [];
  for (let b = 0; b < bars; b++) {
    const last = !open && b === bars - 1, phraseEnd = b % 4 === 3;
    let cell = last ? [4] : phraseEnd ? rng.pick(ch.cadences) : rng.pick(ch.cells);
    if (b === 0 && cell[0] < 0) cell = [1, 1, 1, 1]; // never start with a rest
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
  else melody(ch.items.map((it, i) => ({ ...it, i })).sort((a, b) => a.midi - b.midi), notes, rng, weights, ch.maxLeap ?? 1, { end: !open, from });
  // rests are drawn on the staff of the hand that is playing around them
  let clef = notes[0]?.clef;
  events.forEach(e => { if (e.rest) e.clef = clef; else clef = e.clef; });
  return { seed, bpm, chapter: ch.id, beatsPerBar: 4, bars, totalBeats: beat, events };
}

const itemWeight = (weights, i) => 1 + (weights?.[i] ?? 0);

/**
 * Stepwise melody over `pool` (sorted low to high), moving at most `maxLeap` items at a time,
 * ending on pool[0] (the C of the hand position).
 */
function melody(pool, notes, rng, weights, maxLeap, { end = true, from = null } = {}) {
  const n = pool.length;
  if (!notes.length) return;
  const idx = [];
  let p = rng.pick([0, 2, 4].filter(x => x < n));
  if (from != null) {   // carry on from the previous note: start within one leap of it
    const near = pool.reduce((b, it, i) => (Math.abs(it.midi - from) < Math.abs(pool[b].midi - from) ? i : b), 0);
    const opts = [];
    for (let d = -maxLeap; d <= maxLeap; d++) if (near + d >= 0 && near + d < n && (n === 1 || near + d !== near)) opts.push(near + d);
    p = opts.length ? rng.pick(opts) : near;
  }
  for (let k = 0; k < notes.length; k++) {
    if (k > 0 && n > 1) {
      const opts = [];
      for (let d = -maxLeap; d <= maxLeap; d++) if (p + d >= 0 && p + d < n) opts.push(p + d);
      // repeats are possible but less likely; steps are preferred over skips; weak notes come up more
      const w = opts.map(x => (x === p ? 0.35 : Math.abs(x - p) === 1 ? 1 : 0.45) * itemWeight(weights, pool[x].i));
      p = opts[rng.weighted(w)];
    }
    idx.push(p);
  }
  if (!end) { notes.forEach((e, k) => { e.midi = pool[idx[k]].midi; e.clef = pool[idx[k]].clef; }); return; }
  idx[idx.length - 1] = 0;
  const lim = Math.max(1, maxLeap);
  for (let k = idx.length - 2; k >= 0; k--) {
    const d = idx[k] - idx[k + 1];
    if (Math.abs(d) > lim) idx[k] = idx[k + 1] + Math.sign(d) * lim;
  }
  notes.forEach((e, k) => { e.midi = pool[idx[k]].midi; e.clef = pool[idx[k]].clef; });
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
    melody(pools[clef], seg, rng, weights, ch.maxLeap ?? 1, { end: !open });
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
