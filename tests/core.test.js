import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, WINDOWS } from '../src/chapters.js';
import { generate, toTimedNotes } from '../src/generator.js';
import { Judge } from '../src/judge.js';
import { Scorer, summarize, isGatePass, grade } from '../src/score.js';
import { Store } from '../src/stats.js';
import { dia, noteName, fromName, staffPos, stepWhite } from '../src/music.js';

test('music helpers', () => {
  assert.equal(noteName(60), 'C4');
  assert.equal(fromName('G4'), 67);
  assert.equal(staffPos(64, 'treble'), 0);   // E4 = bottom line of treble
  assert.equal(staffPos(77, 'treble'), 8);   // F5 = top line
  assert.equal(staffPos(53, 'bass'), 6);     // F3 = the bass-clef "F line" (4th line)
  assert.equal(staffPos(60, 'treble'), -2);  // middle C: first ledger line below treble
  assert.equal(staffPos(60, 'bass'), 10);    // middle C: first ledger line above bass
  assert.equal(stepWhite(64, 1), 65);
  assert.equal(stepWhite(60, -1), 59);
});

test('generator: 1000 seeds per chapter obey the rules', () => {
  for (const ch of CHAPTERS) {
    const allowed = new Set((ch.items || []).map(i => `${i.clef}:${i.midi}`));
    for (let seed = 1; seed <= 1000; seed++) {
      const ex = generate(ch, { seed });
      const hands = ch.mode === 'together' || ch.mode === 'harmony' ? 2 : 1;   // hands together: each hand fills every bar
      const perBar = new Array(ex.bars).fill(0), struck = new Set();
      ex.events.forEach(e => { const k = `${e.clef}:${e.beat}`; if (!struck.has(k)) perBar[e.bar] += e.dur; struck.add(k); });   // a chord counts once
      assert.ok(perBar.every(b => Math.abs(b - hands * ex.beatsPerBar) < 1e-9), `bar sums ${perBar}`);
      assert.equal(ex.events[0].rest, false, 'never starts with a rest');
      const notes = ex.events.filter(e => !e.rest);
      if (ch.mode === 'rhythm') continue;
      notes.forEach(e => assert.ok(allowed.has(`${e.clef}:${e.midi}`), `ch ${ch.id}: note ${e.clef}:${e.midi} not allowed`));
      const v = { ...ch, ...(ch.variants?.[ex.variant] ?? {}) };   // a chapter in several keys or times: this piece's
      const home = typeof v.home === 'object' ? v.home?.[notes.at(-1).clef] : v.home;
      const low = home ?? Math.min(...v.items.filter(i => i.clef === notes.at(-1).clef).map(i => i.midi));
      if (ch.mode === 'landmarks') assert.equal(notes.at(-1).midi, 60, 'landmarks end on middle C');
      else assert.equal(notes.at(-1).midi, low, `ch ${ch.id} ends on the C of the hand position`);
      if (ch.mode === 'alternate') assert.equal(notes.at(-1).clef, 'treble', 'ends in the right hand');
      if (ch.mode === 'landmarks') for (let i = 1; i < notes.length; i++) assert.ok(notes[i].midi !== notes[i - 1].midi || notes[i].clef !== notes[i - 1].clef, 'no immediate repeat');
      if (ch.mode === 'melody' || ch.mode === 'alternate') {
        for (let i = 1; i < notes.length; i++) {
          if (notes[i].clef !== notes[i - 1].clef) continue;   // hand change
          assert.ok(Math.abs(dia(notes[i].midi) - dia(notes[i - 1].midi)) <= Math.max(1, ch.maxLeap) + (notes[i - 1].tie ? 1 : 0), `ch ${ch.id}: leap too big`);   // a tie can stretch the next leap by one step
        }
      }
      ex.events.filter(e => e.rest).forEach(e => assert.ok(e.clef, 'rests have a staff'));
    }
  }
});

test('curriculum: every new note belongs to its chapter, one small step at a time', () => {
  for (const ch of CHAPTERS.filter(c => c.items)) {
    for (const n of ch.newNotes) assert.ok(ch.items.some(i => i.midi === fromName(n)), `${ch.name}: ${n}`);
    // at most 3 new notes, or 5 when the chapter teaches them from landmarks (each new note within 2 steps of one)
    if (ch.landmarks) for (const n of ch.newNotes) assert.ok(ch.landmarks.some(l => Math.abs(dia(fromName(l)) - dia(fromName(n))) <= 2), `${ch.name}: ${n} is near a landmark`);
    // (the same note in both hands, like F♯4 and F♯3 in G major, counts once)
    assert.ok(new Set(ch.newNotes.map(n => n.replace(/-?\d+$/, ''))).size <= (ch.landmarks ? 5 : 3), `${ch.name} introduces too many new notes`);
  }
});

test('generator: same seed gives the same music, different seeds differ', () => {
  const ch = CHAPTERS[2];
  assert.deepEqual(generate(ch, { seed: 7 }), generate(ch, { seed: 7 }));
  const a = generate(ch, { seed: 7 }).events.map(e => e.midi).join();
  const b = generate(ch, { seed: 8 }).events.map(e => e.midi).join();
  assert.notEqual(a, b);
});

test('generator: weak notes appear more often', () => {
  const ch = CHAPTERS[8];
  let plain = 0, weighted = 0;
  for (let s = 1; s <= 200; s++) {
    plain += generate(ch, { seed: s }).events.filter(e => e.midi === 53).length;
    weighted += generate(ch, { seed: s, weights: { 1: 4 } }).events.filter(e => e.midi === 53).length;
  }
  assert.ok(weighted > plain * 1.8, `${weighted} vs ${plain}`);
});

// ---- judge ----
const ex = generate(CHAPTERS[3], { seed: 42, bpm: 80 });
const notes = toTimedNotes(ex);
function play(judge, presses) {
  const evs = [];
  for (const p of presses) { evs.push(...judge.update(p.t)); evs.push(judge.noteOn(p.midi, p.t)); if (p.off) { const o = judge.noteOff(p.midi, p.off); if (o) evs.push(o); } }
  evs.push(...judge.update(1e9));
  return evs;
}

test('judge: perfect play is 100%', () => {
  const j = new Judge(notes, { windows: WINDOWS });
  play(j, notes.map(n => ({ midi: n.midi, t: n.t, off: n.t + n.durMs * 0.9 })));
  const s = summarize(j.results);
  assert.equal(s.accuracy, 100); assert.equal(s.grade, 'S'); assert.ok(isGatePass(s));
});

