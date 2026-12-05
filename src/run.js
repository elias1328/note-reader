// One scored Sight-Reading Run: count-in, scrolling staff, judging, Nerve, streak, then results.
import { generate, toTimedNotes } from './generator.js';
import { tempoFor, WINDOWS } from './chapters.js';
import { Judge } from './judge.js';
import { Scorer, summarize, isGatePass } from './score.js';
import { StaffView } from './render.js';
import { PageView } from './page.js';
import { itemKey, noteName } from './music.js';
import { KeyboardView } from './keyboard.js';
import { ghostTracker, keyHints, hintUpdater } from './assist.js';


/**
 * ch: a chapter, or for a song a pseudo-chapter {song: true, id, name, staff, items}; then pass ex (the song,
 * already at its tempo) and mode 'song'. Songs are scored but never move chapter progress.
 */
export function startRun({ root, ch, mode, app, onEnd, ex: given = null, bpm: chosen = null }) {
  const { store, audio, input } = app;
  const settings = store.state.settings, isSong = mode === 'song';
  let bpm, ex;
  if (isSong) { ex = given; bpm = ex.bpm; }
  else {
    const st = store.chapter(ch.id);
    const step = mode === 'testout' ? ch.tempos.length - 1 : st.step;
    bpm = mode === 'testout' ? ch.tempos.at(-1) : mode === 'custom' && chosen ? chosen : tempoFor(ch, step, mode);
    const weights = ch.items ? Object.fromEntries(ch.items.map((it, i) => [i, store.weakness(itemKey(it.midi, it.clef))])) : null;
    ex = generate(ch, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, bpm, weights });
  }
  // count-in: two bars of clicks; a pickup (upbeat) comes in at the end of the second bar
  const L = ex.beatsPerBar ?? 4, pickup = ex.pickup ?? 0, COUNT_IN_BEATS = 2 * L - pickup;
  const barBeat = b => (((b - pickup) % L) + L) % L;
  const tick = 4 / (ex.time?.[1] ?? 4);   // the metronome clicks quarters, or eighths in x/8 time
  const notes = toTimedNotes(ex);
  const beatMs = 60000 / bpm;
  const canFail = mode === 'push' || mode === 'testout';
  const judge = new Judge(notes, { windows: WINDOWS, anyKey: !!ch.rhythmOnly });
  const scorer = new Scorer(notes.length, { canFail });
  const evIndex = notes.map(n => ex.events.indexOf(n.event));
  const fx = new Array(ex.events.length).fill(null);
  const goldBars = new Set(), checkedBars = new Set();
  const runConf = {}, runTrouble = {};
  const modeLabel = { comfortable: 'Comfortable', stretch: 'Stretch', push: 'Push me', testout: 'Test-out', song: 'Song', custom: 'Your tempo' }[mode];

  root.innerHTML = `
    <div class="game${ex.page ? ' paged' : ''}" id="game">
      <div class="hud">
        <span>${isSong ? ch.name : `${ch.id}. ${ch.name}`}</span>
        <span>${bpm} BPM · ${modeLabel}${canFail ? ' · can fail' : ''}</span>
        <span class="acc" id="acc">&nbsp;</span>
      </div>
      <div class="nerve ${canFail ? '' : 'info'}" title="Nerve"><div id="nerve"></div></div>
      <div class="stage"><canvas id="cv"></canvas><div class="count" id="count"></div><div class="streak" id="streak"></div></div>
      <div class="progress"><div id="prog"></div></div>
      <div id="kb"></div>
      <div class="hint">Esc = stop · ${ch.rhythmOnly ? 'any key counts: play on the beat, hold long notes, stay silent on rests' : 'read the note, play it on the beat, keep going after mistakes'}</div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = ex.page ? new PageView($('cv').parentElement, ch.staff) : new StaffView($('cv'), ch.staff);
  view.layout(ex);
  const onResize = () => view.resize();
  window.addEventListener('resize', onResize);
  const kb = new KeyboardView($('kb'));
  const unfollow = kb.follow(input), ghosts = ghostTracker(input), setHints = hintUpdater(kb);

  const ctx = audio.ensure();
  const bus = audio.newBus();
  const lat = Number(settings.latencyMs) || 0;
  const lastBeat = ex.totalBeats;
  let T0 = null;   // time of beat 0 (heard); set once the audio clock is steady
  let pedal = false, ended = false, raf = 0, clickTimer = 0, nextClick = -COUNT_IN_BEATS;

  // Metronome: each click is scheduled just before it is due, from the audio clock's latest reading,
  // so it lands exactly when its beat reaches the line (scheduling them all at the start let them drift).
  function scheduleClicks() {
    const horizon = performance.now() + 200;
    while (nextClick < lastBeat && T0 + nextClick * beatMs < horizon) {
      audio.click(T0 + nextClick * beatMs, Math.abs(barBeat(nextClick)) < 1e-6 || Math.abs(barBeat(nextClick) - L) < 1e-6, bus);
      nextClick += tick;
    }
  }

  function noteFor(i) { return notes[i]; }
  function record(i, ok, played) {
    const n = noteFor(i);
    if (ch.rhythmOnly) return;
    const key = itemKey(n.midi, n.clef);
    store.recordNote(key, ok, null, played != null ? noteName(played) : null, noteName(n.midi));
    if (!ok) {
      runTrouble[key] = (runTrouble[key] || 0) + 1;
      if (played != null) { const c = `${noteName(n.midi)}>${noteName(played)}`; runConf[c] = (runConf[c] || 0) + 1; }
    }
  }
  // After a mistake, the right note is played once, softly, so your ear learns it (feedback, never a prompt).
  // It is skipped if you already found the right key: two copies of one note a moment apart sound like a stutter.
  const heldKeys = new Set(), lastOn = new Map(), ghostTimers = new Set();
  // markings: how hard each played note was struck (MIDI velocity) and how long it was held
  const lastVel = new Map(), played = [];   // played[i] = {vel, midi (from a MIDI keyboard?), on, off}
  function ghost(i) {
    const n = noteFor(i);
    if (ch.rhythmOnly || mode === 'testout' || settings.correctNote === false) return;
    const at = T0 + n.t + WINDOWS.good + 250;
    const id = setTimeout(() => {
      ghostTimers.delete(id);
      if (ended || heldKeys.has(n.midi) || (lastOn.get(n.midi) ?? -1e9) > T0 + n.t - WINDOWS.good) return;   // you already played it after this note came up
      audio.note(n.midi, { velocity: 55, gain: 0.7, bus, dur: 0.7 });
    }, Math.max(0, at - performance.now()));
    ghostTimers.add(id);
  }
  function handle(ev, now) {
    if (!ev) return;
    scorer.apply(ev);
    const i = ev.index;
    if (ev.kind === 'hit') {
      const n = noteFor(i), key = ch.rhythmOnly ? null : itemKey(n.midi, n.clef);
      fx[evIndex[i]] = { state: 'hit', timing: ev.timing, delta: ev.delta, at: now, name: key && mode !== 'testout' && store.showNameAfterHit(key) };
      played[i] = { ...(lastVel.get(n.midi) ?? {}), on: now, off: null };
      record(i, true);
      store.recordTiming(ev.timing, ev.delta);
    } else if (ev.kind === 'wrong') {
      fx[evIndex[i]] = { state: 'wrong', played: ev.played, at: now }; record(i, false, ev.played); ghost(i);
    } else if (ev.kind === 'miss') {
      fx[evIndex[i]] = { state: 'miss', at: now }; record(i, false, null); ghost(i);
    } else if (ev.kind === 'short') {
      if (fx[evIndex[i]]) fx[evIndex[i]].short = true;
    }
  }

  const off = input.on(e => {
    if (ended || T0 == null) return;
    const now = performance.now();
    if (e.type === 'pedal') { pedal = e.down; return; }
    if (e.type === 'on') { heldKeys.add(e.midi); lastOn.set(e.midi, now); lastVel.set(e.midi, { vel: e.velocity, midi: e.source === 'midi' }); }
    else if (e.type === 'off') {
      heldKeys.delete(e.midi);
      const k = played.findLastIndex((p, i) => p && p.off == null && notes[i].midi === e.midi);
      if (k >= 0) played[k].off = now;
    }
    const rel = e.t - lat - T0;
    if (e.type === 'on') handle(judge.noteOn(e.midi, rel), now);   // the sound itself is played by main.js
    else if (e.type === 'off') {
      if (pedal) judge.pedalHolds(e.midi); else handle(judge.noteOff(e.midi, rel), now);
    }
  });
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(true); } };
  window.addEventListener('keydown', onKey);

  function checkBars() {
    for (let b = 0; b < ex.bars; b++) {
      if (checkedBars.has(b)) continue;
      const idx = notes.map((n, i) => i).filter(i => notes[i].bar === b);
      if (!idx.every(i => judge.results[i])) continue;
      checkedBars.add(b);
      const rs = idx.map(i => judge.results[i]);
      if (rs.length && rs.every(r => r.kind === 'hit' && r.timing !== 'good')) scorer.cleanBar();
      if (rs.length && rs.every(r => r.kind === 'hit' && r.timing === 'perfect')) goldBars.add(b);
    }
  }

  function loop() {
    if (ended) return;
    const now = performance.now();
    const rel = now - T0, beat = rel / beatMs;
    for (const m of judge.update(rel - lat)) handle(m, now);
    checkBars();
    view.frame(beat, fx, goldBars, now, ghosts.list(now));
    // keyboard hints: start note during the count-in, then only brand-new notes
    let nextIdx = judge.first; while (nextIdx < notes.length && judge.results[nextIdx]) nextIdx++;
    const hints = keyHints({ ch, store, countIn: beat < 0, first: notes[0], next: notes[nextIdx], variant: ex.variant });
    setHints(hints);
    // HUD
    const count = $('count');
    if (beat < 0) {
      const b = Math.floor(beat / tick + 1e-6) * tick, lastBar = beat > -L - pickup, n = Math.round(barBeat(b) / tick) % Math.round(L / tick);
      count.innerHTML = (lastBar ? String(n + 1) : (n === 0 ? 'Get ready' : '·')) + (Object.values(hints).includes('start') ? '<small>Start on the gold key</small>' : '');
    } else count.textContent = '';
    $('nerve').style.width = scorer.nerve + '%';
    $('nerve').className = scorer.nerve < 30 ? 'low' : '';
    const judged = judge.results.filter(Boolean).length;
    if (judged) $('acc').textContent = Math.round(summarize(judge.results.filter(Boolean)).accuracy) + '%';
    $('streak').textContent = scorer.streak >= 4 ? `${scorer.streak} streak${scorer.multiplier > 1 ? ' ×' + scorer.multiplier : ''}` : '';
    $('game').classList.toggle('glow', scorer.streak >= 16);
    $('prog').style.width = Math.max(0, Math.min(100, (beat / lastBeat) * 100)) + '%';
    if (scorer.failed) return finish(false, true);
    if (judge.done && rel > lastBeat * beatMs + 400) return finish(false);
    raf = requestAnimationFrame(loop);
  }
  // wait for a steady audio clock, then start the count-in
  view.frame(-COUNT_IN_BEATS - 1, fx, goldBars, performance.now(), []);
  $('count').textContent = 'Starting the sound…';
  audio.ready().then(() => {
    if (ended) return;
    T0 = performance.now() + 700 + COUNT_IN_BEATS * beatMs;
    if (window.__noteReaderDebug) window.__noteReaderDebug.run = { notes, T0, beatMs, ex };   // for automated play-tests only
    scheduleClicks(); clickTimer = setInterval(scheduleClicks, 25);
    raf = requestAnimationFrame(loop);
  });

  /** How the markings went (not part of the grade): staccato notes short, and p softer than f (needs a MIDI keyboard). */
  function markingNotes() {
    const out = [];
    const st = notes.map((n, i) => i).filter(i => notes[i].event.stacc && played[i]?.off != null);
    if (st.length >= 2) {
      const short = st.filter(i => played[i].off - played[i].on < Math.max(160, notes[i].durMs * 0.6)).length;
      out.push(`Staccato: ${short} of ${st.length} dotted notes short${short >= st.length * 0.75 ? ' ✓' : '. Let go sooner: bounce off the key'}.`);
    }
    const byDyn = {};
    notes.forEach((n, i) => { if (n.event.dyn && played[i]?.midi && played[i].vel) (byDyn[n.event.dyn] ??= []).push(played[i].vel); });
    const levels = ['pp', 'p', 'mp', 'mf', 'f', 'ff'].filter(l => byDyn[l]?.length >= 2);
    if (levels.length >= 2) {
      const avg = l => Math.round(byDyn[l].reduce((a, b) => a + b, 0) / byDyn[l].length);
      const ok = levels.every((l, k) => k === 0 || avg(l) >= avg(levels[k - 1]) + 6);
      out.push(`Dynamics (how hard you struck the keys, 1-127): ${levels.map(l => `${l} ${avg(l)}`).join(' · ')}${ok ? ' ✓' : `. Make the difference bigger: ${levels[0]} lighter, ${levels.at(-1)} stronger`}.`);
    } else if (notes.some(n => n.event.dynMark) && !played.some(p => p?.midi)) out.push('Dynamics (p, mf, f) can only be checked with a MIDI keyboard that senses how hard you play: read them anyway.');
    return out;
  }

  function finish(aborted, failed = false) {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf); clearInterval(clickTimer); off(); unfollow(); ghosts.dispose(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    ghostTimers.forEach(clearTimeout); ghostTimers.clear();
    audio.stopBus(bus);
    if (aborted) { store.save(); return onEnd({ aborted: true }); }
    const done = judge.results.map(r => r ?? { kind: 'miss' });
    const summary = summarize(done);
    const gatePass = !failed && isGatePass(summary);
    const reachedBar = failed ? (notes[Math.max(0, judge.first - 1)]?.bar ?? 0) + 1 : ex.bars;
    const ms = Math.max(0, performance.now() - T0);
    if (isSong) {
      const passed = !failed && summary.accuracy >= 92;
      const isBest = store.recordSongRun(ch.songId, { accuracy: summary.accuracy, bpm, streak: scorer.maxStreak, passed });
      return onEnd({ song: true, summary, scorer, msgs: markingNotes(), failed, gatePass, bpm, mode, reachedBar, bars: ex.bars, isBest, passed, ms });
    }
    const chState = store.chapter(ch.id);
    if (failed) chState.furthest = Math.max(chState.furthest || 0, reachedBar);
    const msgs = [...store.applyRun(ch.id, { mode, summary, gatePass, bpm, failed, streak: scorer.maxStreak, score: scorer.points, ms }), ...markingNotes()];
    const trouble = Object.entries(runTrouble).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    const confusions = Object.entries(runConf).sort((a, b) => b[1] - a[1]).slice(0, 3);
    onEnd({ summary, scorer, msgs, failed, gatePass, bpm, mode, reachedBar, bars: ex.bars, furthest: chState.furthest, trouble, confusions, seed: ex.seed });
  }
}
