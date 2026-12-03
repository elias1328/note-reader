// Activity tracking: per-day totals, timing, keys played, practice hours and personal records.
// Pure functions on a plain object (state.track), so they are easy to test.

export const TIMING_BIN = 10;           // ms per bar of the early/late histogram
export const TIMING_RANGE = 180;        // ± ms (the "good" window)
const BINS = (2 * TIMING_RANGE) / TIMING_BIN + 1;
export const IDLE_GAP = 20000;          // a pause longer than this is not counted as practice time

export function emptyTrack() {
  return {
    since: null,                        // first day tracked (YYYY-MM-DD)
    days: {},                           // 'YYYY-MM-DD' -> emptyDay()
    timing: Array(BINS).fill(0),        // hits per 10 ms bin, -180 .. +180 ms
    hours: Array(24).fill(0),           // practice ms per hour of the day
    keys: {},                           // midi -> presses
    total: { notes: 0, ok: 0, perfect: 0, great: 0, good: 0, keys: 0, ms: 0 },
    records: {},                        // name -> { value, date }
    fluentEver: {},                     // note key -> date it first became fluent
    achievements: {},                   // id -> date earned
  };
}
export function emptyDay() {
  return { ms: 0, notes: 0, ok: 0, perfect: 0, great: 0, good: 0, keys: 0, runs: 0, drills: 0, practices: 0, lessons: 0, rtSum: 0, rtN: 0 };
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };

export function day(track, d = new Date()) {
  const k = dayKey(d);
  track.since ??= k;
  return (track.days[k] ??= emptyDay());
}

export function trackNote(track, ok, rt, d = new Date()) {
  const t = day(track, d);
  t.notes++; track.total.notes++;
  if (ok) { t.ok++; track.total.ok++; }
  if (ok && rt != null) { t.rtSum += rt; t.rtN++; }
}

export function trackTiming(track, timing, delta, d = new Date()) {
  const t = day(track, d);
  if (t[timing] != null) { t[timing]++; track.total[timing]++; }
  const i = Math.round((Math.max(-TIMING_RANGE, Math.min(TIMING_RANGE, delta)) + TIMING_RANGE) / TIMING_BIN);
  track.timing[i]++;
}

/** A key press. Time between presses counts as practice, unless the pause was long. */
export function trackKey(track, midi, now, last, d = new Date()) {
  const t = day(track, d);
  t.keys++; track.total.keys++;
  track.keys[midi] = (track.keys[midi] || 0) + 1;
  if (last != null && now - last > 0 && now - last < IDLE_GAP) {
    const gap = now - last;
    t.ms += gap; track.total.ms += gap; track.hours[d.getHours()] += gap;
  }
}

export function trackActivity(track, kind, d = new Date()) { const t = day(track, d); if (t[kind] != null) t[kind]++; }

/** Keep the higher (or lower) value. Returns true when it is a new record. */
export function record(track, name, value, { lower = false, d = new Date() } = {}) {
  if (value == null || Number.isNaN(value)) return false;
  const r = track.records[name];
  if (r && (lower ? value >= r.value : value <= r.value)) return false;
  track.records[name] = { value, date: dayKey(d) };
  return true;
}

/** Days in a row with practice, ending today (or yesterday: today is not over yet). */
export function dayRuns(track, today = dayKey()) {
  const active = k => { const t = track.days[k]; return t && (t.notes > 0 || t.ms > 0); };
  let cur = 0, k = active(today) ? today : addDays(today, -1);
  while (active(k)) { cur++; k = addDays(k, -1); }
  let best = 0, run = 0, prev = null;
  for (const k2 of Object.keys(track.days).filter(active).sort()) {
    run = prev && addDays(prev, 1) === k2 ? run + 1 : 1;
    best = Math.max(best, run); prev = k2;
  }
  return { current: cur, best };
}

/** Rebuild what we can from data saved before tracking existed. */
export function backfill(track, state) {
  for (const h of state.history || []) {
    const d = new Date(h.date);
    if (!Number.isNaN(d.getTime())) trackActivity(track, 'runs', d);
  }
  let notes = 0, ok = 0;
  for (const n of Object.values(state.notes || {})) {
    const acc = n.recent?.length ? n.recent.reduce((a, b) => a + b, 0) / n.recent.length : 0;
    notes += n.seen || 0; ok += Math.round((n.seen || 0) * acc);
  }
  track.total.notes += notes; track.total.ok += ok;
  track.backfilled = true;
}