test('judge: consistently 80 ms late -> all hits, "great", lateness reported', () => {
  const j = new Judge(notes, { windows: WINDOWS });
  play(j, notes.map(n => ({ midi: n.midi, t: n.t + 80, off: n.t + n.durMs })));
  const s = summarize(j.results);
  assert.equal(s.pitchPct, 100);
  assert.ok(j.results.every(r => r.timing === 'great'));
  assert.equal(s.medianDelta, 80);
});

test('judge: wrong note, then correcting it, costs that note but nothing more', () => {
  const j = new Judge(notes, { windows: WINDOWS });
  const n0 = notes[0];
  const wrongMidi = n0.midi === 60 ? 62 : 60;
  const e1 = j.noteOn(wrongMidi, n0.t + 10);
  const e2 = j.noteOn(n0.midi, n0.t + 150);
  assert.equal(e1.kind, 'wrong'); assert.equal(e1.index, 0);
  assert.equal(e2.kind, 'correction');
  assert.equal(j.results[0].kind, 'wrong');
});

test('judge: nothing played -> misses; random key far from notes -> stray', () => {
  const j = new Judge(notes, { windows: WINDOWS });
  const e = j.noteOn(60, -1000);
  assert.equal(e.kind, 'stray');
  const misses = j.update(1e9);
  assert.equal(misses.length, notes.length);
});

test('judge: releasing a long note too early is "short"', () => {
  const longIdx = notes.findIndex(n => n.hold);
  assert.ok(longIdx >= 0);
  const j = new Judge(notes, { windows: WINDOWS });
  const n = notes[longIdx];
  j.first = longIdx;
  j.noteOn(n.midi, n.t);
  const ev = j.noteOff(n.midi, n.t + n.durMs * 0.3);
  assert.equal(ev.kind, 'short');
});

test('judge: chapter 0 accepts any key', () => {
  const r = generate(CHAPTERS[0], { seed: 3, bpm: 60 });
  const rn = toTimedNotes(r);
  const j = new Judge(rn, { windows: WINDOWS, anyKey: true });
  play(j, rn.map((n, i) => ({ midi: 40 + i, t: n.t })));
  assert.equal(summarize(j.results).pitchPct, 100);
});

// ---- scoring ----
test('scorer: wrong costs more than miss, streak, fail only when allowed', () => {
  const s = new Scorer(10, { canFail: true });
  s.apply({ kind: 'miss' }); assert.equal(s.nerve, 95);
  s.apply({ kind: 'wrong' }); assert.equal(s.nerve, 87);
  for (let i = 0; i < 20; i++) s.apply({ kind: 'hit', timing: 'perfect' });
  assert.equal(s.streak, 20); assert.equal(s.multiplier, 2);
  s.apply({ kind: 'miss' }); assert.equal(s.streak, 20, 'a miss only pauses the streak');
  s.apply({ kind: 'wrong' }); assert.equal(s.streak, 0);
  for (let i = 0; i < 20; i++) s.apply({ kind: 'wrong' });
  assert.ok(s.failed);
  const easy = new Scorer(10);
  for (let i = 0; i < 20; i++) easy.apply({ kind: 'wrong' });
  assert.equal(easy.failed, false, 'no fail in practice difficulty');
  assert.equal(grade(97), 'S'); assert.equal(grade(91.9), 'B');
});

// ---- progress ----
function memStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }
const good = { accuracy: 98, pitchPct: 100, onTimePct: 95, grade: 'S' };
const ok = { accuracy: 93, pitchPct: 94, onTimePct: 85, grade: 'A' };
const bad = { accuracy: 60, pitchPct: 60, onTimePct: 50, grade: 'D' };

test('progress: step up, gate passes, chapter unlock, persistence', () => {
  const st = new Store(memStorage());
  assert.ok(st.unlocked(0)); assert.ok(!st.unlocked(1));
  st.applyRun(0, { mode: 'stretch', summary: ok, gatePass: false });
  st.applyRun(0, { mode: 'stretch', summary: ok, gatePass: false });
  assert.equal(st.chapter(0).step, 2);
  st.applyRun(0, { mode: 'stretch', summary: good, gatePass: true });
  st.applyRun(0, { mode: 'stretch', summary: ok, gatePass: false });   // not a gate pass, but it takes nothing away
  st.applyRun(0, { mode: 'stretch', summary: bad, gatePass: false });
  assert.equal(st.chapter(0).topPasses, 1);
  for (let i = 0; i < 3; i++) st.applyRun(0, { mode: 'stretch', summary: good, gatePass: true });
  assert.ok(!st.chapter(0).done, '4 of 5');
  st.applyRun(0, { mode: 'stretch', summary: good, gatePass: true });
  assert.ok(st.chapter(0).done); assert.ok(st.unlocked(1));
  const again = new Store(st.storage);
  assert.ok(again.unlocked(1), 'saved and loaded');
});

test('progress: Play needs the lesson and a passed practice', () => {
  const st = new Store(memStorage());
  assert.ok(!st.canPlay(0)); st.lessonSeen(0); assert.ok(st.canPlay(0), 'Pulse has no practice step');
  assert.ok(!st.canPlay(2)); st.lessonSeen(2); assert.ok(!st.canPlay(2));
  assert.equal(st.applyPractice(2, 10, 14), false); assert.ok(!st.canPlay(2));
  assert.equal(st.applyPractice(2, 13, 14), true); assert.ok(st.canPlay(2));
});

test('progress: old saves from the first curriculum restart chapter progress but keep notes', () => {
  const m = memStorage();
  m.setItem('noteReader.v1', JSON.stringify({ chapters: { 0: { done: true } }, notes: { 'treble:C4': { seen: 5, recent: [1], rts: [], last: 0 } }, settings: { onboarded: true } }));
  const st = new Store(m);
  assert.equal(st.chapter(0).done, false);
  assert.equal(st.note('treble:C4').seen, 5);
  assert.equal(st.state.settings.onboarded, true);
});

test('progress: comfortable never levels up; two bad runs lower tempo; test-out', () => {
  const st = new Store(memStorage());
  st.applyRun(1, { mode: 'comfortable', summary: good, gatePass: true });
  assert.equal(st.chapter(1).step, 0);
  st.chapter(1).step = 2;
  st.applyRun(1, { mode: 'stretch', summary: bad }); st.applyRun(1, { mode: 'stretch', summary: bad });
  assert.equal(st.chapter(1).step, 1);
  st.applyRun(2, { mode: 'testout', summary: good, gatePass: true });
  assert.ok(st.chapter(2).done);
});

