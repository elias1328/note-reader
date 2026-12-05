// Progress + per-note statistics, saved in the browser (localStorage).
// Storage is injectable so the logic can be tested in Node.
import { CHAPTERS, CURRICULUM_VERSION, PRACTICE_PASS, STEP_UP, GATE_PASSES } from './chapters.js';
import { emptyTrack, trackNote, trackTiming, trackKey, trackActivity, record, backfill } from './track.js';

const KEY = 'noteReader.v1';
const RECENT = 20;          // how many recent attempts per note are kept

export function emptyState() {
  return {
    curriculum: CURRICULUM_VERSION,
    settings: { input: null, synthForMidi: true, latencyMs: 0, onboarded: false, keyHints: true, correctNote: true },
    chapters: emptyChapters(),
    notes: {},              // itemKey -> {seen, recent:[0/1], rts:[ms], last: dayNumber}
    confusions: {},         // "written>played" -> count
    history: [],            // [{date, chapter, mode, bpm, accuracy, grade, passed, ...}]
    songs: {},              // song id -> {plays, best, bestBpm, practiced, last} (songs never move chapters on)
    track: emptyTrack(),    // days, timing, keys, hours, records, achievements (track.js)
  };
}

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.state = emptyState();
    try {
      const raw = storage?.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        // the chapter list changed: keep settings and note statistics, restart chapter progress
        if (saved.curriculum !== CURRICULUM_VERSION) { delete saved.chapters; saved.curriculum = CURRICULUM_VERSION; }
        this.state = merge(emptyState(), saved);
        if (!saved.track) backfill(this.state.track, this.state);
      }
    } catch { /* corrupt data: start fresh */ }
  }
  /** For frequent events (key presses): save at most every few seconds. */
  saveSoon() { if (!this._saveT) this._saveT = setTimeout(() => { this._saveT = 0; this.save(); }, 3000); }
  save() { try { this.storage?.setItem(KEY, JSON.stringify(this.state)); } catch { /* storage full or blocked */ } }
  export() { return JSON.stringify(this.state, null, 1); }
  import(json) { this.state = merge(emptyState(), JSON.parse(json)); this.save(); }
  reset() { this.state = emptyState(); this.save(); }

  // ---- notes ----
  note(key) { return (this.state.notes[key] ??= { seen: 0, recent: [], rts: [], last: 0 }); }
  /** correct: boolean; rt: response time in ms (drills only) or null */
  recordNote(key, correct, rt = null, playedName = null, writtenName = null) {
    const n = this.note(key);
    n.seen++; n.last = today();
    n.recent.push(correct ? 1 : 0); if (n.recent.length > RECENT) n.recent.shift();
    if (rt != null && correct) { n.rts.push(Math.round(rt)); if (n.rts.length > RECENT) n.rts.shift(); }
    const tr = this.state.track;
    trackNote(tr, correct, correct ? rt : null);
    if (!tr.fluentEver[key] && this.mastery(key) === 'fluent') tr.fluentEver[key] = new Date().toISOString();
    if (!correct && playedName && writtenName) {
      const c = `${writtenName}>${playedName}`;
      this.state.confusions[c] = (this.state.confusions[c] || 0) + 1;
    }
  }
  accuracy(key) { const r = this.note(key).recent; return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; }
  medianRt(key) { const r = [...this.note(key).rts].sort((a, b) => a - b); return r.length ? r[r.length >> 1] : null; }
  /** 'new' | 'learning' | 'fluent' (GAME_PLAN.md section 6: >=95% correct, median <=0.8 s) */
  mastery(key) {
    const n = this.note(key), acc = this.accuracy(key), rt = this.medianRt(key);
    if (n.seen < 10 || acc == null) return 'new';
    if (acc >= 0.95 && rt != null && rt <= 800) return 'fluent';
    return 'learning';
  }
  /** Extra weight for picking a note: weak or slow notes come up more often. */
  weakness(key) {
    const acc = this.accuracy(key), rt = this.medianRt(key);
    if (acc == null) return 1;
    return 3 * (1 - acc) + (rt ? Math.min(2, rt / 1000) : 0.5);
  }
  /** While a note is still new, its name is shown briefly after a hit. */
  showNameAfterHit(key) { return this.note(key).seen < 20; }
  // ---- activity tracking (see track.js) ----
  get track() { return this.state.track; }
  recordTiming(timing, delta) { trackTiming(this.state.track, timing, delta); }
  recordKey(midi) {
    const now = performance.now();
    trackKey(this.state.track, midi, now, this._lastKey);
    this._lastKey = now;
    this.saveSoon();
  }
  recordActivity(kind) { trackActivity(this.state.track, kind); this.save(); }
  /** A finished drill: counts toward the day and the drill records. */
  recordDrill({ total, correct, medianRt }) {
    const tr = this.state.track;
    trackActivity(tr, 'drills');
    record(tr, 'longestDrill', total);
    if (total >= 20 && correct / total >= 0.9) record(tr, 'fastestDrill', medianRt, { lower: true });
    this.save();
  }
  /** A finished endless practice: pace and length records. */
  recordPracticeRun({ total, best, applied }) {
    const tr = this.state.track;
    if (!applied) trackActivity(tr, 'practices');
    const isRecord = best != null && record(tr, 'practicePace', Math.round(best));
    record(tr, 'longestPractice', total);
    this.save();
    return isRecord;
  }
  topConfusions(limit = 3) {
    return Object.entries(this.state.confusions).sort((a, b) => b[1] - a[1]).slice(0, limit);
  }

  // ---- chapters ----
  chapter(id) { return (this.state.chapters[id] ??= emptyChapter()); }
  /** Play (scored) needs the lesson, and for note chapters a passed Practice. */
  canPlay(id) { const st = this.chapter(id); return st.done || (st.lessonDone && (CHAPTERS[id].practice === false || st.practiceDone)); }
  lessonSeen(id) { this.chapter(id).lessonDone = true; trackActivity(this.state.track, 'lessons'); this.save(); }
  /** Returns true if this practice passed (and unlocked Play). */
  applyPractice(id, firstTry, total) {
    const st = this.chapter(id), passed = total > 0 && firstTry / total >= PRACTICE_PASS;
    if (passed) st.practiceDone = true;
    st.lessonDone = true;
    trackActivity(this.state.track, 'practices');
    record(this.state.track, 'bestPractice', total ? Math.round((100 * firstTry) / total) : null);
    this.save();
    return passed;
  }
  unlocked(id) { return id === 0 || this.chapter(id - 1)?.done || this.chapter(id)?.done; }

  /**
   * Apply a finished run to chapter progress. Returns a list of messages for the results screen.
   * Rules (GAME_PLAN.md 6, simplified for Phase 1):
   * - 88% or better at the current tempo step (not "comfortable") moves you up a step
   * - at the top step, GATE_PASSES (5) gate passes (>=95% pitch, >=90% on time) complete the chapter; they add up, a weaker run costs nothing
   * - runs that make no progress are counted (st.stuck), so the results screen can offer help
   * - a test-out run that is a gate pass completes the chapter at once
   * - 2 runs in a row below 75% move you back one tempo step
   */
  song(id) { return (this.state.songs[id] ??= { plays: 0, best: null, bestBpm: 0, practiced: 0, last: null }); }
  /** Read-only: a song's record, without creating one. */
  songStats(id) { return this.state.songs[id] ?? { plays: 0, best: null, bestBpm: 0, practiced: 0, last: null }; }
  /** A played song (scored) or a finished song practice. Returns true for a new best. */
  recordSongRun(id, { accuracy = null, bpm = 0, practice = false, streak = null, passed = false }) {
    const s = this.song(id), tr = this.state.track;
    s.last = new Date().toISOString();
    if (practice) { s.practiced++; trackActivity(tr, 'practices'); this.save(); return false; }
    s.plays++;
    trackActivity(tr, 'runs');
    record(tr, 'bestStreak', streak);
    const acc = accuracy == null ? null : Math.round(accuracy * 10) / 10;
    const better = acc != null && (s.best == null || acc > s.best);
    if (better) s.best = acc;
    if (passed && bpm > s.bestBpm) s.bestBpm = bpm;
    this.save();
    return better;
  }
  applyRun(chId, { mode, summary, gatePass, bpm, failed, streak = null, score = null, ms = null }) {
    const ch = CHAPTERS[chId], st = this.chapter(chId), msgs = [];
    const top = ch.tempos.length - 1;
    const passed = !failed && summary.accuracy >= 92;
    const r1 = x => Math.round(x * 10) / 10;
    this.state.history.push({
      date: new Date().toISOString(), chapter: chId, mode, bpm, accuracy: r1(summary.accuracy), grade: summary.grade, passed,
      failed: !!failed, gate: !!gatePass, pitch: r1(summary.pitchPct), onTime: r1(summary.onTimePct), offset: Math.round(summary.medianDelta || 0),
      hits: summary.hits, total: summary.total, streak, score, ms: ms == null ? null : Math.round(ms),
    });
    const tr = this.state.track;
    trackActivity(tr, 'runs');
    record(tr, 'bestStreak', streak); record(tr, 'bestScore', score);
    if (passed && !ch.rhythmOnly) record(tr, 'topBpm', bpm);
    if (passed && ms && !ch.rhythmOnly) record(tr, 'readingSpeed', Math.round((summary.hits / ms) * 60000));
    if (!st.best || summary.accuracy > st.best) st.best = Math.round(summary.accuracy * 10) / 10;

    // your own tempo: like Stretch when it is at least the current step's tempo, otherwise like Comfortable
    if (mode === 'custom') mode = bpm >= ch.tempos[st.step] ? 'stretch' : 'comfortable';
    if (mode === 'testout') {
      if (gatePass && !failed && !st.done) { st.done = true; st.step = top; msgs.push(`Test-out passed! ${ch.name} is complete.`); }
      else if (!st.done) msgs.push('Test-out not passed. Needed: 95% correct notes and 90% on time.');
      this.save(); return msgs;
    }
    const stepUp = !failed && summary.accuracy >= STEP_UP;
    let progressed = false;
    if (summary.accuracy < 75 && !failed) {
      st.lowRuns++;
      if (st.lowRuns >= 2 && st.step > 0) { st.step--; st.lowRuns = 0; msgs.push(`Two tough runs in a row: tempo lowered to ${ch.tempos[st.step]} BPM. Slow and clean builds speed fastest.`); }
    } else st.lowRuns = 0;

    if (mode !== 'comfortable' && stepUp) {
      if (st.step < top) { st.step++; progressed = true; msgs.push(`Tempo step up! Next runs: ${ch.tempos[st.step]} BPM.`); }
      else if (!st.done) {
        if (gatePass) {
          st.topPasses++; progressed = true;
          if (st.topPasses >= GATE_PASSES) { st.done = true; msgs.push(`Chapter complete! ${CHAPTERS[chId + 1] ? CHAPTERS[chId + 1].name + ' is unlocked.' : ''}`); }
          else msgs.push(`Gate pass ${st.topPasses}/${GATE_PASSES} at top tempo.`);
        } else msgs.push(`Good run, but not a gate pass: that needs 95% correct notes and 90% on time. You keep your ${st.topPasses}/${GATE_PASSES}.`);
      }
    }
    if (mode !== 'comfortable' && !st.done) st.stuck = progressed ? 0 : (st.stuck || 0) + 1;
    this.save();
    return msgs;
  }
}

function emptyChapter() { return { step: 0, topPasses: 0, done: false, lowRuns: 0, best: null, lessonDone: false, practiceDone: false, furthest: 0, stuck: 0 }; }
function emptyChapters() { return Object.fromEntries(CHAPTERS.map(c => [c.id, emptyChapter()])); }
const today = () => Math.floor(Date.now() / 86400000);
function merge(base, saved) {
  for (const k of Object.keys(saved)) {
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) base[k] = merge(base[k], saved[k]);
    else base[k] = saved[k];
  }
  return base;
}
