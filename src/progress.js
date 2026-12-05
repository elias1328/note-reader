// Overall progression: XP and levels, achievements and the road to sight-reading.
// XP only comes from reading correctly and finishing steps, never from time spent (GAME_PLAN.md 10).
import { CHAPTERS, PARTS, PLANNED, GATE_PASSES } from './chapters.js';
import { itemKey } from './music.js';
import { dayRuns, dayKey } from './track.js';

/** Every note the chapters teach, once each (clef + pitch), in staff order. */
export function taughtNotes() {
  const seen = new Set(), out = [];
  for (const ch of CHAPTERS) for (const it of ch.items || []) {
    const k = itemKey(it.midi, it.clef);
    if (!seen.has(k)) { seen.add(k); out.push({ key: k, midi: it.midi, clef: it.clef }); }
  }
  return out.sort((a, b) => (a.clef === b.clef ? a.midi - b.midi : a.clef === 'treble' ? -1 : 1));
}

/** Everything the achievements, XP and dashboard need, computed once. */
export function snapshot(store) {
  const st = store.state, tr = st.track, hist = st.history;
  const notes = taughtNotes();
  const chs = CHAPTERS.map(c => store.chapter(c.id));
  const activeDays = Object.values(tr.days).filter(d => d.notes > 0 || d.ms > 0).length;
  const runs = dayRuns(tr);
  const maxHist = f => hist.reduce((m, h) => Math.max(m, h[f] ?? 0), 0);
  let comeback = false;
  hist.forEach((h, i) => { if (h.passed && hist.slice(0, i).reverse().find(p => p.chapter === h.chapter)?.failed) comeback = true; });
  const black = Object.keys(tr.keys).some(m => [1, 3, 6, 8, 10].includes(+m % 12));
  return {
    ok: tr.total.ok, notes: tr.total.notes, perfect: tr.total.perfect, keys: tr.total.keys, ms: tr.total.ms,
    lessons: chs.filter(c => c.lessonDone).length,
    practices: CHAPTERS.filter(c => c.practice !== false && store.chapter(c.id).practiceDone).length,
    chaptersDone: chs.filter(c => c.done).length, chaptersTotal: CHAPTERS.length,
    fluentNow: notes.filter(n => store.mastery(n.key) === 'fluent').length,
    fluentEver: Object.keys(tr.fluentEver).length, notesTotal: notes.length,
    trebleFluent: notes.filter(n => n.clef === 'treble' && tr.fluentEver[n.key]).length,
    trebleTotal: notes.filter(n => n.clef === 'treble').length,
    bassOk: notes.some(n => n.clef === 'bass' && (store.accuracy(n.key) ?? 0) > 0),
    runs: hist.length, passed: hist.filter(h => h.passed).length, gates: hist.filter(h => h.gate).length,
    sRuns: hist.filter(h => h.grade === 'S').length,
    bestStreak: Math.max(tr.records.bestStreak?.value ?? 0, maxHist('streak')),
    topBpm: tr.records.topBpm?.value ?? 0,
    fastestDrill: tr.records.fastestDrill?.value ?? null,
    longestDrill: tr.records.longestDrill?.value ?? 0,
    practicePace: tr.records.practicePace?.value ?? 0,
    activeDays, dayRun: runs.current, bestDayRun: runs.best,
    night: [22, 23, 0, 1, 2, 3].some(h => tr.hours[h] > 0), early: [5, 6, 7].some(h => tr.hours[h] > 0),
    comeback, black,
  };
}

