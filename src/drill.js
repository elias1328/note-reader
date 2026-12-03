// Note Drill (wait mode): one note at a time, untimed. For learning where notes are (GAME_PLAN.md 4.6).
// Measures response time per note; a wrong key counts as an error, then the answer is shown after 2 s.
import { StaffView, COLORS } from './render.js';
import { itemKey, noteName, staffPos } from './music.js';
import { KeyboardView } from './keyboard.js';
import { ghostTracker, isNewNote, hintUpdater } from './assist.js';

export function startDrill({ root, ch, items, count = 20, title, app, onEnd }) {
  const { store, audio, input } = app;
  root.innerHTML = `
    <div class="game drill">
      <div class="hud"><span>${title}</span><span id="pos"></span><span class="acc" id="acc"></span></div>
      <div class="stage"><canvas id="cv"></canvas></div>
      <div class="hint" id="hint">Play the note you see. Take your time, but don't guess: each wrong key is counted. Esc = stop</div>
      <div id="kb"></div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = new StaffView($('cv'), ch.staff);
  const onResize = () => view.resize();
  window.addEventListener('resize', onResize);
  audio.ensure();
  const kb = new KeyboardView($('kb'));
  const unfollow = kb.follow(input), ghosts = ghostTracker(input), setHints = hintUpdater(kb);

  const results = [];  // {key, ok, rt}
  let k = 0, cur = null, prev = -1, shownAt = 0, f = null, firstTry = true, help = null, busy = false, ended = false, raf = 0;

  function pick() {
    const w = items.map((it, i) => (i === prev && items.length > 1 ? 0 : 1 + store.weakness(itemKey(it.midi, it.clef))));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
    return w.length - 1;
  }
  function next() {
    if (k >= count) return finish();
    prev = pick(); cur = items[prev]; k++;
    f = null; firstTry = true; busy = false; shownAt = performance.now();
    clearTimeout(help);
    $('pos').textContent = `${k} / ${count}`;
    $('hint').textContent = isNewNote(store, cur.midi, cur.clef) && store.state.settings.keyHints
      ? 'New note: its key is marked in gold on the keyboard below. Read it on the staff, then play it.'
      : 'Play the note you see. Take your time, but don\'t guess: each wrong key is counted. Esc = stop';
  }
  function loop() {
    if (ended) return;
    const now = performance.now();
    if (cur) {
      view.still([{ midi: cur.midi, clef: cur.clef, f, ring: f?.state === 'wrong' && f.helped ? COLORS.correct : null }], now, ghosts.list(now));
      const h = {};
      if (f?.state === 'wrong' && f.helped) h[cur.midi] = 'start';
      else if (store.state.settings.keyHints && isNewNote(store, cur.midi, cur.clef)) h[cur.midi] = 'new';
      setHints(h);
    }
    raf = requestAnimationFrame(loop);
  }

  const off = input.on(e => {
    if (ended || !cur || e.type !== 'on' || busy) return;
    const key = itemKey(cur.midi, cur.clef), now = performance.now();
    if (e.midi === cur.midi) {
      const rt = now - shownAt;
      if (firstTry) { store.recordNote(key, true, rt); results.push({ key, ok: true, rt }); }
      f = { state: 'hit', timing: 'perfect', delta: 0, at: now, name: store.showNameAfterHit(key) || !firstTry };
      busy = true;
      setTimeout(next, firstTry ? 600 : 900);
    } else {
      if (firstTry) { store.recordNote(key, false, null, noteName(e.midi), noteName(cur.midi)); results.push({ key, ok: false, rt: null }); }
      firstTry = false;
      const dir = e.midi < cur.midi ? 'higher (further right)' : 'lower (further left)';
      $('hint').textContent = `You played ${noteName(e.midi)} (the blue note). The written note is ${dir}.`;
      f = { state: 'wrong', played: e.midi, at: now, helped: f?.helped };
      clearTimeout(help);
      help = setTimeout(() => { if (f?.state === 'wrong') { f.helped = true; $('hint').textContent = `This is ${noteName(cur.midi)}: the circled note, gold on the keyboard. Play it to continue.`; } }, 2000);
    }
  });
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(true); } };
  window.addEventListener('keydown', onKey);
  next();
  raf = requestAnimationFrame(loop);

  function finish(aborted = false) {
    if (ended) return;
    ended = true; cancelAnimationFrame(raf); clearTimeout(help); off(); unfollow(); ghosts.dispose();
    window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    store.save();
    const ok = results.filter(r => r.ok), rts = ok.map(r => r.rt).sort((a, b) => a - b);
    const per = {};
    results.forEach(r => { (per[r.key] ??= { ok: 0, n: 0, rts: [] }); per[r.key].n++; if (r.ok) { per[r.key].ok++; per[r.key].rts.push(r.rt); } });
    const slow = Object.entries(per).map(([key, v]) => ({ key, med: v.rts.length ? v.rts.sort((a, b) => a - b)[v.rts.length >> 1] : 9999, acc: v.ok / v.n }))
      .sort((a, b) => (a.acc - b.acc) || (b.med - a.med)).slice(0, 3);
    onEnd({ aborted, drill: true, total: results.length, correct: ok.length, medianRt: rts.length ? rts[rts.length >> 1] : null, slow });
  }
}