test('note mastery: new -> learning -> fluent', () => {
  const st = new Store(memStorage());
  const k = 'treble:G4';
  assert.equal(st.mastery(k), 'new');
  for (let i = 0; i < 10; i++) st.recordNote(k, i > 2, 1500);
  assert.equal(st.mastery(k), 'learning');
  for (let i = 0; i < 20; i++) st.recordNote(k, true, 600);
  assert.equal(st.mastery(k), 'fluent');
  st.recordNote(k, false, null, 'A4', 'G4');
  assert.deepEqual(st.topConfusions(1), [['G4>A4', 1]]);
});

test('index.html refreshes every module (so updates never half-load)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const listed = [...html.match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]).sort();
  const actual = readdirSync(new URL('../src/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).sort();
  assert.deepEqual(listed, actual);
});

test('sample start silence is cut (it delays every note), keeping 1 ms before the attack', async () => {
  const { onsetIndex } = await import('../src/samples.js');
  const sr = 48000, d = new Float32Array(sr);
  for (let i = 480; i < d.length; i++) d[i] = 0.5 * Math.sin(i / 10);   // 10 ms of silence, then sound
  const i = onsetIndex([d], sr);
  assert.ok(i >= 480 - 48 - 5 && i <= 480, `onset ${i}`);
  assert.equal(onsetIndex([new Float32Array(100)], sr), 0);
});

test('output soft clipper: no change at normal levels, smooth and bounded when loud', async () => {
  const { softClipCurve } = await import('../src/audio.js');
  const c = softClipCurve(), n = c.length, at = x => c[Math.round(((x + 2) / 4) * (n - 1))];
  for (const x of [0, 0.1, -0.3, 0.55]) assert.ok(Math.abs(at(x) - x) < 0.002, `level ${x}`);
  assert.ok(at(2) < 1 && at(2) > 0.95 && at(1) < 1 && at(1) > at(0.8));
  for (let i = 1; i < n; i++) assert.ok(c[i] >= c[i - 1]);
});

test('grand staff: a silent staff gets rests (whole rest for an empty bar, half/quarter rests for free beats)', async () => {
  const { silentRests } = await import('../src/render.js');
  const ev = (beat, dur, clef, bar) => ({ beat, dur, clef, bar, rest: false, midi: 60 });
  // bar 0: bass whole note -> treble gets a whole rest. bar 1: treble on beats 1 and 2, bass on 3 and 4
  const ex = { bars: 2, beatsPerBar: 4, events: [ev(0, 4, 'bass', 0), ev(4, 1, 'treble', 1), ev(5, 1, 'treble', 1), ev(6, 1, 'bass', 1), ev(7, 1, 'bass', 1)] };
  const slots = ex.events.map((e, i) => ({ x: i * 10, w: 10, head: i * 10 + 2 }));
  const r = silentRests(ex, slots).map(x => `${x.clef}:${x.dur}@${x.x}`);
  assert.deepEqual(r.sort(), ['bass:2@12', 'treble:2@32', 'treble:4@5'].sort());
  // every chapter-7/8 exercise: rests never land on a beat that staff is already playing
  const { generate } = await import('../src/generator.js');
  const { CHAPTERS } = await import('../src/chapters.js');
  for (const id of [7, 8]) for (let seed = 1; seed < 30; seed++) {
    const e = generate(CHAPTERS[id], { seed, bpm: 60 });
    const sl = e.events.map((x, i) => ({ x: i * 10, w: 10, head: i * 10 }));
    const rests = silentRests(e, sl);
    for (const rr of rests) {
      const i = sl.findIndex(s => s.head === rr.x);
      if (rr.dur === 4) continue;
      assert.notEqual(e.events[i].clef, rr.clef, `ch${id} seed ${seed}`);
    }
  }
});

test('scrolling: constant speed, and every note reaches the playhead exactly on its beat', async () => {
  const { StaffView } = await import('../src/render.js');
  const { generate } = await import('../src/generator.js');
  const v = Object.create(StaffView.prototype);
  Object.assign(v, { SP: 20, U: 76, kind: 'treble' });
  for (const id of [0, 4, 7, 8]) {
    const ex = generate(CHAPTERS[id], { seed: 9, bpm: 80 });
    v.layout(ex);
    for (const s of v.slots) assert.ok(Math.abs(v.scrollX(s.e.beat) - s.head) < 1e-9, `ch${id} beat ${s.e.beat}`);
    const sp = b => v.scrollX(b + 0.5) - v.scrollX(b - 0.5);
    for (let b = 0; b < ex.totalBeats; b += 0.25) assert.ok(Math.abs(sp(b) - v.U) < 1e-9);
  }
});

test('note drill pool: notes unlock with the lesson that teaches them', async () => {
  const { notePool, staffFor } = await import('../src/notepool.js');
  const { Store } = await import('../src/stats.js');
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const s = new Store();
  let pool = notePool(s);
  assert.ok(pool.every(n => !n.unlocked), 'nothing before any lesson');
  assert.equal(new Set(pool.map(n => n.key)).size, pool.length, 'each note once');
  assert.ok(pool.some(n => n.key === 'bass:C4'), 'middle C in the bass staff is its own item');
  s.lessonSeen(1); s.lessonSeen(2);
  pool = notePool(s);
  assert.deepEqual(pool.filter(n => n.unlocked).map(n => n.key), ['treble:C4', 'treble:D4', 'treble:E4']);
  assert.equal(staffFor(pool.slice(0, 2)), 'treble');
  assert.equal(staffFor([pool[0], pool.find(n => n.clef === 'bass')]), 'grand');
});

// ---------- tracking, levels, achievements ----------
import { emptyTrack, trackKey, trackTiming, dayRuns, addDays, dayKey, record, IDLE_GAP, TIMING_RANGE, TIMING_BIN } from '../src/track.js';
import { levelFor, xpToNext, progress, taughtNotes, chapterProgress, ACHIEVEMENTS } from '../src/progress.js';

test('tracking: practice time ignores long pauses, timing bins clamp', () => {
  const tr = emptyTrack(), d = new Date(2026, 11, 3, 20, 15);
  trackKey(tr, 60, 1000, null, d);
  trackKey(tr, 62, 1500, 1000, d);               // 0.5 s counts
  trackKey(tr, 64, 1500 + IDLE_GAP + 1, 1500, d); // long pause: not counted
  assert.equal(tr.days['2026-12-03'].ms, 500);
  assert.equal(tr.hours[20], 500);
  assert.equal(tr.total.keys, 3);
  trackTiming(tr, 'perfect', 0, d); trackTiming(tr, 'good', -999, d); trackTiming(tr, 'good', 999, d);
  assert.equal(tr.timing[TIMING_RANGE / TIMING_BIN], 1);
  assert.equal(tr.timing[0], 1); assert.equal(tr.timing.at(-1), 1);
  assert.equal(tr.total.perfect, 1);
});

test('tracking: day runs and records', () => {
  const tr = emptyTrack(), t = '2026-12-03';
  for (const k of [t, addDays(t, -1), addDays(t, -2), addDays(t, -5), addDays(t, -6), addDays(t, -7), addDays(t, -8)]) tr.days[k] = { notes: 3, ms: 0 };
  assert.deepEqual(dayRuns(tr, t), { current: 3, best: 4 });
  assert.deepEqual(dayRuns(tr, addDays(t, 1)), { current: 3, best: 4 });   // today not played yet: the run still counts
  assert.equal(dayRuns(tr, addDays(t, 2)).current, 0);
  assert.equal(record(tr, 'x', 5), true); assert.equal(record(tr, 'x', 4), false); assert.equal(record(tr, 'x', 6), true);
  assert.equal(record(tr, 'y', 900, { lower: true }), true); assert.equal(record(tr, 'y', 950, { lower: true }), false);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('levels: XP curve and titles', () => {
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(xpToNext(1) - 1).level, 1);
  assert.equal(levelFor(xpToNext(1)).level, 2);
  const l = levelFor(xpToNext(1) + xpToNext(2) + 7);
  assert.equal(l.level, 3); assert.equal(l.into, 7); assert.equal(l.title, 'Key finder');
  assert.equal(levelFor(0).nextTitle, 'Key finder');
});

test('progress: store hooks feed XP and achievements, old saves are back-filled', () => {
  const st = new Store(memStorage());
  for (let i = 0; i < 12; i++) st.recordNote('treble:C4', true, 500);
  st.recordTiming('perfect', 4);
  st.lessonSeen(1);
  const p = progress(st);
  assert.equal(p.s.ok, 12);
  assert.ok(p.fresh.some(a => a.id === 'first-note'));
  assert.ok(p.fresh.some(a => a.id === 'fluent-1'));                 // 12 right at 0.5 s = fluent
  assert.ok(st.state.track.fluentEver['treble:C4']);
  assert.equal(progress(st).fresh.length, 0);                        // only announced once
  assert.ok(p.xp.total >= 12 + 1 + 40 + 100);
  assert.equal(taughtNotes().length, new Set(CHAPTERS.flatMap(c => (c.items || []).map(i => i.clef + i.midi))).size);
  assert.ok(ACHIEVEMENTS.every(a => a.id && a.xp > 0));
  // a save from before tracking: totals rebuilt from note stats and run history
  const m = memStorage();
  m.setItem('noteReader.v1', JSON.stringify({ curriculum: 2, notes: { 'treble:C4': { seen: 10, recent: [1, 1, 1, 1, 1, 1, 1, 1, 0, 0], rts: [], last: 0 } }, history: [{ date: '2026-11-30T10:00:00Z', chapter: 1, accuracy: 90 }] }));
  const old = new Store(m);
  assert.equal(old.state.track.total.notes, 10);
  assert.equal(old.state.track.total.ok, 8);
  assert.equal(Object.values(old.state.track.days).reduce((t, d) => t + d.runs, 0), 1);
});

test('progress: chapter progress runs 0..1 through lesson, practice, tempo steps and gate', () => {
  const ch = CHAPTERS[2], base = { step: 0, topPasses: 0, done: false, lessonDone: false, practiceDone: false };
  const a = chapterProgress(ch, base), b = chapterProgress(ch, { ...base, lessonDone: true, practiceDone: true });
  const c = chapterProgress(ch, { ...base, lessonDone: true, practiceDone: true, step: 2, topPasses: 2 });
  assert.equal(a, 0); assert.ok(b > a && c > b && c < 1);
  assert.equal(chapterProgress(ch, { ...base, done: true }), 1);
});

// ---------- endless practice ----------
import { appendEx, dropBars, bestPace } from '../src/practice.js';

test('endless practice: open pieces flow on, join and trim cleanly', () => {
  for (const ch of CHAPTERS.filter(c => c.items && !c.page)) {   // (page chapters are whole pieces: no endless practice)
    for (let seed = 1; seed <= 200; seed++) {
      const a = generate(ch, { seed, bars: 4, open: true, variant: 0 });   // endless practice keeps one key and one time
      const lastA = a.events.filter(e => !e.rest).at(-1).midi;
      const b = generate(ch, { seed: seed + 999, bars: 4, open: true, from: lastA, variant: 0 });
      assert.ok(b.events.every(e => e.rest || ch.items.some(it => it.midi === e.midi && it.clef === e.clef)), 'only taught notes');
      if (ch.mode === 'melody') {   // carries on from the previous note: within one leap of it
        const pool = ch.items.map(it => it.midi).sort((x, y) => x - y);
        const firstB = b.events.find(e => !e.rest).midi;
        assert.ok(Math.abs(pool.indexOf(firstB) - pool.indexOf(lastA)) <= (ch.maxLeap ?? 1), `${ch.name} seed ${seed}: jump between pieces`);
      }
      const ab = appendEx(a, b);
      assert.equal(ab.bars, 8); assert.equal(ab.totalBeats, a.totalBeats + b.totalBeats);
      for (const clef of ['treble', 'bass', 'rhythm']) {   // each hand's notes follow one another
        const hand = ab.events.filter(e => e.clef === clef);
        hand.forEach((e, i) => i && Math.abs(e.beat - hand[i - 1].beat) > 1e-9 && assert.ok(e.beat >= hand[i - 1].beat + hand[i - 1].dur - 1e-9));   // (a chord: same beat)
      }
      const d = dropBars(ab, 4);
      assert.equal(d.ex.bars, 4); assert.equal(d.events, a.events.length); assert.equal(d.beats, a.totalBeats);
      assert.deepEqual(d.ex.events.map(e => [e.beat, e.midi, e.bar]), b.events.map(e => [e.beat, e.midi, e.bar]));
    }
  }
  // a closed (normal) exercise still ends on a whole note
  assert.equal(generate(CHAPTERS[2], { seed: 5, bars: 4 }).events.at(-1).dur, 4);
});

test('endless practice: best pace over 20 notes', () => {
  const t = [0]; for (let i = 1; i <= 40; i++) t.push(t.at(-1) + (i <= 20 ? 1000 : 500));   // 60/min, then 120/min
  assert.equal(Math.round(bestPace(t)), 120);
  assert.equal(bestPace([0, 1000, 2000]), null);
});

// ---- notation and songs ----
import { engrave, playable, shape, barStarts } from '../src/notation.js';
import { SONGS, parseSong } from '../src/songs.js';
import { parseNote, spell, spelledName, keySigLetters } from '../src/music.js';

test('notation: note values, dots and bars with a pickup', () => {
  assert.deepEqual(shape(1.5), { base: 1, dots: 1 });
  assert.deepEqual(shape(0.25), { base: 0.25, dots: 0 });
  assert.deepEqual(shape(3), { base: 2, dots: 1 });
  assert.deepEqual(barStarts({ beatsPerBar: 1.5, pickup: 0.5, totalBeats: 3.5 }), [0, 0.5, 2, 3.5]);
  assert.equal(parseNote('Bb4').midi, 70);
  assert.equal(spelledName(spell(70, -1).dia, -1), 'B♭4');
  assert.equal(spelledName(spell(70, 0).dia, 1), 'A♯4');
  assert.deepEqual(keySigLetters(1), [3]);   // G major: F sharp
});

test('notation: accidentals follow the key signature and last to the bar line', () => {
  const song = { id: 't', key: 'G', time: [4, 4], rh: 'F#4q Fn4q F4q F#4q | F4w' };
  const en = engrave(parseSong(song));
  // F# is in the key (no sign); F natural needs ♮; the next F is still natural in that bar; back to F# needs ♯; new bar: F (natural) needs ♮
  assert.deepEqual(en.notes.map(n => n.acc), [null, 'n', null, '#', 'n']);
});

test('notation: chords share a stem, eighths are beamed by the beat, ties join', () => {
  const ex = parseSong({ id: 't', key: 'C', time: [4, 4], rh: '[C4 E4 G4]q C4e D4e E4e F4e rq | G4h ~G4h', lh: 'C3w | C3w' });
  const en = engrave(ex);
  const chord = en.groups.find(g => g.idx.length === 3);
  assert.ok(chord && chord.up);
  assert.equal(en.beams.length, 2);
  assert.ok(en.beams.every(b => b.groups.length === 2));
  assert.equal(en.ties.length, 1);
  const p = playable(ex);
  const g = p.filter(x => x.e.midi === 67 && x.e.beat >= 4);
  assert.equal(g.length, 1);
  assert.equal(g[0].dur, 4);                           // the tied G is one long note
});

test('songs: every song parses, every bar is full, both hands are the same length', () => {
  for (const s of SONGS) {
    const ex = parseSong(s);
    assert.ok(ex.events.length > 0, s.id);
    for (const hands of ['rh', 'lh']) if (s[hands]) assert.equal(parseSong(s, { hands }).totalBeats, ex.totalBeats, s.id);
    for (const e of ex.events) assert.ok(e.rest || (e.midi >= 21 && e.midi <= 108), s.id);
    assert.ok(typeof s.chapter === 'number' && s.title && s.composer, s.id);
  }
  assert.throws(() => parseSong({ id: 'bad', time: [4, 4], rh: 'C4q C4q C4q | C4w' }), /bar line/);
  assert.throws(() => parseSong({ id: 'bad', time: [4, 4], rh: 'C4h C4h C4h' }), /crosses|last bar/);
});

// ---- MIDI import ----
import { parseMidi, midiToSong, defaultOptions, splitDur, noteTracks } from '../src/midi.js';

/** A tiny MIDI file writer for the tests. tracks: [[{t, midi, len, ch?}]] in ticks; meta: tempo (us), time [n, d], key [sf, mi]. */
function makeMidi(tracks, { ppq = 480, tempo = 500000, time = [4, 4], key = [0, 0] } = {}) {
  const vlq = v => { const o = [v & 0x7f]; while ((v >>= 7)) o.unshift((v & 0x7f) | 0x80); return o; };
  const u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const chunk = (id, data) => [...id].map(c => c.charCodeAt(0)).concat(u32(data.length), data);
  const trk = (notes, first) => {
    const ev = [];
    if (first) ev.push({ t: 0, d: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
      { t: 0, d: [0xff, 0x58, 4, time[0], Math.log2(time[1]), 24, 8] }, { t: 0, d: [0xff, 0x59, 2, key[0] & 255, key[1]] });
    for (const n of notes) { ev.push({ t: n.t, d: [0x90 | (n.ch ?? 0), n.midi, 90] }, { t: n.t + n.len, d: [0x80 | (n.ch ?? 0), n.midi, 0] }); }
    ev.sort((a, b) => a.t - b.t || (a.d[0] & 0xf0) - (b.d[0] & 0xf0));   // note-offs before note-ons at the same tick
    let last = 0; const data = [];
    for (const e of ev) { data.push(...vlq(e.t - last), ...e.d); last = e.t; }
    data.push(0, 0xff, 0x2f, 0);
    return chunk('MTrk', data);
  };
  const head = chunk('MThd', [0, 1, 0, tracks.length, ppq >> 8, ppq & 255]);
  return new Uint8Array([...head, ...tracks.flatMap((t, i) => trk(t, i === 0))]);
}

test('midi: reads notes, tempo, time and key; splits lengths into written values', () => {
  const Q = 480;
  const rh = [{ t: 0, midi: 67, len: Q }, { t: Q, midi: 66, len: Q / 2 }, { t: Q * 1.5, midi: 64, len: Q / 2 }, { t: Q * 2, midi: 62, len: Q * 3 }];
  const lh = [{ t: 0, midi: 43, len: Q * 4 }, { t: Q * 4, midi: 47, len: Q }, { t: Q * 4, midi: 50, len: Q }, { t: 0, midi: 36, len: Q, ch: 9 }];
  const m = parseMidi(makeMidi([rh, lh], { tempo: 600000, key: [1, 0] }));
  assert.equal(m.ppq, 480);
  assert.equal(m.tracks[0].notes.length, 4);
  assert.equal(noteTracks(m).length, 2);
  const o = defaultOptions(m);
  assert.equal(o.bpm, 100);
  assert.equal(o.bars, 2);
  assert.equal(o.hands[0], 'rh'); assert.equal(o.hands[1], 'lh');
  const song = midiToSong(m, o, { id: 't' });
  assert.equal(song.key, 'G');
  // the D lasts 3 beats from beat 2: half the bar left is 2 beats, then tied over the bar line
  assert.equal(song.rh, 'G4q F#4e E4e D4h | ~D4q rq rh');
  assert.equal(song.lh, 'G2w | [B2 D3]q rq rh');   // the drum note (channel 10) is left out
  const ex = parseSong(song);
  assert.equal(ex.bars, 2);
  assert.equal(playable(ex).find(p => p.e.midi === 62).dur, 3);   // tie: one key press, 3 beats
  assert.deepEqual(splitDur(0.5, 3.5), [0.5, 1, 2]);   // beat 3 stays visible
  assert.deepEqual(splitDur(0, 3, 3), [3]);
  assert.deepEqual(splitDur(0, 1.25), [1, 0.25]);
});

test('midi: one track is split at middle C; bars can be chosen', () => {
  const Q = 480;
  const m = parseMidi(makeMidi([[{ t: 0, midi: 72, len: Q }, { t: 0, midi: 48, len: Q }, { t: Q * 4, midi: 74, len: Q * 4 }]]));
  const o = defaultOptions(m);
  assert.equal(o.hands[0], 'split');
  const s = midiToSong(m, o);
  assert.ok(s.rh.startsWith('C5q') && s.lh.startsWith('C3q'));
  const later = midiToSong(m, { ...o, from: 1, bars: 1 });
  assert.equal(later.rh, 'D5w');
  assert.equal(later.lh, undefined);
  assert.throws(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])), /not a MIDI/);
});