// ---- achievements ----
const A = (id, name, desc, xp, icon, value, goal) => ({ id, name, desc, xp, icon, value, goal });
export const ACHIEVEMENTS = [
  A('first-note', 'First note', 'Read your first note correctly', 20, '♩', s => s.ok, 1),
  A('notes-100', 'Hundred notes', 'Read 100 notes correctly', 50, '♫', s => s.ok, 100),
  A('notes-1000', 'A thousand notes', 'Read 1,000 notes correctly', 150, '♬', s => s.ok, 1000),
  A('notes-10000', 'Ten thousand', 'Read 10,000 notes correctly', 500, '𝄞', s => s.ok, 10000),
  A('lesson-1', 'Lesson learned', 'Finish a chapter lesson', 20, '✎', s => s.lessons, 1),
  A('practice-1', 'Practice makes…', 'Pass a Practice', 30, '✓', s => s.practices, 1),
  A('chapter-1', 'Chapter complete', 'Complete a chapter', 80, '★', s => s.chaptersDone, 1),
  A('chapter-half', 'Halfway there', 'Complete 5 chapters', 200, '✦', s => s.chaptersDone, 5),
  A('chapter-all', 'Every chapter', 'Complete all chapters', 500, '♛', s => s.chaptersDone, CHAPTERS.length),
  A('fluent-1', 'Fluent!', 'Make a note fluent (95% right, under 0.8 s)', 50, '⚡', s => s.fluentEver, 1),
  A('fluent-5', 'Five fluent', 'Make 5 notes fluent', 120, '⚡', s => s.fluentEver, 5),
  A('fluent-treble', 'Treble fluent', 'Every treble note fluent', 250, '𝄞', s => s.trebleFluent, s => s.trebleTotal),
  A('fluent-all', 'Reading map complete', 'Every note fluent', 400, '◎', s => s.fluentEver, s => s.notesTotal),
  A('bass', 'Down low', 'Read a bass clef note', 30, '𝄢', s => +s.bassOk, 1),
  A('streak-25', 'In the flow', 'A streak of 25 notes in a run', 40, '≈', s => s.bestStreak, 25),
  A('streak-50', 'Deep flow', 'A streak of 50 notes in a run', 80, '≋', s => s.bestStreak, 50),
  A('streak-100', 'Unbroken', 'A streak of 100 notes in a run', 150, '∞', s => s.bestStreak, 100),
  A('grade-s', 'S grade', 'Get an S (97%+) in a run', 60, 'S', s => s.sRuns, 1),
  A('gate', 'Through the gate', 'Pass a gate: 95% right and 90% on time', 60, '⛩', s => s.gates, 1),
  A('perfect-100', 'Bullseye', '100 perfectly timed notes', 40, '◉', s => s.perfect, 100),
  A('perfect-1000', 'Metronome', '1,000 perfectly timed notes', 150, '◉', s => s.perfect, 1000),
  A('speed', 'Speed reader', 'A drill (20+ notes, 90% right) under 0.8 s per note', 80, '➶', s => (s.fastestDrill != null && s.fastestDrill <= 800 ? 1 : 0), 1),
  A('lightning', 'Lightning', 'A drill under 0.5 s per note', 150, 'ϟ', s => (s.fastestDrill != null && s.fastestDrill <= 500 ? 1 : 0), 1),
  A('marathon', 'Marathon', '200 notes in one endless drill', 80, '⛰', s => s.longestDrill, 200),
  A('pace-40', 'Flowing', 'Endless practice: 20 notes at 40+ notes per minute', 50, '»', s => (s.practicePace >= 40 ? 1 : 0), 1),
  A('pace-80', 'Sight-reading speed', 'Endless practice: 20 notes at 80+ notes per minute', 150, '⏩', s => (s.practicePace >= 80 ? 1 : 0), 1),
  A('bpm-80', 'Up to speed', 'Pass a run at 80 BPM or faster', 60, '♪', s => (s.topBpm >= 80 ? 1 : 0), 1),
  A('days-3', 'Three days', 'Practise on 3 days in a row', 40, '☀', s => s.bestDayRun, 3),
  A('days-7', 'A full week', 'Practise on 7 days in a row', 120, '☀', s => s.bestDayRun, 7),
  A('days-30', 'Habit', 'Practise on 30 different days', 250, '❖', s => s.activeDays, 30),
  A('comeback', 'Comeback', 'Pass a run right after failing one in that chapter', 50, '↺', s => +s.comeback, 1),
  A('night', 'Night owl', 'Practise after 10 pm', 20, '☾', s => +s.night, 1),
  A('early', 'Early bird', 'Practise before 8 am', 20, '☼', s => +s.early, 1),
  A('black', 'Black keys too', 'Play a black key (try Free play)', 10, '▮', s => +s.black, 1),
];
const goalOf = (a, s) => (typeof a.goal === 'function' ? a.goal(s) : a.goal);
export function achievementState(a, s) {
  const goal = goalOf(a, s), value = Math.min(a.value(s), goal);
  return { ...a, goal, value, earned: goal > 0 && value >= goal };
}

