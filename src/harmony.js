// Harmony chapters (24-27): the music starts from a chord progression. The left hand plays the chords
// (dyads, block triads in root position or in close inversions, broken chords, Alberti bass, waltz bass)
// and the right-hand melody fits them: chord tones on the strong beats, passing notes in between.
// Pure functions (tested in Node). The helpers that write melodies are passed in from generator.js.

/** The chords of C major used here, as pitch classes: root, 3rd, 5th. */
export const CHORD_PCS = { C: [0, 4, 7], Dm: [2, 5, 9], Em: [4, 7, 11], F: [5, 9, 0], G: [7, 11, 2], Am: [9, 0, 4] };
const EPS = 1e-6;
const ROOT_LOW = 41;            // F2: root-position chords have their root from F2 up to E3
const CLOSE_LOW = 45, CLOSE_HIGH = 59;   // close (inverted) chords stay between A2 and B3
const START = [48, 52, 55];      // C3 E3 G3: where close voice-leading starts

/** The next note above m with pitch class pc. */
const above = (m, pc) => m + 1 + ((((pc - (m + 1)) % 12) + 12) % 12);

/** Root position: root, 3rd and 5th stacked from the root. */
export function rootVoicing(sym) {
  const [r, t, f] = CHORD_PCS[sym];
  const root = ROOT_LOW + ((((r - ROOT_LOW) % 12) + 12) % 12);
  const third = above(root, t);
  return [root, third, above(third, f)];
}

/** The chord's three positions (root, 1st and 2nd inversion) inside the close range. */
export function inversions(sym) {
  const pcs = CHORD_PCS[sym], out = [];
  for (let k = 0; k < 3; k++) {
    const order = [pcs[k], pcs[(k + 1) % 3], pcs[(k + 2) % 3]];
    for (let low = CLOSE_LOW; low < CLOSE_LOW + 12; low++) {
      if (((low % 12) + 12) % 12 !== order[0]) continue;
      const b = above(low, order[1]), c = above(b, order[2]);
      if (c <= CLOSE_HIGH) out.push([low, b, c]);
    }
  }
  return out;
}

/** Close voice-leading: the position of `sym` that moves least from `prev` (the hand barely moves). */
export function closeVoicing(sym, prev = START) {
  let best = null, cost = Infinity;
  for (const v of inversions(sym)) {
    const c = v.reduce((t, m, i) => t + Math.abs(m - prev[i]), 0);
    if (c < cost - EPS) { best = v; cost = c; }
  }
  return best;
}

/** The chord per bar (one or two per bar) from the chapter's 4-bar phrases; a closed piece ends on C. */
export function progression(ch, rng, bars, open) {
  const out = [];
  while (out.length < bars) out.push(...rng.pick(ch.phrases));
  out.length = bars;
  if (!open) out[bars - 1] = 'C';
  return out.map(b => b.split(' '));
}

/**
 * Write a harmony piece into `events` (the right-hand rhythm is already there).
 * helpers: {melody, setPitch} from generator.js.
 */
export function harmonize(ch, { events, notes, rng, weights, bars, L, open, from }, { melody, setPitch }) {
  const prog = progression(ch, rng, bars, open);
  // which chord sounds at a beat
  const spans = [];
  prog.forEach((chords, bar) => chords.forEach((sym, k) => spans.push({ sym, start: bar * L + (k * L) / chords.length, dur: L / chords.length, bar })));
  const chordAt = beat => spans.find(s => beat >= s.start - EPS && beat < s.start + s.dur - EPS) ?? spans.at(-1);

  // 1. the right hand: a melody over the treble items that fits the chords
  const pool = ch.items.map((it, i) => ({ ...it, i })).filter(it => it.clef === 'treble').sort((a, b) => a.midi - b.midi);
  const strongEvery = L === 3 ? 3 : 2;   // the strong beats: 1 (and 3 in 4/4)
  const fit = (e, it) => {
    const s = chordAt(e.beat), tone = CHORD_PCS[s.sym].includes(it.midi % 12), pos = e.beat - s.bar * L;
    if (tone) return 1;
    const onBeat = Math.abs(pos - Math.round(pos)) < EPS, strong = onBeat && Math.round(pos) % strongEvery === 0;
    return strong || e.dur >= 2 || Math.abs(e.beat - s.start) < EPS ? 0.03 : onBeat ? 0.3 : 0.7;   // a passing note, never on a new chord
  };
  melody(pool, notes, rng, weights, ch.maxLeap ?? 2, { end: !open, from, home: ch.home?.treble ?? null, fit });
  events.forEach(e => { if (e.rest) e.clef = 'treble'; });

  // right-hand dyads: a 3rd or a 6th below, if it is a chord tone too
  const added = [];
  if (ch.rhDyads) for (const e of notes) {
    if (e.dur < 1 || rng.next() >= ch.rhDyads) continue;
    const at = pool.findIndex(it => it.midi === e.midi), tones = CHORD_PCS[chordAt(e.beat).sym];
    const opts = [at - 2, at - 5].filter(j => j >= 0 && tones.includes(pool[j].midi % 12));
    if (!opts.length || !tones.includes(e.midi % 12)) continue;
    const d = { beat: e.beat, dur: e.dur, rest: false, midi: null, clef: 'treble', bar: e.bar };
    setPitch(d, pool[rng.pick(opts)]);
    added.push(d);
  }

  // 2. the left hand plays the chords
  const pattern = rng.pick(ch.lhPatterns);
  const bassItem = midi => ch.items.find(it => it.clef === 'bass' && it.midi === midi) ?? { midi, clef: 'bass' };
  const lh = [];
  const put = (beat, dur, midis, bar) => midis.forEach(m => { const e = { beat, dur, rest: false, midi: null, clef: 'bass', bar }; setPitch(e, bassItem(m)); lh.push(e); });
  let prev = START;
  spans.forEach((s, k) => {
    const last = !open && k === spans.length - 1;
    const v = ch.voicing === 'close' ? (prev = closeVoicing(s.sym, prev)) : rootVoicing(s.sym);
    if (last) return put(s.start, s.dur, pattern === 'dyad' ? [v[0], v[2]] : v, s.bar);
    if (pattern === 'block' || pattern === 'dyad') {
      const notesOf = pattern === 'dyad' ? (rng.next() < 0.6 ? [v[0], v[2]] : [v[0], v[1]]) : v;   // a 5th or a 3rd
      const cells = (ch.lhCells ?? [[s.dur]]).filter(c => Math.abs(c.reduce((a, b) => a + b, 0) - s.dur) < EPS);
      let t = s.start;
      for (const d of cells.length ? rng.pick(cells) : [s.dur]) { put(t, d, notesOf, s.bar); t += d; }
    } else if (pattern === 'broken' || pattern === 'alberti') {
      const order = pattern === 'broken' ? [0, 1, 2, 1] : [0, 2, 1, 2];   // low-middle-high-middle, or low-high-middle-high
      for (let j = 0; j < Math.round(s.dur / 0.5); j++) put(s.start + j * 0.5, 0.5, [v[order[j % 4]]], s.bar);
    } else if (pattern === 'waltz') {
      // oom-pah-pah: the root low, then the 3rd and 5th together, twice
      put(s.start, 1, [v[0]], s.bar);
      for (let j = 1; j < s.dur; j++) put(s.start + j, 1, [v[1], v[2]], s.bar);
    }
  });
  events.push(...added, ...lh);
  events.sort((a, b) => a.beat - b.beat || (a.clef === b.clef ? (b.midi ?? 0) - (a.midi ?? 0) : a.clef === 'treble' ? -1 : 1));
  return prog;
}