test('chapters 9-11: eighths, 3/4 and ties are generated, and ties are held not replayed', () => {
  const ch9 = CHAPTERS[9], ch10 = CHAPTERS[10], ch11 = CHAPTERS[11];
  let eighths = 0, threes = 0, ties = 0, dotted = 0;
  for (let seed = 1; seed <= 200; seed++) {
    eighths += generate(ch9, { seed }).events.filter(e => e.dur === 0.5).length;
    const e10 = generate(ch10, { seed });
    assert.deepEqual(e10.time, [3, 4]);
    threes += e10.events.at(-1).dur === 3 ? 1 : 0;
    const e11 = generate(ch11, { seed });
    dotted += e11.events.filter(e => e.dur === 1.5).length;
    for (const e of e11.events.filter(e => e.tie)) {
      const before = e11.events[e11.events.indexOf(e) - 1];
      assert.equal(before.midi, e.midi, 'a tie joins the same pitch');
      assert.ok(before.bar !== e.bar || e.beat - e.bar * 4 === 2, 'ties only over the bar line or the middle of the bar');
      ties++;
    }
    const timed = toTimedNotes(e11);
    assert.equal(timed.length, e11.events.filter(e => !e.rest && !e.tie).length);
  }
  assert.ok(eighths > 500 && threes === 200 && ties > 50 && dotted > 100, `${eighths} ${threes} ${ties} ${dotted}`);
});

