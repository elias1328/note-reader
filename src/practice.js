// Practice: real (freshly generated) music, but the staff WAITS at every note until you play it.
// No clock and no score for timing: just reading. Passing it (85% right on the first try) unlocks Play.
// Endless: new bars keep arriving ahead of you (old ones are dropped behind), with a live pace.
import { generate } from './generator.js';
import { StaffView } from './render.js';
import { PageView } from './page.js';
import { itemKey, noteName, spell, spelledName } from './music.js';
import { KeyboardView } from './keyboard.js';
import { ghostTracker, isNewNote, hintUpdater } from './assist.js';
import { PRACTICE_PASS } from './chapters.js';
import { playable } from './notation.js';

const CHUNK = 4;        // bars generated at a time in endless mode
const KEEP = 12;        // bars kept in the view (the oldest 4 are dropped behind you)
export const PACE_WINDOW = 20;

/** Append exercise b after a (beats and bars shifted). */
export function appendEx(a, b) {
  return { ...a, bars: a.bars + b.bars, totalBeats: a.totalBeats + b.totalBeats,
    events: [...a.events, ...b.events.map(e => ({ ...e, beat: e.beat + a.totalBeats, bar: e.bar + a.bars }))] };
}
/** Drop the first n bars. Returns the shorter exercise, how many events went and how many beats. */
export function dropBars(ex, n) {
  const k = ex.events.findIndex(e => e.bar >= n), shift = ex.events[k].beat;
  return { ex: { ...ex, bars: ex.bars - n, totalBeats: ex.totalBeats - shift, events: ex.events.slice(k).map(e => ({ ...e, beat: e.beat - shift, bar: e.bar - n })) }, events: k, beats: shift };
}
/** Notes per minute over each run of `w` notes; the best one. times = when each note was played (ms). */
export function bestPace(times, w = PACE_WINDOW) {
  let best = null;
  for (let i = w; i < times.length; i++) { const p = (w * 60000) / (times[i] - times[i - w]); if (best == null || p > best) best = p; }
  return best;
}

