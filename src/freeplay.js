// Free play: no task, no score. Everything you play appears on the grand staff with its name.
import { StaffView } from './render.js';
import { KeyboardView } from './keyboard.js';
import { noteName, defaultClef } from './music.js';

export function startFreePlay({ root, app, onEnd }) {
  const { input } = app;
  root.innerHTML = `
    <div class="lesson">
      <div class="lhead"><span>Free play</span><span>play anything, as long as you like</span><button class="link" id="quit">Close (Esc)</button></div>
      <div class="card"><p>Every key you play is written on the staff with its name, so you can explore where notes live. Nothing is scored.</p></div>
      <div class="stage lessonstage tall"><canvas id="cv"></canvas></div>
      <div class="row nav"><button class="secondary" id="clear">Clear</button></div>
      <div id="kb"></div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const view = new StaffView($('cv'), 'grand');
  const kb = new KeyboardView($('kb'));
  const unfollow = kb.follow(input);
  let played = [], raf = 0;
  const MAX = 10;
  const off = input.on(e => {
    if (e.type !== 'on') return;
    played.push({ midi: e.midi, clef: defaultClef(e.midi), label: noteName(e.midi) });
    if (played.length > MAX) played = played.slice(-MAX);
  });
  const loop = () => { view.still(played.length ? played : []); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  const end = () => { cancelAnimationFrame(raf); off(); unfollow(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); onEnd(); };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); end(); } };
  const onResize = () => view.resize();
  window.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
  $('quit').onclick = end;
  $('clear').onclick = () => (played = []);
}