test('hands together: the left hand fills every bar under the melody and mostly sounds good with it', () => {
  for (const id of [16, 17]) {
    const ch = CHAPTERS[id];
    let pairs = 0, good = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const ex = generate(ch, { seed });
      const rh = ex.events.filter(e => e.clef === 'treble'), lh = ex.events.filter(e => e.clef === 'bass');
      assert.ok(lh.length > 0 && lh.every(e => !e.rest), 'the left hand always plays');
      assert.equal(lh.at(-1).midi, 48); assert.equal(rh.filter(e => !e.rest).at(-1).midi, 60);   // both end on C
      for (const r of rh.filter(e => !e.rest)) {
        const l = lh.find(e => e.beat <= r.beat + 1e-9 && e.beat + e.dur > r.beat + 1e-9);
        if (Math.abs(l.beat - r.beat) > 1e-9) continue;   // struck together
        pairs++;
        if ([0, 3, 4, 7, 8, 9].includes((((r.midi - l.midi) % 12) + 12) % 12)) good++;
      }
    }
    assert.ok(good / pairs > 0.85, `${CHAPTERS[id].name}: ${Math.round((100 * good) / pairs)}% of notes struck together are consonant`);
  }
});

test('keys: chapters 18-20 spell black keys as taught and write accidentals only where needed', () => {
  // 18: C major, so every black key gets a sign, and the natural comes back in the same bar
  let signs = 0, naturals = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const ex = generate(CHAPTERS[18], { seed }), en = engrave(ex);
    ex.events.forEach((e, i) => {
      if (e.rest) return;
      if (e.midi === 70) assert.equal(e.alter, -1, 'B flat, not A sharp');
      if (e.midi === 66) assert.equal(e.alter, 1, 'F sharp, not G flat');
      if (en.notes[i].acc === '#' || en.notes[i].acc === 'b') signs++;
      if (en.notes[i].acc === 'n') naturals++;
    });
  }
  assert.ok(signs > 200 && naturals > 20, `${signs} signs, ${naturals} naturals`);
  // 19 and 20: the key signature does the work, so no accidentals at all
  for (const [id, key, home] of [[19, 1, 67], [20, -1, 65]]) {
    for (let seed = 1; seed <= 200; seed++) {
      const ex = generate(CHAPTERS[id], { seed });
      assert.equal(ex.key, key);
      assert.ok(engrave(ex).notes.every(n => !n || n.rest || !n.acc), `chapter ${id}: no accidentals in the key`);
      assert.equal(ex.events.filter(e => e.clef === 'treble' && !e.rest).at(-1).midi, home);
    }
  }
});