/** ex: a fixed piece (a song) instead of generated music. Songs are not chapter practice: onEnd gets the counts only. */
export function startPractice({ root, ch, app, onEnd, bars = 4, endless = false, title = null, ex: given = null }) {
  if (ch.page) endless = false;   // a page is a whole piece
  const { store, input } = app;
  const S = store.state.settings;
  const weightsNow = () => Object.fromEntries(ch.items.map((it, i) => [i, store.weakness(itemKey(it.midi, it.clef))]));
  const variant = ch.variants ? Math.floor(Math.random() * ch.variants.length) : null;   // endless: one key for the whole session
  const gen = from => generate(ch, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, bpm: 60, weights: weightsNow(), bars: endless ? CHUNK : bars, open: endless, from, variant });
  let ex = given ?? gen();
  if (endless) ex = appendEx(ex, gen(lastPitch(ex)));
  let notes = noteList(ex);
  const HINT = `Play the note at the blue line (a chord: all its notes, in any order). Rests are skipped. Esc = ${endless ? 'stop and see how it went' : 'stop'}`;
  root.innerHTML = `
    <div class="game${ex.page ? ' paged' : ''}">
      <div class="hud"><span>${title ?? `${ch.id}. ${ch.name} · Practice${endless ? ' · endless' : ''}`}</span><span id="pos"></span><span class="acc" id="acc">${endless ? '' : 'no clock: the music waits for you'}</span></div>
      <div class="stage"><canvas id="cv"></canvas></div>
      <div class="hint" id="hint">${HINT}</div>
      <div id="kb"></div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = ex.page ? new PageView($('cv').parentElement, ch.staff) : new StaffView($('cv'), ch.staff);
  view.layout(ex);
  const onResize = () => view.resize();
  window.addEventListener('resize', onResize);
  const kb = new KeyboardView($('kb'));
  const unfollow = kb.follow(input), ghosts = ghostTracker(input), setHints = hintUpdater(kb);
  app.audio.ensure();

  let fx = new Array(ex.events.length).fill(null);
  let cur = 0, shown = -1.5, firstTry = true, firstRight = 0, total = 0, helpAt = 0, wrongAt = 0, ended = false, raf = 0, pending = null;
  let counted = new Set(), lastFrame = null;
  const times = [], firsts = [], per = {};   // endless: when each note was played, right first try or not, per-note tallies

  // endless: once you reach the last piece, add a new one; keep at most KEEP bars
  function extend() {
    if (!endless || (notes[cur] && notes[cur].bar < ex.bars - CHUNK)) return;
    ex = appendEx(ex, gen(lastPitch(ex)));
    if (ex.bars > KEEP) {
      const d = dropBars(ex, CHUNK), gone = notes.filter(n => n.items[0].i < d.events).length;
      ex = d.ex; fx = fx.slice(d.events); shown -= d.beats; cur -= gone;
      counted = new Set([...counted].map(x => x - d.events).filter(x => x >= 0));   // counted holds event numbers
    }
    fx.length = ex.events.length; fx = Array.from(fx, x => x ?? null);
    notes = noteList(ex);
    view.layout(ex);
  }

  function liveStats() {
    if (!endless || !total) return;
    const lastN = firsts.slice(-30), ok = lastN.filter(Boolean).length;
    const pace = times.length > 5 ? Math.round(((Math.min(times.length, PACE_WINDOW + 1) - 1) * 60000) / (times.at(-1) - times[Math.max(0, times.length - PACE_WINDOW - 1)])) : null;
    const best = bestPace(times);
    $('acc').innerHTML = `${total} notes · ${Math.round((100 * ok) / lastN.length)}% first try${pace ? ` · <b>${pace}</b> notes/min` : ''}${best ? ` <small>(best ${Math.round(best)})</small>` : ''}`;
  }

  function loop() {
    if (ended) return;
    const now = performance.now();
    const target = cur < notes.length ? notes[cur].beat : ex.totalBeats;
    // glide to the next note: the same speed at any frame rate (12% per 60 Hz frame); never lag more than 2 beats
    const dt = Math.min(250, now - (lastFrame ?? now)); lastFrame = now;
    shown += (target - shown) * (1 - Math.exp(-dt / 130));
    shown = Math.max(shown, target - 2);
    view.frame(shown, fx, new Set(), now, ghosts.list(now));
    const step = notes[cur], h = {};
    if (step) {
      const helped = wrongAt && now - wrongAt > 2000, left = step.items.filter(it => !step.got.has(it.i));
      if (helped) {
        left.forEach(it => (h[it.e.midi] = 'start'));
        if (!helpAt) { helpAt = now; $('hint').textContent = `${left.length > 1 ? `These notes are ${left.map(it => written(it.e)).join(' + ')}` : `This note is ${written(left[0].e)}`}: gold on the keyboard. Play ${left.length > 1 ? 'them' : 'it'} to go on.`; }
      } else if (S.keyHints) left.forEach(it => { if ((cur === 0 && !total) || isNewNote(store, it.e.midi, it.e.clef)) h[it.e.midi] = cur === 0 && !total ? 'start' : 'new'; });
    }
    setHints(h);
    $('pos').textContent = endless ? '' : `${Math.min(cur + 1, notes.length)} / ${notes.length}`;
    raf = requestAnimationFrame(loop);
  }

  const off = input.on(e => {
    if (ended || e.type !== 'on' || cur >= notes.length || pending) return;
    const step = notes[cur], now = performance.now();
    const match = step.items.find(it => it.e.midi === e.midi && !step.got.has(it.i));
    if (match) {
      // a chord: every note of it, in any order (each counts once)
      const { e: n, i } = match, key = itemKey(n.midi, n.clef);
      step.got.add(i);
      if (!counted.has(i)) { counted.add(i); store.recordNote(key, true, null); firstRight++; tally(key, true); }
      fx[i] = { state: 'hit', timing: 'perfect', delta: 0, at: now, name: store.showNameAfterHit(key) || !firstTry };
      total++; times.push(now); firsts.push(firstTry);
      if (step.got.size < step.items.length) return;
      firstTry = true; wrongAt = 0; helpAt = 0;
      $('hint').textContent = HINT;
      cur++;
      if (endless) { extend(); liveStats(); }
      else if (cur >= notes.length) pending = setTimeout(() => finish(false), 700);
    } else if (step.items.some(it => it.e.midi === e.midi)) {
      // already played this note of the chord: no harm done
    } else {
      // the wrong key counts against the nearest note of the chord that is still to play
      const left = step.items.filter(it => !step.got.has(it.i));
      const { e: n, i } = left.reduce((a, b) => (Math.abs(b.e.midi - e.midi) < Math.abs(a.e.midi - e.midi) ? b : a));
      const key = itemKey(n.midi, n.clef);
      if (!counted.has(i)) { counted.add(i); store.recordNote(key, false, null, noteName(e.midi), noteName(n.midi)); tally(key, false); }
      firstTry = false; wrongAt = now; helpAt = 0;
      fx[i] = { state: 'wrong', played: e.midi, at: now };
      $('hint').textContent = `You played ${noteName(e.midi)} (in orange on the staff). The written note is ${e.midi < n.midi ? 'higher: further right' : 'lower: further left'}.`;
    }
  });
  /** The note's name as written (B♭4 in F major, not A♯4). */
  const written = e => { const sp = e.spell != null ? { dia: e.spell, alter: e.alter ?? 0 } : spell(e.midi, ex.key || 0); return spelledName(sp.dia, sp.alter); };
  function tally(key, ok) { const t = (per[key] ??= { n: 0, ok: 0 }); t.n++; if (ok) t.ok++; }
  if (window.__noteReaderDebug) window.__noteReaderDebug.practice = { next: () => notes[cur]?.items.find(it => !notes[cur].got.has(it.i))?.e, view: () => ({ bars: ex.bars, events: ex.events.length, cur, shown }) };   // automated play-tests only
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(!endless || total < 1); } };
  window.addEventListener('keydown', onKey);
  raf = requestAnimationFrame(loop);

  function finish(aborted) {
    if (ended) return;
    ended = true; cancelAnimationFrame(raf); clearTimeout(pending); off(); unfollow(); ghosts.dispose();
    window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    if (aborted) { store.save(); return onEnd({ aborted: true }); }
    if (endless) {
      const best = bestPace(times), mins = times.length > 1 ? (times.at(-1) - times[0]) / 60000 : 0;
      // pace per block of 10 notes, to see it rise
      const blocks = [];
      for (let i = 10; i < times.length; i += 10) blocks.push((10 * 60000) / (times[i] - times[i - 10]));
      const applied = typeof ch.id === 'number' && total >= 20;
      const passed = applied ? store.applyPractice(ch.id, firstRight, total) : false;
      const isRecord = store.recordPracticeRun({ total, best, applied });
      return onEnd({ practice: true, endless: true, isRecord, firstRight, total, passed, best, avg: mins ? (times.length - 1) / mins : null, blocks,
        perNote: Object.entries(per).map(([key, v]) => ({ key, ...v })).sort((a, b) => a.ok / a.n - b.ok / b.n) });
    }
    const n = notes.reduce((t, st) => t + st.items.length, 0);
    if (ch.song) { store.recordSongRun(ch.songId, { practice: true }); return onEnd({ practice: true, song: true, firstRight, total: n }); }
    const passed = store.applyPractice(ch.id, firstRight, n);
    onEnd({ practice: true, firstRight, total: n, passed, need: Math.ceil(n * PRACTICE_PASS) });
  }
}

/** The steps to play: everything that starts on the same beat (a chord, or both hands) is one step. Tied-on notes are not played again. */
function noteList(ex) {
  const steps = [];
  for (const p of playable(ex)) {
    const last = steps.at(-1);
    if (last && Math.abs(last.beat - p.e.beat) < 1e-6) last.items.push({ e: p.e, i: p.i });
    else steps.push({ beat: p.e.beat, bar: p.e.bar, items: [{ e: p.e, i: p.i }], got: new Set() });
  }
  return steps;
}
const lastPitch = ex => [...ex.events].reverse().find(e => !e.rest)?.midi ?? null;
