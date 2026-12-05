// MIDI file import: read a Standard MIDI File, then write it out as a song (the text format in songs.js),
// so it can be practised and played like the built-in songs. Pure functions (tested in Node);
// the files themselves are kept in this browser only (IndexedDB, see samples.js), never uploaded.
import { spell, KEYS } from './music.js';

const LETTERS = 'CDEFGAB';
const EPS = 1e-6;

// ---------- reading the file ----------
/**
 * Parse a Standard MIDI File (format 0 or 1).
 * Returns {ppq, tracks: [{name, notes: [{tick, end, midi, vel, ch}]}], tempos: [{tick, us}], timeSigs: [{tick, n, d}], keySigs: [{tick, sf, mi}]}
 */
export function parseMidi(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  let p = 0;
  const str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b[p + i]); p += n; return s; };
  const u32 = () => { const v = (b[p] << 24 >>> 0) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3]; p += 4; return v; };
  const u16 = () => { const v = (b[p] << 8) | b[p + 1]; p += 2; return v; };
  const vlq = () => { let v = 0, c; do { c = b[p++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80 && p < b.length); return v; };
  if (b.length < 14 || str(4) !== 'MThd') throw new Error('This is not a MIDI file.');
  const hlen = u32(), format = u16(), ntrk = u16(), div = u16();
  p = 8 + hlen;
  if (div & 0x8000) throw new Error('This MIDI file uses SMPTE time, which is not supported.');
  const out = { format, ppq: div, tracks: [], tempos: [], timeSigs: [], keySigs: [] };
  for (let t = 0; t < ntrk && p < b.length; t++) {
    const id = str(4), len = u32(), end = Math.min(b.length, p + len);
    if (id !== 'MTrk') { p = end; continue; }
    const tr = { name: '', notes: [] }, open = new Map();
    let tick = 0, status = 0;
    while (p < end) {
      tick += vlq();
      let s = b[p];
      if (s & 0x80) { p++; if (s < 0xf0) status = s; } else s = status;   // running status
      if (s === 0xff) {
        const type = b[p++], l = vlq(), d = b.subarray(p, p + l); p += l;
        if (type === 0x03 && !tr.name) tr.name = String.fromCharCode(...d).trim();
        else if (type === 0x51 && l >= 3) out.tempos.push({ tick, us: (d[0] << 16) | (d[1] << 8) | d[2] });
        else if (type === 0x58 && l >= 2) out.timeSigs.push({ tick, n: d[0], d: 2 ** d[1] });
        else if (type === 0x59 && l >= 2) out.keySigs.push({ tick, sf: (d[0] << 24) >> 24, mi: d[1] });
        else if (type === 0x2f) break;
        continue;
      }
      if (s === 0xf0 || s === 0xf7) { p += vlq(); continue; }
      const kind = s & 0xf0, ch = s & 0x0f;
      const d1 = b[p++], d2 = kind === 0xc0 || kind === 0xd0 ? 0 : b[p++];
      const k = ch * 128 + d1;
      if (kind === 0x90 && d2 > 0) { if (!open.has(k)) open.set(k, []); open.get(k).push({ tick, midi: d1, vel: d2, ch }); }
      else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) {
        const n = open.get(k)?.shift();
        if (n) tr.notes.push({ ...n, end: tick });
      }
    }
    for (const list of open.values()) for (const n of list) tr.notes.push({ ...n, end: tick });   // never released
    tr.notes.sort((a, c) => a.tick - c.tick || a.midi - c.midi);
    out.tracks.push(tr);
    p = end;
  }
  return out;
}

/** The tracks worth showing: with notes, not drums (channel 10). */
export function noteTracks(m) {
  return m.tracks.map((t, i) => ({ i, name: t.name || `Track ${i + 1}`, notes: t.notes.filter(n => n.ch !== 9) }))
    .filter(t => t.notes.length)
    .map(t => ({ ...t, count: t.notes.length, avg: t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length,
      lo: Math.min(...t.notes.map(n => n.midi)), hi: Math.max(...t.notes.map(n => n.midi)) }));
}

/** Sensible first settings: the highest track for the right hand, the lowest for the left (one track: split at middle C). */
export function defaultOptions(m) {
  const ts = noteTracks(m).sort((a, c) => c.avg - a.avg);
  const hands = {};
  if (ts.length === 1) hands[ts[0].i] = 'split';
  else if (ts.length > 1) { hands[ts[0].i] = 'rh'; hands[ts.at(-1).i] = 'lh'; }
  const lastTick = Math.max(0, ...m.tracks.flatMap(t => t.notes.map(n => n.end)));
  const L = barLen(m);
  return { hands, grid: 0.25, from: 0, bars: Math.max(1, Math.ceil(lastTick / m.ppq / L - EPS)), bpm: tempoOf(m) };
}
const timeSigOf = m => { const t = m.timeSigs.find(x => x.tick === 0) ?? m.timeSigs[0]; return t ? [t.n, t.d] : [4, 4]; };
const barLen = m => { const [n, d] = timeSigOf(m); return (n * 4) / d; };
export const tempoOf = m => Math.round(60e6 / (m.tempos.find(x => x.tick === 0) ?? m.tempos[0] ?? { us: 500000 }).us);