test('your tempo: at or above the current step it counts like Stretch, slower like Comfortable', () => {
  const s = new Store(memStorage());
  const sum = { accuracy: 98, pitchPct: 100, onTimePct: 95, grade: 'S', hits: 10, total: 10, medianDelta: 0 };
  s.chapter(2).lessonDone = true;
  s.applyRun(2, { mode: 'custom', summary: sum, gatePass: true, bpm: 55, failed: false });
  assert.equal(s.chapter(2).step, 0, 'slower than the step: no step up');
  s.applyRun(2, { mode: 'custom', summary: sum, gatePass: true, bpm: 120, failed: false });
  assert.equal(s.chapter(2).step, 1, 'faster: steps up');
  assert.equal(s.state.history.at(-1).mode, 'custom');
});

test('keys: chapters 21-23 keep each piece in one key, end at home, and sign only the raised 7th', () => {
  // [chapter, [key, treble home, bass home, raised 7th or null] per variant]
  const plan = [[21, [[2, 62, 50, null], [-2, 70, 46, null]]], [22, [[0, 69, 45, 'G#']]], [23, [[1, 64, 40, 'D#'], [-1, 62, 50, 'C#']]]];
  for (const [id, keys] of plan) {
    const seen = new Set();
    let raised = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const ex = generate(CHAPTERS[id], { seed });
      const k = keys.find(x => x[0] === ex.key);
      assert.ok(k, `chapter ${id}: key ${ex.key} is one of its keys`);
      seen.add(ex.key);
      const en = engrave(ex), played = ex.events.filter(e => !e.rest);
      assert.equal(played.filter(e => e.clef === 'treble').at(-1).midi, k[1], `chapter ${id}: the melody ends at home`);
      assert.equal(played.filter(e => e.clef === 'bass').at(-1).midi, k[2], `chapter ${id}: the bass ends at home`);
      ex.events.forEach((e, i) => {
        const acc = en.notes[i]?.acc;
        if (!acc) return;
        assert.ok(k[3], `chapter ${id}: a major key needs no accidentals`);
        if (acc === '#') { raised++; assert.equal('CDEFGAB'[((e.spell % 7) + 7) % 7] + '#', k[3]); }
      });
    }
    assert.equal(seen.size, keys.length, `chapter ${id}: every key comes up`);
    if (keys[0][3]) assert.ok(raised > 50, `chapter ${id}: ${raised} raised 7ths`);
  }
  // a fixed variant keeps endless practice in one key; weak notes follow the note, not its place in the list
  const ch = CHAPTERS[21], weak = ch.items.findIndex(it => it.midi === 61 + 12 && it.clef === 'treble');   // C#5
  for (let seed = 1; seed <= 20; seed++) assert.equal(generate(ch, { seed, variant: 1 }).key, -2);
  const count = w => { let c = 0; for (let seed = 1; seed <= 200; seed++) c += generate(ch, { seed, variant: 0, weights: w }).events.filter(e => e.midi === 73).length; return c; };
  assert.ok(count({ [weak]: 5 }) > count({}) * 1.5, 'a weak C#5 comes up more often in D major');
});

