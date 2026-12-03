// Note Drill (wait mode): one note at a time, untimed. Used ONLY to learn new notes (GAME_PLAN.md 4.6).
// Measures response time per note; a wrong key counts as an error, then the answer is ringed after 2 s.
import { StaffView, COLORS } from './render.js';
import { itemKey, noteName, staffPos } from './music.js';

export function startDrill({ root, ch, items, count = 20, title, app, onEnd }) {
  const { store, audio, input } = app;
  const settings = store.state.settings;
  root.innerHTML = `
    <div class="game drill">
      <div class="hud"><span>${title}</span><span id="pos"></span><span class="acc" id="acc"></span></div>
      <div class="stage"><canvas id="cv"></canvas></div>
      <div class="hint" id="hint">Play the note you see. Take your time, but don't guess: each wrong key is counted. Esc = stop</div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = new StaffView($('cv'), ch.staff);
  const onResize = () => { view.resize(); draw(); };
  window.addEventListener('resize', onResize);
  audio.ensure();

  const results = [];  // {key, ok, rt}
  let k = 0, cur = null, prev = -1, shownAt = 0, f = null, firstTry = true, help = null, busy = false, ended = false;
  const sounding = new Map();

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
    draw();
  }
  function draw() {
    if (!cur) return;
    const notes = [{ midi: cur.midi, clef: cur.clef, f }];
    view.still(notes);
    if (f?.state === 'wrong' && f.helped) {   // after 2 s: show the answer clearly, play it to go on
      const x = view.panel + view.SP * 3 + (view.W - view.panel - view.SP * 6) / 2;
      const y = view.y(staffPosOf(cur), cur.clef);
      const g = view.g; g.strokeStyle = COLORS.correct; g.lineWidth = 3; g.beginPath(); g.arc(x, y, view.SP * 1.5, 0, Math.PI * 2); g.stroke();
    }
  }
  const staffPosOf = it => staffPos(it.midi, it.clef);

  let animating = false;
  function animate() { if (animating || ended) return; animating = true; const t0 = performance.now(); const step = () => { draw(); if (performance.now() - t0 < 700 && !ended) requestAnimationFrame(step); else animating = false; }; requestAnimationFrame(step); }

  const off = input.on(e => {
    if (ended || !cur) return;
    if (e.type === 'off') { sounding.get(e.midi)?.(); sounding.delete(e.midi); return; }
    if (e.type !== 'on') return;
    if (e.source === 'computer' || settings.synthForMidi) sounding.set(e.midi, audio.note(e.midi, { velocity: e.velocity }));
    if (busy) return;
    const key = itemKey(cur.midi, cur.clef), now = performance.now();
    if (e.midi === cur.midi) {
      const rt = now - shownAt;
      if (firstTry) { store.recordNote(key, true, rt); results.push({ key, ok: true, rt }); }
      f = { state: 'hit', timing: 'perfect', delta: 0, at: now, name: store.showNameAfterHit(key) || !firstTry };
      busy = true; animate();
      setTimeout(next, firstTry ? 550 : 900);
    } else {
      if (firstTry) { store.recordNote(key, false, null, noteName(e.midi), noteName(cur.midi)); results.push({ key, ok: false, rt: null }); }
      firstTry = false;
      f = { state: 'wrong', played: e.midi, at: now, helped: f?.helped };
      draw();
      clearTimeout(help);
      help = setTimeout(() => { if (f?.state === 'wrong') { f.helped = true; $('hint').textContent = 'The circled note is the one written. Play it to continue.'; draw(); } }, 2000);
    }
  });
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(true); } };
  window.addEventListener('keydown', onKey);
  next();

  function finish(aborted = false) {
    if (ended) return;
    ended = true; clearTimeout(help); off(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    sounding.forEach(s => s());
    store.save();
    const ok = results.filter(r => r.ok), rts = ok.map(r => r.rt).sort((a, b) => a - b);
    const per = {};
    results.forEach(r => { (per[r.key] ??= { ok: 0, n: 0, rts: [] }); per[r.key].n++; if (r.ok) { per[r.key].ok++; per[r.key].rts.push(r.rt); } });
    const slow = Object.entries(per).map(([key, v]) => ({ key, med: v.rts.length ? v.rts.sort((a, b) => a - b)[v.rts.length >> 1] : 9999, acc: v.ok / v.n }))
      .sort((a, b) => (a.acc - b.acc) || (b.med - a.med)).slice(0, 3);
    onEnd({ aborted, drill: true, total: results.length, correct: ok.length, medianRt: rts.length ? rts[rts.length >> 1] : null, slow });
  }
}