// ---------- writing it as a song ----------
const VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25];
/** Split a length into written note values (tied), largest first: quarters and longer start on a beat, halves and longer on beat 1 or 3. */
export function splitDur(pos, dur, L = 4) {
  const out = [];
  const on = (x, k) => Math.abs(x / k - Math.round(x / k)) < EPS;   // x is a multiple of k beats
  // a note may not hide a beat it starts off (or, in 4/4, the middle of the bar), so the beats stay readable
  const fits = (p, v) => (v >= 1 || on(p, 1) || Math.floor(p + EPS) === Math.floor(p + v - EPS)) &&
    (v < 1 || on(p, 1)) && (v < 2 || on(p, 2)) && (L !== 4 || on(p, 2) || Math.floor(p / 2 + EPS) === Math.floor((p + v) / 2 - EPS));
  while (dur > EPS) {
    const v = VALUES.find(v => v <= dur + EPS && fits(pos, v)) ?? Math.min(dur, 0.25);
    out.push(v); pos += v; dur -= v;
  }
  return out;
}
const TOKEN = { 4: 'w', 3: 'h.', 2: 'h', 1.5: 'q.', 1: 'q', 0.75: 'e.', 0.5: 'e', 0.375: 's.', 0.25: 's' };
export function noteToken(midi, fifths) {
  const sp = spell(midi, fifths), letter = LETTERS[((sp.dia % 7) + 7) % 7];
  return `${letter}${sp.alter > 0 ? '#' : sp.alter < 0 ? 'b' : ''}${Math.floor(sp.dia / 7)}`;
}

/** One hand: [{start, end, midi}] (in beats, from 0) → the song text, bar by bar. */
export function handText(notes, total, L, fifths) {
  const onsets = [...new Set(notes.map(n => n.start))].sort((a, c) => a - c);
  // one chord per onset; a chord lasts until its longest note ends, or the next chord starts
  const chords = onsets.map((o, k) => {
    const ns = notes.filter(n => Math.abs(n.start - o) < EPS);
    const end = Math.min(Math.max(...ns.map(n => n.end)), onsets[k + 1] ?? Infinity, total);
    return { start: o, end, pitches: [...new Set(ns.map(n => n.midi))].sort((a, c) => a - c) };
  });
  const pieces = [];
  let t = 0;
  for (const c of [...chords, { start: total, end: total, pitches: null }]) {
    if (c.start > t + EPS) pieces.push({ start: t, end: c.start, pitches: null });   // a rest
    if (c.pitches) pieces.push(c);
    t = Math.max(t, c.end);
  }
  const toks = [];
  for (const pc of pieces) {
    let s = pc.start, first = true;
    while (s < pc.end - EPS) {
      const barEnd = (Math.floor(s / L + EPS) + 1) * L, segEnd = Math.min(pc.end, barEnd);
      for (const v of splitDur(s - Math.floor(s / L + EPS) * L, segEnd - s, L)) {
        const len = TOKEN[v] ?? 's';
        if (!pc.pitches) toks.push('r' + len);
        else {
          const names = pc.pitches.map(m => noteToken(m, fifths));
          toks.push(`${first ? '' : '~'}${names.length > 1 ? `[${names.join(' ')}]` : names[0]}${len}`);
        }
        first = false; s += v;
      }
      if (Math.abs(s - barEnd) < EPS && s < total - EPS) toks.push('|');
    }
  }
  return toks.join(' ');
}

/**
 * A parsed MIDI file as a song object (see songs.js).
 * opts: {hands: {trackIndex: 'rh'|'lh'|'split'|'off'}, grid (beats, 0.25 = sixteenths), from (first bar, 0-based), bars, bpm}
 */
export function midiToSong(m, opts, { id = 'midi', title = 'Imported MIDI' } = {}) {
  const [n, d] = timeSigOf(m), L = (n * 4) / d, q = opts.grid || 0.25;
  const ks = m.keySigs.find(x => x.tick === 0) ?? m.keySigs[0];
  const fifths = Math.max(-7, Math.min(7, ks?.sf ?? 0)), minor = !!ks?.mi;
  const keyName = Object.keys(KEYS).find(k => KEYS[k] === fifths && k.endsWith('m') === minor) ?? null;
  const from = (opts.from || 0) * L, total = Math.max(1, opts.bars || 1) * L;
  const round = x => Math.round(x / q) * q;
  const hands = { rh: [], lh: [] };
  m.tracks.forEach((t, i) => {
    const h = opts.hands?.[i];
    if (!h || h === 'off') return;
    for (const nt of t.notes) {
      if (nt.ch === 9) continue;
      const start = round(nt.tick / m.ppq) - from;
      if (start < -EPS || start >= total - EPS) continue;
      const end = Math.min(total, Math.max(start + q, round(nt.end / m.ppq) - from));
      const hand = h === 'split' ? (nt.midi >= 60 ? 'rh' : 'lh') : h;
      hands[hand].push({ start, end, midi: nt.midi });
    }
  });
  if (!hands.rh.length && !hands.lh.length) throw new Error('No notes in the chosen tracks and bars.');
  return {
    id, title, composer: 'Your MIDI file', chapter: null, imported: true,
    key: keyName ?? 'C', fifths, time: [n, d], bpm: opts.bpm || tempoOf(m),
    ...(hands.rh.length ? { rh: handText(hands.rh, total, L, fifths) } : {}),
    ...(hands.lh.length ? { lh: handText(hands.lh, total, L, fifths) } : {}),
  };
}