test('minor keys: the raised 7th leads up to home and never slides back to the natural', () => {
  for (const id of [22, 23]) {
    let lead = 0, up = 0, down = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const ex = generate(CHAPTERS[id], { seed }), rh = ex.events.filter(e => e.clef === 'treble' && !e.rest);
      rh.forEach((r, i) => {
        if (!CHAPTERS[id].items.some(it => it.lead && it.clef === 'treble' && it.midi === r.midi) || !rh[i + 1]) return;
        lead++; if (rh[i + 1].midi === r.midi + 1) up++; if (rh[i + 1].midi === r.midi - 1) down++;
      });
    }
    assert.ok(up / lead > 0.8 && down === 0, `chapter ${id}: ${up} of ${lead} go home, ${down} slide down`);
  }
});

test('harmony: chord shapes, close voice-leading and progressions', async () => {
  const { rootVoicing, closeVoicing, CHORD_PCS } = await import('../src/harmony.js');
  assert.deepEqual(rootVoicing('C'), [48, 52, 55]);   // C3 E3 G3
  assert.deepEqual(rootVoicing('G'), [43, 47, 50]);   // G2 B2 D3
  assert.deepEqual(rootVoicing('Am'), [45, 48, 52]);  // A2 C3 E3
  // I-IV-V-I in close position: C, F/C (C F A), G/B (B D G), C: the hand barely moves
  const c = closeVoicing('C'), f = closeVoicing('F', c), g = closeVoicing('G', f), c2 = closeVoicing('C', g);
  assert.deepEqual([c, f, g, c2], [[48, 52, 55], [48, 53, 57], [47, 50, 55], [48, 52, 55]]);
  for (const id of [24, 25, 26, 27]) {
    const ch = CHAPTERS[id];
    let strong = 0, tones = 0, rhDyads = 0, inverted = 0, waltz = 0, alberti = 0, maxMove = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const ex = generate(ch, { seed }), L = ex.beatsPerBar;
      const rh = ex.events.filter(e => e.clef === 'treble' && !e.rest), lh = ex.events.filter(e => e.clef === 'bass');
      assert.ok(engrave(ex).groups.length > 0);
      // the left hand's chord at each beat: its notes sounding then
      const chordAt = b => lh.filter(e => e.beat <= b + 1e-9 && e.beat + e.dur > b + 1e-9);
      // every left-hand chord is a chord of C major
      const byBeat = new Map();
      lh.forEach(e => byBeat.set(e.beat, [...(byBeat.get(e.beat) ?? []), e.midi]));
      for (const ms of byBeat.values()) if (ms.length === 3) {
        const pcs = new Set(ms.map(m => m % 12));
        assert.ok(Object.values(CHORD_PCS).some(c => c.every(p => pcs.has(p))), `chapter ${id}: ${ms} is a triad`);
        if (Math.min(...ms) % 12 !== [...Object.entries(CHORD_PCS)].find(([, c]) => c.every(p => pcs.has(p)))[1][0]) inverted++;
      }
      if (id === 26) {   // close voice-leading: from chord to chord no voice moves more than a 4th
        const chords = [...byBeat.values()].filter(ms => ms.length === 3).map(ms => [...ms].sort((a, b) => a - b));
        chords.forEach((ms, i) => i && ms.forEach((m, j) => (maxMove = Math.max(maxMove, Math.abs(m - chords[i - 1][j])))));
      }
      if (L === 3) waltz++;
      if (lh.some(e => e.dur === 0.5)) alberti++;
      // the melody: chord tones on the strong beats (the left hand's notes in that bar's chord)
      for (const r of rh) {
        const pos = r.beat - r.bar * L;
        if (rh.some(o => o !== r && Math.abs(o.beat - r.beat) < 1e-9 && o.midi > r.midi)) { rhDyads++; continue; }
        if (Math.abs(pos) > 1e-9 && !(L === 4 && Math.abs(pos - 2) < 1e-9)) continue;
        const pcs = new Set(lh.filter(e => e.bar === r.bar && e.beat >= r.beat - (L === 4 ? 2 : 3) + 1e-9 - 1e-9 && e.beat < r.beat + 2 - 1e-9).map(e => e.midi % 12));
        strong++; if (pcs.has(r.midi % 12) || chordAt(r.beat).some(l => l.midi % 12 === r.midi % 12)) tones++;
      }
    }
    if (id !== 24) assert.ok(tones / strong > 0.85, `chapter ${id}: ${Math.round((100 * tones) / strong)}% chord tones on strong beats`);
    if (id === 24) assert.ok(rhDyads > 300, `chapter 24: ${rhDyads} right-hand 3rds and 6ths`);
    if (id === 25) assert.equal(inverted, 0, 'chapter 25: root position only');
    if (id === 26) { assert.ok(inverted > 200, `chapter 26: ${inverted} inversions`); assert.ok(maxMove <= 5, `chapter 26: a voice moved ${maxMove}`); }
    if (id === 27) assert.ok(waltz > 50 && alberti > 50, `chapter 27: ${waltz} waltzes, ${alberti} broken or Alberti`);
  }
});