// ---- XP and levels ----
export const XP = { note: 1, perfect: 1, lesson: 40, practice: 60, chapter: 250, fluent: 100, passed: 30, gate: 50, s: 25 };
export function xpBreakdown(s, earned) {
  const parts = [
    ['Notes read', s.ok * XP.note], ['Perfect timing', s.perfect * XP.perfect], ['Lessons', s.lessons * XP.lesson],
    ['Practices passed', s.practices * XP.practice], ['Chapters', s.chaptersDone * XP.chapter], ['Fluent notes', s.fluentEver * XP.fluent],
    ['Runs passed', s.passed * XP.passed + s.gates * XP.gate + s.sRuns * XP.s],
    ['Achievements', earned.reduce((t, a) => t + a.xp, 0)],
  ];
  return { parts, total: parts.reduce((t, p) => t + p[1], 0) };
}
export const xpToNext = level => Math.round((100 * level ** 1.3) / 10) * 10;   // ~level 10 after a few thousand notes
export const TITLES = [[1, 'Listener'], [3, 'Key finder'], [5, 'Note spotter'], [8, 'Staff reader'], [12, 'Clef crosser'], [16, 'Steady reader'],
  [20, 'Fluent reader'], [25, 'Page turner'], [30, 'Sight-reader'], [40, 'Virtuoso reader']];
export const titleFor = level => TITLES.filter(t => level >= t[0]).pop()[1];
export function levelFor(xp) {
  let level = 1, left = xp;
  while (left >= xpToNext(level)) { left -= xpToNext(level); level++; }
  const next = TITLES.find(t => t[0] > level);
  return { level, into: left, need: xpToNext(level), title: titleFor(level), nextTitle: next?.[1] ?? null, nextTitleAt: next?.[0] ?? null };
}

// ---- road to sight-reading ----
export const FUTURE = PARTS.filter((_, i) => PLANNED.some(c => c.part === i));   // the parts still being built (each a station on the road)
/** 0..1 for one chapter: lesson, practice, then tempo steps and gate passes. */
export function chapterProgress(ch, st) {
  if (st.done) return 1;
  const pre = ch.practice === false ? (st.lessonDone ? 0.3 : 0) : (st.lessonDone ? 0.15 : 0) + (st.practiceDone ? 0.15 : 0);
  const n = ch.tempos.length;
  return Math.min(0.99, pre + 0.7 * ((st.step + st.topPasses / GATE_PASSES) / n));
}
export function road(store) {
  const built = CHAPTERS.map(ch => ({ id: ch.id, name: ch.name, p: chapterProgress(ch, store.chapter(ch.id)), open: store.unlocked(ch.id) }));
  const stations = built.length + PLANNED.length;   // overall: every chapter, built or planned
  const overall = built.reduce((t, c) => t + c.p, 0) / stations;
  return { built, future: FUTURE, overall };
}

/** Everything the dashboard shows at the top, plus anything newly earned (saved with its date unless commit is false). */
export function progress(store, { commit = true } = {}) {
  const s = snapshot(store), tr = store.state.track;
  const all = ACHIEVEMENTS.map(a => achievementState(a, s));
  const fresh = all.filter(a => a.earned && !tr.achievements[a.id]);
  if (commit) fresh.forEach(a => { tr.achievements[a.id] = dayKey(); });
  const earned = all.filter(a => a.earned);
  const xp = xpBreakdown(s, earned);
  const lvl = levelFor(xp.total);
  const levelUp = tr.lastLevel != null && lvl.level > tr.lastLevel ? lvl.level : null;
  if (commit) {
    const changed = fresh.length || tr.lastLevel !== lvl.level;
    tr.lastLevel = lvl.level;
    if (changed) store.save();
  }
  return { s, all, earned, fresh, xp, lvl, levelUp, road: road(store) };
}
