// Generates fresh, musical exercises so the player can never memorise them.
import { makeRng } from './rng.js';
import { dia } from './music.js';

/**
 * @returns {{seed, bpm, chapter, beatsPerBar, bars, totalBeats, events: Array<{beat, dur, rest, midi, clef, bar}>}}
 * `weights` maps item index -> extra weight (weak notes come up more often).
 */
export function generate(ch, { seed = Date.now(), bpm = ch.tempos[0], weights = null, bars = ch.bars } = {}) {
  const rng = makeRng(seed);
  // 1. rhythm: one cell per bar, phrases of 4 bars end on a cadence cell
  const rhythm = [];
  for (let b = 0; b < bars; b++) {
    const last = b === bars - 1, phraseEnd = b % 4 === 3;
    let cell = last ? [4] : phraseEnd ? rng.pick(ch.cadences) : rng.pick(ch.cells);
    if (b === 0 && cell[0] < 0) cell = [1, 1, 1, 1]; // never start with a rest
    rhythm.push(cell);
  }
  const events = [];
  let beat = 0;
  rhythm.forEach((cell, bar) => {
    for (const v of cell) {
      events.push({ beat, dur: Math.abs(v), rest: v < 0, midi: null, clef: null, bar });
      beat += Math.abs(v);
    }
  });
  const notes = events.filter(e => !e.rest);
  // 2. pitches
  if (ch.rhythmOnly) {
    notes.forEach(e => { e.midi = null; e.clef = 'rhythm'; });
  } else if (ch.id === 1) {
    pickLandmarks(ch, notes, rng, weights);
  } else {
    stepMelody(ch, notes, rng, weights);
  }
  return { seed, bpm, chapter: ch.id, beatsPerBar: 4, bars, totalBeats: beat, events };
}

function itemWeight(weights, i) { return 1 + (weights?.[i] ?? 0); }

// Chapter 1: one landmark per beat, never the same item twice in a row, weak items more often.
function pickLandmarks(ch, notes, rng, weights) {
  let prev = -1;
  const final = ch.items.findIndex(it => it.clef === 'treble' && it.midi === 60);
  notes.forEach((e, k) => {
    let i;
    if (k === notes.length - 1) i = final;
    else {
      const w = ch.items.map((_, j) => (j === prev || (k === notes.length - 2 && j === final) ? 0 : itemWeight(weights, j)));
      i = rng.weighted(w);
    }
    e.midi = ch.items[i].midi; e.clef = ch.items[i].clef; prev = i;
  });
}

// Chapter 2: stepwise melody inside the item range, ending on the lowest item (C).
function stepMelody(ch, notes, rng, weights) {
  const n = ch.items.length;
  const idx = [];
  let p = rng.pick([0, 2, 4].filter(x => x < n));
  for (let k = 0; k < notes.length; k++) {
    if (k > 0) {
      const opts = [p - 1, p, p + 1].filter(x => x >= 0 && x < n);
      // prefer moving over repeating; weak notes are more likely targets
      const w = opts.map(x => (x === p ? 0.35 : 1) * itemWeight(weights, x));
      p = opts[rng.weighted(w)];
    }
    idx.push(p);
  }
  // end on the tonic, and repair backwards so every move stays a step
  idx[idx.length - 1] = 0;
  for (let k = idx.length - 2; k >= 0; k--) {
    const d = idx[k] - idx[k + 1];
    if (Math.abs(d) > 1) idx[k] = idx[k + 1] + Math.sign(d);
  }
  notes.forEach((e, k) => { e.midi = ch.items[idx[k]].midi; e.clef = ch.items[idx[k]].clef; });
}

/** Convert an exercise to timed notes for the judge (ms from beat 0). */
export function toTimedNotes(ex) {
  const beatMs = 60000 / ex.bpm;
  return ex.events.filter(e => !e.rest).map((e, i) => ({
    id: i, t: e.beat * beatMs, durMs: e.dur * beatMs, midi: e.midi, clef: e.clef, bar: e.bar,
    hold: e.dur >= 2, event: e,
  }));
}

export const diatonicDistance = (a, b) => Math.abs(dia(a) - dia(b));