test('songs: each song only uses notes the course has taught by its chapter', () => {
  const nm = m => 'C C#D D#E F F#G G#A A#B '.substr((m % 12) * 2, 2).trim() + (Math.floor(m / 12) - 1);
  for (const s of SONGS.filter(x => CHAPTERS[x.chapter])) {
    const taught = new Set(CHAPTERS.slice(0, s.chapter + 1).flatMap(c => (c.items ?? []).map(it => `${it.clef}:${it.midi}`)));
    const ex = parseSong(s);
    // a sharp or flat that comes from the key signature (no sign by the note) reads as its line or space: that is what must be taught
    const en = engrave(ex);
    const known = (e, i) => taught.has(`${e.clef}:${e.midi}`) || (e.alter && !en.notes[i].acc && taught.has(`${e.clef}:${e.midi - e.alter}`));
    const missing = [...new Set(ex.events.filter((e, i) => !e.rest && !known(e, i)).map(e => `${e.clef} ${nm(e.midi)}`))];
    assert.deepEqual(missing, [], `${s.title} (chapter ${s.chapter})`);
    // rhythm: eighths from chapter 9, 3/4 from 10, dots and ties from 11
    if (s.chapter < 9) assert.ok(ex.events.every(e => e.dur >= 1), `${s.title}: eighths before chapter 9`);
    if (s.chapter < 10) assert.deepEqual(ex.time, [4, 4], `${s.title}: 3/4 before chapter 10`);
    if (s.chapter < 11) assert.ok(ex.events.every(e => !e.tie && ![1.5, 3, 0.75].includes(e.dur)), `${s.title}: dots or ties before chapter 11`);
  }
});

import { playOrder, unroll } from '../src/notation.js';
test('repeats, endings and D.C. al Fine: the order bars are played in', () => {
  assert.deepEqual(playOrder(4, [null, null, null, { repEnd: true }]), [0, 1, 2, 3, 0, 1, 2, 3]);
  assert.deepEqual(playOrder(5, [null, null, null, { volta: 1, repEnd: true }, { volta: 2 }]), [0, 1, 2, 3, 0, 1, 2, 4]);
  assert.deepEqual(playOrder(8, [null, null, null, { fine: true }, null, null, null, { dc: true }]), [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3]);
  assert.deepEqual(playOrder(4, [null, { repEnd: true }, { repStart: true }, { repEnd: true }]), [0, 1, 0, 1, 2, 3, 2, 3]);
  // a parsed score unrolls to the same order, every played note pointing at its written one
  const ex = unroll(parseSong({ id: 't', time: [4, 4], rh: 'C4h D4h | [1 E4w :| [2 G4w' }));
  assert.deepEqual(ex.order.map(o => o.w), [0, 1, 0, 2]);
  assert.equal(ex.totalBeats, 16);
  assert.deepEqual(ex.events.map(e => ex.written.events[e.w].midi), ex.events.map(e => e.midi));
});

test('page chapters: every generated piece has a form and plays through in whole bars', () => {
  for (const id of [31, 32]) {
    const ch = CHAPTERS.find(c => c.id === id);
    for (let seed = 1; seed <= 30; seed++) {
      const ex = generate(ch, { seed, bpm: 60, variant: ch.variants ? seed % ch.variants.length : null });
      assert.ok(ex.page && ex.written && ex.order.length > ex.written.bars - 1, `ch${id} seed ${seed}`);
      assert.ok(ex.order.length >= ex.written.bars, `ch${id} seed ${seed}: order ${ex.order.length}`);
      let at = 0;
      for (const o of ex.order) { assert.ok(Math.abs(o.start - at) < 1e-6); at += o.len; }
      assert.ok(Math.abs(at - ex.totalBeats) < 1e-6);
    }
  }
});

test('progress: 88% steps up; runs with no progress are counted as stuck', () => {
  const st = new Store(memStorage());
  const b = { accuracy: 89, pitchPct: 96, onTimePct: 70, grade: 'B' };
  st.applyRun(0, { mode: 'stretch', summary: b, gatePass: false });
  assert.equal(st.chapter(0).step, 1);
  assert.equal(st.chapter(0).stuck, 0);
  const meh = { accuracy: 85, pitchPct: 96, onTimePct: 60, grade: 'B' };
  for (let i = 0; i < 3; i++) st.applyRun(0, { mode: 'stretch', summary: meh, gatePass: false });
  assert.equal(st.chapter(0).stuck, 3);
  st.applyRun(0, { mode: 'comfortable', summary: meh, gatePass: false });
  assert.equal(st.chapter(0).stuck, 3, 'comfortable runs are not counted');
  st.applyRun(0, { mode: 'stretch', summary: b, gatePass: false });
  assert.equal(st.chapter(0).stuck, 0);
});

import { difficulty } from '../src/songs.js';
test('song difficulty: every song gets a level, and the easy ones rate below the hard ones', () => {
  const d = id => difficulty(parseSong(SONGS.find(s => s.id === id)));
  for (const s of SONGS) { const x = difficulty(parseSong(s)); assert.ok(x.level >= 1 && x.level <= 5 && x.label, s.id); }
  assert.equal(d('hot-cross-buns').level, 1);
  assert.ok(d('mary').score < d('minuet-g').score);
  assert.ok(d('minuet-g').score < d('fur-elise').score);
  assert.ok(d('bach-prelude-c').level >= 4 && d('pachelbel-canon').level >= 4);
});
