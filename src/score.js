// Score, grade, flow streak and Nerve (health). See GAME_PLAN.md section 4.4.
import { TIMING_VALUE } from './judge.js';

export const NERVE = { wrong: -8, miss: -5, stray: -2, hit: 1, cleanBar: 3 };

export function grade(acc) {
  return acc >= 97 ? 'S' : acc >= 92 ? 'A' : acc >= 85 ? 'B' : acc >= 75 ? 'C' : 'D';
}

export class Scorer {
  constructor(total, { canFail = false } = {}) {
    this.total = total; this.canFail = canFail;
    this.nerve = 100; this.failed = false;
    this.streak = 0; this.maxStreak = 0; this.points = 0;
    this.counts = { perfect: 0, great: 0, good: 0, wrong: 0, miss: 0, stray: 0, short: 0 };
  }
  get multiplier() { return this.streak >= 64 ? 4 : this.streak >= 32 ? 3 : this.streak >= 16 ? 2 : 1; }
  setNerve(d) {
    this.nerve = Math.max(0, Math.min(100, this.nerve + d));
    if (this.nerve === 0 && this.canFail) this.failed = true;
  }
  apply(ev) {
    switch (ev.kind) {
      case 'hit':
        this.counts[ev.timing]++;
        this.streak++; this.maxStreak = Math.max(this.maxStreak, this.streak);
        this.points += Math.round(100 * TIMING_VALUE[ev.timing]) * this.multiplier;
        if (ev.timing !== 'good') this.setNerve(NERVE.hit);
        break;
      case 'wrong': this.counts.wrong++; this.streak = 0; this.setNerve(NERVE.wrong); break;
      case 'miss': this.counts.miss++; this.setNerve(NERVE.miss); break; // a miss pauses the streak
      case 'stray': this.counts.stray++; this.setNerve(NERVE.stray); break;
      case 'short': this.counts.short++; break;
    }
  }
  cleanBar() { this.setNerve(NERVE.cleanBar); }
}

/**
 * Final numbers from judge results.
 * accuracy = 70% pitch correctness + 30% timing quality (GAME_PLAN.md 4.4).
 */
export function summarize(results, notes) {
  const n = results.length || 1;
  let hits = 0, timing = 0, onTime = 0; const deltas = [];
  results.forEach(r => {
    if (r?.kind !== 'hit') return;
    hits++;
    timing += TIMING_VALUE[r.timing] * (r.short ? 0.5 : 1);
    if (Math.abs(r.delta) <= 100) onTime++;
    deltas.push(r.delta);
  });
  const pitchPct = (hits / n) * 100, timingPct = (timing / n) * 100;
  const accuracy = 0.7 * pitchPct + 0.3 * timingPct;
  deltas.sort((a, b) => a - b);
  const medianDelta = deltas.length ? deltas[deltas.length >> 1] : 0;
  return { accuracy, pitchPct, timingPct, onTimePct: (onTime / n) * 100, medianDelta, grade: grade(accuracy), hits, total: results.length };
}

/** Gate rule from the curriculum: >=95% correct pitches and >=90% of notes within ±100 ms. */
export const isGatePass = s => s.pitchPct >= 95 && s.onTimePct >= 90;
