// Practice: real (freshly generated) music, but the staff WAITS at every note until you play it.
// No clock and no score for timing: just reading. Passing it (85% right on the first try) unlocks Play.
import { generate } from './generator.js';
import { StaffView, COLORS } from './render.js';
import { itemKey, noteName } from './music.js';
import { KeyboardView } from './keyboard.js';
import { ghostTracker, isNewNote, hintUpdater } from './assist.js';
import { PRACTICE_PASS } from './chapters.js';

export function startPractice({ root, ch, app, onEnd, bars = 4 }) {
  const { store, input } = app;
  const S = store.state.settings;
  const weights = Object.fromEntries(ch.items.map((it, i) => [i, store.weakness(itemKey(it.midi, it.clef))]));
  const ex = generate(ch, { seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, bpm: 60, weights, bars });
  const notes = ex.events.map((e, i) => ({ e, i })).filter(n => !n.e.rest);
  root.innerHTML = `
    <div class="game">
      <div class="hud"><span>${ch.id}. ${ch.name} · Practice</span><span id="pos"></span><span class="acc">no clock: the music waits for you</span></div>
      <div class="stage"><canvas id="cv"></canvas></div>
      <div class="hint" id="hint">Play the note at the blue line. Rests are skipped. Esc = stop</div>
      <div id="kb"></div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = new StaffView($('cv'), ch.staff);
  view.layout(ex);
  const onResize = () => view.resize();
  window.addEventListener('resize', onResize);
  const kb = new KeyboardView($('kb'));
  const unfollow = kb.follow(input), ghosts = ghostTracker(input), setHints = hintUpdater(kb);
  app.audio.ensure();

  const fx = new Array(ex.events.length).fill(null);
  let cur = 0, shown = -1.5, firstTry = true, firstRight = 0, helpAt = 0, wrongAt = 0, ended = false, raf = 0, pending = null;
  const counted = new Set();

  function loop() {
    if (ended) return;
    const now = performance.now();
    const target = cur < notes.length ? notes[cur].e.beat : ex.totalBeats;
    shown += (target - shown) * 0.12;                        // glide to the next note
    view.frame(shown, fx, new Set(), now, ghosts.list(now));
    const n = notes[cur]?.e, h = {};
    if (n) {
      const helped = wrongAt && now - wrongAt > 2000;
      if (helped) { h[n.midi] = 'start'; if (!helpAt) { helpAt = now; $('hint').textContent = `This note is ${noteName(n.midi)}: gold on the keyboard. Play it to go on.`; } }
      else if (S.keyHints && (cur === 0 || isNewNote(store, n.midi, n.clef))) h[n.midi] = cur === 0 ? 'start' : 'new';
    }
    setHints(h);
    $('pos').textContent = `${Math.min(cur + 1, notes.length)} / ${notes.length}`;
    raf = requestAnimationFrame(loop);
  }

  const off = input.on(e => {
    if (ended || e.type !== 'on' || cur >= notes.length || pending) return;
    const { e: n, i } = notes[cur], key = itemKey(n.midi, n.clef), now = performance.now();
    if (e.midi === n.midi) {
      if (!counted.has(cur)) { counted.add(cur); store.recordNote(key, true, null); firstRight++; }
      fx[i] = { state: 'hit', timing: 'perfect', delta: 0, at: now, name: store.showNameAfterHit(key) || !firstTry };
      firstTry = true; wrongAt = 0; helpAt = 0;
      $('hint').textContent = 'Play the note at the blue line. Rests are skipped. Esc = stop';
      cur++;
      if (cur >= notes.length) pending = setTimeout(() => finish(false), 700);
    } else {
      if (!counted.has(cur)) { counted.add(cur); store.recordNote(key, false, null, noteName(e.midi), noteName(n.midi)); }
      firstTry = false; wrongAt = now; helpAt = 0;
      fx[i] = { state: 'wrong', played: e.midi, at: now };
      $('hint').textContent = `You played ${noteName(e.midi)} (the blue note). The written note is ${e.midi < n.midi ? 'higher: further right' : 'lower: further left'}.`;
    }
  });
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(true); } };
  window.addEventListener('keydown', onKey);
  raf = requestAnimationFrame(loop);

  function finish(aborted) {
    if (ended) return;
    ended = true; cancelAnimationFrame(raf); clearTimeout(pending); off(); unfollow(); ghosts.dispose();
    window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    if (aborted) { store.save(); return onEnd({ aborted: true }); }
    const passed = store.applyPractice(ch.id, firstRight, notes.length);
    onEnd({ practice: true, firstRight, total: notes.length, passed, need: Math.ceil(notes.length * PRACTICE_PASS) });
  }
}

