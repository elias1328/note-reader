// App shell: screens, navigation and keyboard/MIDI menu control.
import { CHAPTERS, tempoFor, PRACTICE_PASS, STEP_UP, GATE_PASSES, PLANNED, PARTS, PART_ABOUT, partOf, chapterName } from './chapters.js';
import { SONGS, parseSong, songChapter, difficulty, LEVELS } from './songs.js';
import { Store } from './stats.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { StaffView, COLORS } from './render.js';
import { itemKey, fromName, noteName as noteLabel } from './music.js';
import { startRun } from './run.js';
import { startDrill } from './drill.js';
import { startOnboarding, startTutorial } from './onboard.js';
import { runLesson, LESSONS } from './lessons.js';
import { unroll } from './notation.js';
import { startPractice } from './practice.js';
import { startFreePlay } from './freeplay.js';
import { notePool, staffFor } from './notepool.js';
import { INSTRUMENTS } from './instruments.js';
import { progress } from './progress.js';
import { statsHTML, wireTips } from './statsview.js';
import { listSets, importSamples, loadSet, deleteSet, listMidi, saveMidi, deleteMidi } from './samples.js';
import { parseMidi, midiToSong, defaultOptions, noteTracks } from './midi.js';

const root = document.getElementById('app');
const app = { store: new Store(), input: new Input(), audio: new Audio(), menu: false, menuSince: 0 };
const { store, input } = app;
window.__noteReaderInput = input;   // automated play-tests only (to play chords in both hands)
const S = store.state.settings;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let screenKeys = null;   // per-screen keyboard shortcuts
let unTips = () => {};   // removes the stats tooltip when leaving that screen

// ---------- live sound for every key you play (all screens), with sustain pedal ----------
const soundOn = e => e.source === 'computer' || S.synthForMidi;
input.on(e => {
  if (e.type === 'on') store.recordKey(e.midi);   // keys played and practice time, on every screen
  if (!soundOn(e)) return;
  if (e.type === 'on') app.audio.keyDown(e.midi, e.velocity);
  else if (e.type === 'off') app.audio.keyUp(e.midi);
  else if (e.type === 'pedal') app.audio.setPedal(e.down);
});

// ---------- menu control from the MIDI keyboard: C4 = OK, D4 = next, B3 = previous ----------
input.on(e => {
  if (!app.menu || e.type !== 'on' || e.source !== 'midi') return;
  if (performance.now() - app.menuSince < 1500) return;   // ignore notes still being played when a screen appears
  const btns = [...root.querySelectorAll('button:not([disabled])')];
  if (!btns.length) return;
  let i = btns.indexOf(document.activeElement);
  if (e.midi === 60) (btns[i] ?? btns[0]).click();
  else if (e.midi === 62) btns[(i + 1) % btns.length].focus();
  else if (e.midi === 59) btns[(i - 1 + btns.length) % btns.length].focus();
});
window.addEventListener('keydown', e => { if (app.menu && screenKeys && !e.ctrlKey && !e.metaKey && screenKeys[e.key]) { e.preventDefault(); screenKeys[e.key](); } });

function show(html, { menu = true, keys = null } = {}) {
  app.menu = menu; screenKeys = keys; app.menuSince = performance.now();
  unTips(); unTips = () => {};
  root.innerHTML = html;
  const first = root.querySelector('[data-focus]') || root.querySelector('button:not([disabled])');
  first?.focus({ preventScroll: true });
}
const footer = () => `<footer>Keyboard control in menus: <b>C</b> (middle C) = OK · <b>D</b> = next · <b>B</b> = previous · or Tab / Enter</footer>`;

function inputChip() {
  if (S.input === 'computer') return '<span class="chip">Computer keys (Z/X = octave)</span>';
  const d = input.devices.map(x => x.name);
  return d.length ? `<span class="chip ok">${esc(d.join(', '))} connected</span>` : `<span class="chip warn">No MIDI keyboard found</span>`;
}

// ---------- map ----------
function map() {
  const card = ch => {
    const st = store.chapter(ch.id), open = store.unlocked(ch.id);
    const steps = ch.tempos.map((t, i) => `<span class="${st.done || i < st.step ? 'passed' : i === st.step ? 'current' : ''}">${t}</span>`).join('<i>→</i>');
    const status = st.done ? '<span class="badge done">Complete</span>' : open && !st.lessonDone ? '<span class="badge">Start with the lesson</span>' : open && !store.canPlay(ch.id) ? '<span class="badge">Next: practice</span>' : open ? `<span class="badge">Tempo ${steps}${st.step === ch.tempos.length - 1 ? ` · gate ${st.topPasses}/${GATE_PASSES}` : ''}</span>` : '<span class="badge locked">Locked: finish the chapter before, or test out</span>';
    const focus = open && !st.done && !CHAPTERS.slice(0, ch.id).some(c => store.unlocked(c.id) && !store.chapter(c.id).done) ? ' data-focus' : '';
    const sg = songsFor(ch.id), song = sg.length ? ` <span class="badge songb">♪ ${st.done ? '' : 'then '}${esc(sg.map(x => x.title).join(', '))}</span>` : '';
    return `<button class="chapter ${open ? '' : 'locked'}" data-ch="${ch.id}"${focus}><div class="num">${ch.id}</div><div><h3>${ch.name}</h3><p>${ch.goal}</p>${status}${song}</div></button>`;
  };
  // the chapters in parts: a part you are in (or haven't reached) is open, a finished one folds away
  const cards = PARTS.map((name, i) => {
    const chs = CHAPTERS.filter(ch => partOf(ch.id) === i);
    if (!chs.length) return '';
    const done = chs.filter(ch => store.chapter(ch.id).done).length, open = chs.some(ch => store.unlocked(ch.id));
    const state = done === chs.length ? 'finished' : open ? 'current' : 'ahead';
    const pct = Math.round((100 * done) / chs.length);
    return `<details class="part ${state}" data-part="${i}"${state === 'finished' ? '' : ' open'}><summary>
        <span class="pnum">Part ${i + 1}</span><span class="pname">${esc(name)}</span><span class="prange">Chapters ${chs[0].id}–${chs.at(-1).id}</span>
        <span class="grow"></span><span class="pdone">${state === 'finished' ? '✓ Finished' : `${done} / ${chs.length} done`}</span><span class="pbar"><i style="width:${pct}%"></i></span>
      </summary><p class="pabout">${esc(PART_ABOUT[i] ?? '')}</p>${chs.map(card).join('')}</details>`;
  }).join('');
  show(`<header><h1>Note Reader</h1>${inputChip()}<span class="grow"></span>${levelChip()}<button class="secondary" id="tut">Tutorial</button><button class="secondary" id="free">Free play</button><button class="secondary" id="songs">Songs</button><button class="secondary" id="nd">Note drill</button><button class="secondary" id="stats">Stats</button><button class="secondary" id="settings">Settings</button></header>
    <main class="map"><p class="intro">Each chapter has three steps: <b>1. Lesson</b> (what is new), <b>2. Practice</b> (the music waits for you) and <b>3. Play</b> (with the beat). The tutorial and free play are always here: use them as often as you like. Real music is under <b>Songs</b>. The chapters come in six parts; a finished part folds away (click it to open it again).</p>${cards}${comingNext()}</main>${footer()}`);
  root.querySelectorAll('.chapter').forEach(b => (b.onclick = () => chapter(CHAPTERS[+b.dataset.ch])));
  root.querySelector('#tut').onclick = () => tutorial();
  root.querySelector('#free').onclick = () => freePlay();
  root.querySelector('#nd').onclick = () => drillSetup();
  root.querySelector('#songs').onclick = () => songs();
  root.querySelector('#stats').onclick = stats;
  root.querySelector('#lvl').onclick = stats;
  root.querySelector('#settings').onclick = settings;
}
/** The chapters still to come, by part: the whole road from here to reading a real page. */
function comingNext() {
  const parts = PARTS.map((name, i) => ({ name, chs: PLANNED.filter(p => p.part === i) })).filter(p => p.chs.length);
  if (!parts.length) return '';
  return `<section class="coming"><h2>Coming next <small>being built: the road from here to reading a real page with both hands</small></h2>
    ${parts.map(p => `<h3>${esc(p.name)}</h3><ol start="${p.chs[0].id}">${p.chs.map(c => `<li value="${c.id}"><b>${esc(c.name)}</b> <span>${esc(c.goal)}</span></li>`).join('')}</ol>`).join('')}
    <p class="small">Each new chapter gets a lesson, practice and play like the ones above. Songs that need them can already be tried under <b>Songs</b>.</p></section>`;
}

// ---------- songs ----------
/** The songs a chapter earns: real pieces that use what it teaches (the reward for finishing it). */
const songsFor = id => SONGS.filter(sg => sg.chapter === id);
/** Difficulty as dots and a word: ●●●○○ Medium. */
const levelBadge = d => `<span class="lvl l${d.level}" title="Difficulty: ${d.label} (from speed, both hands, chords, leaps and accidentals)">${'●'.repeat(d.level)}${'○'.repeat(5 - d.level)} ${d.label}</span>`;
/** A song as played: with repeat signs or D.C., the bars in play order, on a page. */
const playedSong = (sg, o) => { const ex = parseSong(sg, o); return ex.barMarks?.some(m => m && (m.repEnd || m.dc)) ? unroll(ex) : ex; };
const songReady = sg => sg.chapter == null ? true : CHAPTERS[sg.chapter] ? store.unlocked(sg.chapter) : CHAPTERS.every(c => store.chapter(c.id).done);
function songs() {
  const byLevel = S.songSort === 'level';
  const list = SONGS.map(sg => { const ex = parseSong(sg); return { sg, ex, d: difficulty(ex) }; })
    .sort((a, b) => (byLevel ? a.d.score - b.d.score : a.sg.chapter - b.sg.chapter || a.d.score - b.d.score));
  let lastLevel = 0;
  const cards = list.map(({ sg, ex, d }) => {
    const r = store.songStats(sg.id);
    const head = byLevel && d.level !== lastLevel ? `<h2 class="lvlhead">${levelBadge(d)} ${list.filter(x => x.d.level === d.level).length} songs</h2>` : '';
    lastLevel = d.level;
    const ready = songReady(sg), built = !!CHAPTERS[sg.chapter];
    const need = `${ready ? '✓' : 'Needs'} chapter ${sg.chapter}: ${esc(chapterName(sg.chapter))}${built ? '' : ' (coming)'}`;
    const meta = `${ex.time.join('/')} · ${ex.key ? keyName(sg.key) : sg.key === 'Am' ? 'A minor' : 'C major'} · ${ex.bars} bars · ${sg.bpm} BPM${sg.lh ? ' · both hands' : ''}`;
    return `${head}<button class="chapter song ${ready ? '' : 'later'}" data-song="${sg.id}"><div class="num">♪</div><div><h3>${esc(sg.title)} ${levelBadge(d)}</h3><p>${esc(sg.composer)} · ${meta}</p>
      <span class="badge ${ready ? 'done' : 'locked'}">${need}</span>${r.plays ? ` <span class="badge">best ${Math.round(r.best ?? 0)}%${r.bestBpm ? ` · passed at ${r.bestBpm} BPM` : ''} · ${r.plays} play${r.plays > 1 ? 's' : ''}</span>` : r.practiced ? ' <span class="badge">practised</span>' : ''}</div></button>`;
  }).join('');
  show(`<header><button class="secondary" id="back">← Chapters</button><h1>Songs</h1><span class="grow"></span>${inputChip()}</header>
    <main class="map"><p class="intro">Real music, all of it public domain. Each song says which chapter teaches what it needs; you can try any of them, but the ones marked ✓ will feel right. <b>Practice</b> waits for every note; <b>Play</b> goes with the beat, slow, medium or full tempo. Songs never move your chapters on: they are for using what you learned.</p>
    <div class="row sortrow"><span class="small">Sort:</span><button id="sort-ch" class="${byLevel ? 'secondary' : ''}">By chapter</button><button id="sort-lv" class="${byLevel ? '' : 'secondary'}">By difficulty</button></div>
    ${cards}
    <h2 class="mine">Your MIDI files <small>kept in this browser only, never uploaded</small></h2>
    <div id="midilist"><p class="small">Loading…</p></div>
    <div class="row"><button id="import" class="secondary">Import a MIDI file (.mid)</button><input type="file" id="midifile" accept=".mid,.midi,audio/midi,audio/x-midi" hidden></div>
    <details class="guide"><summary>How to read what songs use</summary>${NOTATION_GUIDE}</details></main>${footer()}`, { keys: { Escape: map } });
  root.querySelector('#back').onclick = map;
  root.querySelector('#sort-ch').onclick = () => { S.songSort = 'chapter'; store.save(); songs(); };
  root.querySelector('#sort-lv').onclick = () => { S.songSort = 'level'; store.save(); songs(); };
  root.querySelectorAll('[data-song]').forEach(b => (b.onclick = () => songPage(SONGS.find(x => x.id === b.dataset.song))));
  const file = root.querySelector('#midifile');
  root.querySelector('#import').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    const bytes = await f.arrayBuffer();
    try {
      const m = parseMidi(bytes);
      if (!noteTracks(m).length) throw new Error('This MIDI file has no notes (drums are left out).');
      const rec = { id: `${Date.now().toString(36)}`, name: f.name.replace(/\.midi?$/i, ''), bytes, opts: defaultOptions(m), added: new Date().toISOString() };
      midiSetup(rec, true);
    } catch (e) { alert(`Could not read ${f.name}: ${e.message}`); }
  };
  listMidi().then(recs => {
    const box = root.querySelector('#midilist');
    if (!box) return;
    recs.sort((a, b) => (a.added < b.added ? 1 : -1));
    box.innerHTML = recs.length ? recs.map(r => {
      const st = store.songStats('midi:' + r.id);
      let lv = ''; try { lv = levelBadge(difficulty(parseSong(midiToSong(parseMidi(r.bytes), r.opts, { id: 'midi:' + r.id, title: r.name })))); } catch {}
      return `<button class="chapter song" data-midi="${esc(r.id)}"><div class="num">♫</div><div><h3>${esc(r.name)} ${lv}</h3><p>bars ${r.opts.from + 1}–${r.opts.from + r.opts.bars} · ${r.opts.bpm} BPM</p>${st.plays ? `<span class="badge">best ${Math.round(st.best ?? 0)}% · ${st.plays} play${st.plays > 1 ? 's' : ''}</span>` : ''}</div></button>`;
    }).join('') : '<p class="small">None yet. Import a .mid file to practise and play any music you have as MIDI: it is turned into sheet music you read, like the songs above.</p>';
    box.querySelectorAll('[data-midi]').forEach(b => (b.onclick = () => { const r = recs.find(x => x.id === b.dataset.midi); const sg = midiSong(r); if (sg) songPage(sg); }));
  }).catch(() => { const box = root.querySelector('#midilist'); if (box) box.innerHTML = '<p class="small">This browser does not allow saving files here (private mode?).</p>'; });
}

// ---------- your MIDI files ----------
function midiSong(rec) {
  try { return { ...midiToSong(parseMidi(rec.bytes), rec.opts, { id: 'midi:' + rec.id, title: rec.name }), rec }; }
  catch (e) { alert(e.message); return null; }
}
/** Choose which tracks are which hand, and which bars: the sheet music updates as you go. */
function midiSetup(rec, isNew = false) {
  const m = parseMidi(rec.bytes), tracks = noteTracks(m), o = rec.opts;
  const total = defaultOptions(m).bars;
  const sel = t => `<select data-track="${t.i}">${[['rh', 'Right hand'], ['lh', 'Left hand'], ['split', 'Both hands (split at middle C)'], ['off', 'Off']].map(([v, l]) => `<option value="${v}"${(o.hands[t.i] ?? 'off') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  show(`<header><button class="secondary" id="back">← Songs</button><h1>${isNew ? 'Import' : 'Import settings'}: ${esc(rec.name)}</h1><span class="grow"></span></header>
    <main class="chapterpage midisetup">
      <p class="small">The file stays in this browser. Choose what to read: real MIDI files often have many tracks and fast notes, so start with a few bars and one hand.</p>
      <h2>Tracks</h2>
      <table class="tracks">${tracks.map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${t.count} notes</td><td>${noteLabel(t.lo)}–${noteLabel(t.hi)}</td><td>${sel(t)}</td></tr>`).join('')}</table>
      <h2>Bars and tempo</h2>
      <div class="row form">
        <label>From bar <input type="number" id="from" min="1" max="${total}" value="${o.from + 1}"></label>
        <label>Bars <input type="number" id="bars" min="1" max="${total}" value="${o.bars}"></label>
        <label>Tempo <input type="number" id="bpm" min="20" max="240" value="${o.bpm}"> BPM</label>
        <label>Shortest note <select id="grid"><option value="0.25"${o.grid === 0.25 ? ' selected' : ''}>sixteenth</option><option value="0.5"${o.grid === 0.5 ? ' selected' : ''}>eighth (simpler)</option></select></label>
      </div>
      <p class="small">The file has ${total} bars. Notes are lined up to the nearest ${o.grid === 0.5 ? 'eighth' : 'sixteenth'}; notes that overlap in one hand become chords.</p>
      <div class="stage preview"><canvas id="cv"></canvas></div>
      <p class="small" id="msg"></p>
      <div class="row"><button id="save" data-focus>${isNew ? 'Save and open' : 'Save'}</button>${isNew ? '' : '<button id="del" class="secondary">Delete this file</button>'}</div>
    </main>${footer()}`, { keys: { Escape: songs } });
  const $ = id => root.querySelector('#' + id);
  const read = () => {
    const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || a));
    o.from = clamp($('from').value, 1, total) - 1;
    o.bars = clamp($('bars').value, 1, total - o.from);
    o.bpm = clamp($('bpm').value, 20, 240);
    o.grid = +$('grid').value;
    root.querySelectorAll('[data-track]').forEach(s => (o.hands[s.dataset.track] = s.value));
  };
  const preview = () => {
    read();
    try {
      const sg = midiToSong(m, o, { id: 'preview', title: rec.name }), ex = parseSong(sg);
      const v = new StaffView($('cv'), ex.staff);
      v.layout(ex); v.playX = v.panel + v.SP * 4.4; v.frame(0, [], new Set(), performance.now(), []);
      $('msg').textContent = `${ex.events.filter(e => !e.rest).length} notes in ${ex.bars} bars${ex.staff === 'grand' ? ', both hands' : ex.staff === 'treble' ? ', right hand' : ', left hand'}.`;
      $('save').disabled = false;
    } catch (e) { $('msg').textContent = e.message; $('save').disabled = true; }
  };
  root.querySelectorAll('input, select').forEach(el => (el.onchange = preview));
  preview();
  $('back').onclick = songs;
  $('save').onclick = async () => {
    read();
    try { await saveMidi(rec); } catch { alert('This browser would not save the file (private mode?). You can still play it now.'); }
    const sg = midiSong(rec); if (sg) songPage(sg);
  };
  $('del')?.addEventListener('click', async () => { if (confirm(`Delete ${rec.name} from this browser?`)) { await deleteMidi(rec.id); songs(); } });
}
const keyName = k => (k.endsWith('m') ? `${k.slice(0, -1).replace('b', '♭')} minor` : `${k.replace('b', '♭')} major`);
const NOTATION_GUIDE = `<ul>
  <li><b>Eighth notes</b> (♪) last half a beat. Two or four of them are joined by a beam. Count "1 and 2 and".</li>
  <li><b>Sixteenths</b> have two beams: four in one beat.</li>
  <li><b>A dot</b> adds half the note again: a dotted half lasts 3 beats, a dotted quarter 1½ (it is usually followed by an eighth).</li>
  <li><b>A tie</b> (a curve joining two notes of the same pitch) makes one long note: play it once and hold it.</li>
  <li><b>♯ ♭ ♮</b>: sharp (the black key to the right), flat (to the left), natural (back to the white key). They last until the bar line.</li>
  <li><b>The key signature</b> (sharps or flats next to the clef) applies to every bar: in G major every F is F♯.</li>
  <li><b>The time signature</b>: the top number is beats in a bar, the bottom one the note that gets the beat (4 = quarter, 8 = eighth).</li>
  <li><b>A pickup</b> is a short first bar: the tune starts before beat 1.</li>
  <li><b>Chords</b>: notes stacked on one stem are played together.</li></ul>`;

function songPage(sg, hands = null, note = '') {
  const r = store.songStats(sg.id);
  hands ??= sg.rh ? 'both' : 'lh';
  const ex = parseSong(sg, { hands });
  const tempos = [['slow', Math.round(sg.bpm * 0.6)], ['medium', Math.round(sg.bpm * 0.8)], ['full', sg.bpm]];
  const handBtn = (h, label) => `<button class="${hands === h ? '' : 'secondary'}" data-hands="${h}">${label}</button>`;
  show(`<header><button class="secondary" id="back">← Songs</button><h1>${esc(sg.title)}</h1><span class="grow"></span>${inputChip()}</header>
    <main class="chapterpage">
      ${note ? `<div class="note">${note}</div>` : ''}
      <p class="goal">${levelBadge(difficulty(parseSong(sg)))} ${esc(sg.composer)} · ${ex.time.join('/')} · ${sg.key === 'C' ? 'C major' : keyName(sg.key)} · ${ex.bars} bars${songReady(sg) ? '' : ` · <b>uses chapter ${sg.chapter}: ${esc(chapterName(sg.chapter))}</b>`}</p>
      ${sg.note ? `<p class="small">${esc(sg.note)}</p>` : ''}
      ${sg.rec ? '<div class="row"><button id="msetup" class="secondary">Tracks, bars and tempo</button></div>' : ''}
      <div class="stage preview"><canvas id="cv"></canvas></div>
      ${sg.lh && sg.rh ? `<h2>Hands</h2><div class="row">${handBtn('both', 'Both hands')}${handBtn('rh', 'Right hand')}${handBtn('lh', 'Left hand')}</div>` : ''}
      <div class="step"><h2><span class="n">1</span> Practice <small>the music waits for every note</small></h2>
        <div class="row"><button id="practice" data-focus>Practice</button></div></div>
      <div class="step"><h2><span class="n">2</span> Play <small>with the beat</small></h2>
        <div class="row">${tempos.map(([k, b], i) => `<button id="t-${k}" class="${i === 1 ? '' : 'secondary'}">${k[0].toUpperCase() + k.slice(1)} · ${b} BPM</button>`).join('')}</div>
        <div class="row form"><label>Your tempo <input type="number" id="sbpm" min="20" max="240" value="${S.songBpm?.[sg.id] ?? sg.bpm}"> BPM</label><button id="t-custom" class="secondary">Play at your tempo</button></div>
        <p class="small">${r.plays ? `Best ${Math.round(r.best ?? 0)}%${r.bestBpm ? `, passed (92%+) at ${r.bestBpm} BPM` : ''}. ` : ''}Pass at full tempo with both hands: that is reading it for real.</p></div>
    </main>${footer()}`, { keys: { Escape: songs } });
  root.querySelector('#back').onclick = songs;
  root.querySelectorAll('[data-hands]').forEach(b => (b.onclick = () => songPage(sg, b.dataset.hands)));
  root.querySelector('#practice').onclick = () => songPractice(sg, hands);
  root.querySelector('#msetup')?.addEventListener('click', () => midiSetup(sg.rec));
  tempos.forEach(([k, b]) => (root.querySelector('#t-' + k).onclick = () => songPlay(sg, hands, b)));
  root.querySelector('#t-custom').onclick = () => {
    const bpm = Math.max(20, Math.min(240, Math.round(+root.querySelector('#sbpm').value) || sg.bpm));
    (S.songBpm ??= {})[sg.id] = bpm; store.save();
    songPlay(sg, hands, bpm);
  };
  const v = new StaffView(root.querySelector('#cv'), ex.staff);
  v.layout(ex); v.playX = v.panel + v.SP * 4.4;   // the time signature just clear of the clefs
  v.frame(0, [], new Set(), performance.now(), []);
}
function songPractice(sg, hands) {
  if (!ready()) return;
  const ex = playedSong(sg, { hands, bpm: 60 }), ch = songChapter(sg, ex);
  show('', { menu: false });
  startPractice({ root, ch, app, ex, title: `${sg.title} · Practice`, onEnd: res => {
    if (res.aborted) return songPage(sg, hands);
    songPage(sg, hands, `Practice done: ${res.firstRight}/${res.total} right on the first try.${res.firstRight / res.total >= 0.9 ? ' Ready to play it with the beat.' : ''}`);
  } });
}
function songPlay(sg, hands, bpm) {
  if (!ready()) return;
  const ex = playedSong(sg, { hands, bpm }), ch = songChapter(sg, ex);
  show('', { menu: false });
  startRun({ root, ch, mode: 'song', ex, app, onEnd: res => (res.aborted ? songPage(sg, hands) : songResults(sg, hands, res)) });
}
function songResults(sg, hands, r) {
  const s = r.summary, acc = Math.round(s.accuracy);
  show(`<main class="results ${r.failed ? 'failed' : ''}">
      <div class="grade g${s.grade}">${s.grade}</div>
      <p class="big">${esc(sg.title)} at ${r.bpm} BPM: ${acc}% · ${Math.round(s.pitchPct)}% correct notes, ${Math.round(s.onTimePct)}% on time.</p>
      ${r.isBest ? '<div class="note">New best for this song!</div>' : ''}
      ${r.passed && r.bpm >= sg.bpm && hands === 'both' ? '<div class="note">Full tempo, passed: you can read this song.</div>' : ''}
      ${celebrate()}
      <div class="row">
        <button id="retry" data-focus>Again <small>R</small></button>
        <button id="back" class="secondary">Song <small>Esc</small></button>
      </div>
    </main>${footer()}`, { keys: { r: () => songPlay(sg, hands, r.bpm), R: () => songPlay(sg, hands, r.bpm), Escape: () => songPage(sg, hands) } });
  root.querySelector('#retry').onclick = () => songPlay(sg, hands, r.bpm);
  root.querySelector('#back').onclick = () => songPage(sg, hands);
}
function levelChip() {
  const { lvl } = progress(store, { commit: false });
  return `<button class="lvlchip" id="lvl" title="Your level: open Stats"><b>${lvl.level}</b><span>${lvl.title}<i><em style="width:${(100 * lvl.into) / lvl.need}%"></em></i></span></button>`;
}
/** After a run, practice or drill: a banner for a level-up or new achievements. */
function celebrate() {
  const p = progress(store);
  if (!p.levelUp && !p.fresh.length) return '';
  return `<div class="celebrate">${p.levelUp ? `<div class="lvup">Level up! <b>Level ${p.levelUp}</b> · ${p.lvl.title}</div>` : ''}
    ${p.fresh.slice(0, 3).map(a => `<div class="newach"><span class="medal">${a.icon}</span> <b>${a.name}</b> ${a.desc} <small>+${a.xp} XP</small></div>`).join('')}
    ${p.fresh.length > 3 ? `<div class="small">and ${p.fresh.length - 3} more: see Stats</div>` : ''}</div>`;
}

// ---------- tutorial / free play (replayable any time) ----------
function route(choice) { if (choice === 'free') freePlay(); else map(); }
function tutorial() { show('', { menu: false }); startTutorial({ root, app, onDone: route }); }
function freePlay(back = map) { show('', { menu: false }); startFreePlay({ root, app, onEnd: () => back() }); }

// ---------- chapter ----------
function chapter(ch, note = '') {
  const st = store.chapter(ch.id), open = store.unlocked(ch.id);
  const mk = d => tempoFor(ch, st.step, d);
  const hist = store.state.history.filter(h => h.chapter === ch.id).slice(-5).reverse()
    .map(h => `<li>${h.grade} · ${Math.round(h.accuracy)}% · ${h.bpm} BPM · ${h.mode}${h.passed ? ' ✓' : ''}</li>`).join('');
  const hasPractice = ch.practice !== false, canPlay = store.canPlay(ch.id);
  const stepCls = (done, cur) => `step${done ? ' done' : ''}${cur ? ' current' : ''}`;
  const nextStep = !st.lessonDone ? 1 : !canPlay ? 2 : 3;
  show(`<header><button class="secondary" id="back">← Chapters</button><h1>${ch.id}. ${ch.name}</h1><span class="grow"></span>${inputChip()}</header>
    <main class="chapterpage">
      ${note ? `<div class="note">${note}</div>` : ''}
      <p class="goal">${ch.goal}</p>
      ${ch.items ? '<div class="stage preview"><canvas id="cv"></canvas></div><p class="legend">Your notes: <span class="k new">grey = new</span> <span class="k learning">black = learning</span> <span class="k fluent">blue = fluent (fast and accurate)</span></p>' : ''}
      ${open ? `
      <div class="${stepCls(st.lessonDone, nextStep === 1)}"><h2><span class="n">1</span> Lesson <small>what is new, explained, and you try it</small></h2>
        <div class="row"><button id="lesson" class="${nextStep === 1 ? '' : 'secondary'}"${nextStep === 1 ? ' data-focus' : ''}>${st.lessonDone ? 'Lesson again' : 'Start the lesson'}</button></div></div>
      ${hasPractice ? `<div class="${stepCls(st.practiceDone || st.done, nextStep === 2)}"><h2><span class="n">2</span> Practice <small>real music, but it waits for every note · no clock</small></h2>
        <div class="row"><button id="practice" class="${nextStep === 2 ? '' : 'secondary'}"${nextStep === 2 ? ' data-focus' : ''} ${st.lessonDone || st.done ? '' : 'disabled'}>Practice · ${ch.page ? 'a whole piece' : '4 bars'}</button>
        ${ch.page ? '' : `<button id="pendless" class="secondary" ${st.lessonDone || st.done ? '' : 'disabled'}>Practice · endless <small>go faster and faster</small></button>`}
        ${ch.items ? '<button id="drill" class="secondary">Note drill · one note at a time</button>' : ''}</div>
        <p class="small">${st.practiceDone || st.done ? 'Passed. Come back any time.' : `Get ${Math.round(100 * PRACTICE_PASS)}% right on the first try to unlock Play. Repeat it as often as you like.`}</p></div>` : ''}
      <div class="${stepCls(st.done, nextStep === 3)}"><h2><span class="n">${hasPractice ? 3 : 2}</span> Play <small>with the beat · fresh music every time · ${ch.page ? 'a whole piece, on a page' : `${ch.bars} bars`}</small></h2>
        ${canPlay ? `<div class="row">
          <button id="comfortable" class="secondary">Comfortable · ${mk('comfortable')} BPM</button>
          <button id="stretch"${nextStep === 3 ? ' data-focus' : ''}>Stretch · ${mk('stretch')} BPM <small>recommended</small></button>
          <button id="push" class="secondary">Push me · ${mk('push')} BPM <small>can fail</small></button>
        </div>
        <div class="row form"><label>Your tempo <input type="number" id="cbpm" min="30" max="200" value="${S.chapterBpm?.[ch.id] ?? mk('push') + 10}"> BPM</label><button id="custom" class="secondary">Play at your tempo</button></div>
        <p class="small">Your tempo: any speed from 30 to 200. At or above ${mk('stretch')} BPM it counts like Stretch, slower like Comfortable. Stretch or Push at 88% or better raises your tempo step. At the top step, ${GATE_PASSES} gate passes (95% correct notes, 90% on time) complete the chapter; they add up, and a weaker run never takes one away. Comfortable never levels up.</p>`
        : `<p class="small">Unlocks after the ${hasPractice ? 'practice' : 'lesson'}.</p>`}</div>
      ${songsFor(ch.id).length ? `<div class="${stepCls(false, st.done)} songstep"><h2><span class="n">♪</span> Your song <small>a real piece that uses what this chapter teaches</small></h2>
        <div class="row">${songsFor(ch.id).map(sg => `<button class="${st.done ? '' : 'secondary'}" data-song="${sg.id}">${esc(sg.title)} <small>${esc(sg.composer)}</small></button>`).join('')}</div>
        <p class="small">${st.done ? 'You have earned it: practise it, then play it with the beat.' : 'Finish the chapter and it is yours to play (you can try it any time).'}</p></div>` : ''}
      ${st.done ? '' : `<h2>Already know this?</h2><div class="row"><button id="testout" class="secondary">Test out · ${ch.tempos.at(-1)} BPM, can fail</button></div>`}
      ` : `<p class="warn">Locked. Finish chapter ${ch.id - 1} first, or test out:</p><div class="row"><button id="lesson" class="secondary">Read the lesson</button><button id="testout">Test out · ${ch.tempos.at(-1)} BPM</button></div>`}
      ${hist ? `<h2>Recent runs</h2><ul class="hist">${hist}</ul>` : ''}
    </main>${footer()}`, { keys: { Escape: map } });
  root.querySelector('#back').onclick = map;
  for (const m of ['comfortable', 'stretch', 'push', 'testout']) { const b = root.querySelector('#' + m); if (b) b.onclick = () => run(ch, m); }
  root.querySelectorAll('[data-song]').forEach(b => (b.onclick = () => songPage(SONGS.find(x => x.id === b.dataset.song))));
  const cb = root.querySelector('#custom');
  if (cb) cb.onclick = () => {
    const bpm = Math.max(30, Math.min(200, Math.round(+root.querySelector('#cbpm').value) || 60));
    (S.chapterBpm ??= {})[ch.id] = bpm; store.save();
    run(ch, 'custom', bpm);
  };
  const d = root.querySelector('#drill'); if (d) d.onclick = () => drill(ch, ch.items, 20, 'Note drill');
  const l = root.querySelector('#lesson'); if (l) l.onclick = () => lesson(ch);
  const p = root.querySelector('#practice'); if (p) p.onclick = () => practice(ch);
  const pe = root.querySelector('#pendless'); if (pe) pe.onclick = () => endlessPractice(ch);
  if (ch.items) {
    const v = new StaffView(root.querySelector('#cv'), ch.staff);
    v.still(ch.items.map(it => {
      const m = store.mastery(itemKey(it.midi, it.clef));
      return { midi: it.midi, clef: it.clef, color: m === 'fluent' ? COLORS.correct : m === 'learning' ? COLORS.ink : '#B9B5AC' };
    }));
  }
}

// ---------- lesson / practice ----------
function lesson(ch) {
  show('', { menu: false });
  const next = ch.practice === false ? { id: 'play', label: 'Play it with the beat' } : { id: 'practice', label: 'Practice it (no clock)' };
  runLesson({
    root, app, lesson: LESSONS[ch.id],
    finalButtons: [next, { id: 'again', label: 'Lesson again' }, { id: 'chapter', label: 'Chapter' }],
    onDone: choice => {
      if (choice !== 'quit') store.lessonSeen(ch.id);
      if (choice === 'again') lesson(ch);
      else if (choice === 'practice') practice(ch);
      else if (choice === 'play') run(ch, 'stretch');
      else chapter(ch);
    },
  });
}
function practice(ch) {
  if (!ready()) return;
  show('', { menu: false });
  startPractice({ root, ch, app, onEnd: res => (res.aborted ? chapter(ch) : practiceResults(ch, res)) });
}
/** Endless practice: flowing music that never ends. nav = { again, back, backLabel } when not from a chapter. */
function endlessPractice(ch, nav = null) {
  if (!ready()) return;
  show('', { menu: false });
  const back = nav?.back ?? (() => chapter(ch));
  startPractice({ root, ch, app, endless: true, title: nav?.title,
    onEnd: res => (res.aborted ? back() : endlessPracticeResults(ch, res, { again: () => endlessPractice(ch, nav), back, backLabel: nav?.backLabel ?? 'Chapter' })) });
}
function endlessPracticeResults(ch, r, nav) {
  const pct = r.total ? Math.round((100 * r.firstRight) / r.total) : 0;
  const isRecord = r.isRecord;
  show(`<main class="results">
      <div class="grade gS">${r.total}</div>
      <p class="big">notes read · ${pct}% right on the first try</p>
      <p class="small">${r.avg ? `Average pace <b>${Math.round(r.avg)}</b> notes/min` : ''}${r.best ? ` · best stretch of 20 notes: <b>${Math.round(r.best)}</b> notes/min${isRecord ? ' <span class="rec-new">new record!</span>' : ''}` : ''}</p>
      ${r.passed ? '<div class="note">This also passed the Practice: Play (with the beat) is unlocked.</div>' : ''}
      ${celebrate()}
      ${paceChart(r.blocks)}
      ${perNote({ perNote: r.perNote }, { speed: false })}
      <div class="row"><button id="again" data-focus>Again <small>R</small></button><button id="back" class="secondary">${nav.backLabel} <small>Esc</small></button></div>
    </main>${footer()}`, { keys: { r: nav.again, R: nav.again, Escape: nav.back } });
  root.querySelector('#again').onclick = nav.again;
  root.querySelector('#back').onclick = nav.back;
}
/** Pace per 10 notes through the session: watch it climb. */
function paceChart(blocks) {
  if (!blocks || blocks.length < 2) return '';
  const W = 520, H = 120, L = 34, R = 10, top = Math.max(60, Math.ceil(Math.max(...blocks) / 20) * 20);
  const xs = i => L + ((W - L - R) * i) / (blocks.length - 1), ys = v => 8 + H - (H * v) / top;
  const grid = [0, top / 2, top].map(v => `<line x1="${L}" x2="${W - R}" y1="${ys(v)}" y2="${ys(v)}" stroke="${v ? '#30353b' : '#474c52'}"/><text x="${L - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="10" fill="#9A978F">${v}</text>`).join('');
  const line = `<path d="${blocks.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join('')}" fill="none" stroke="#338ced" stroke-width="2" stroke-linejoin="round"/>`;
  const dots = blocks.map((v, i) => `<circle cx="${xs(i)}" cy="${ys(v)}" r="4" fill="#338ced" stroke="#15171A" stroke-width="2"><title>Notes ${i * 10 + 1}–${i * 10 + 10}: ${Math.round(v)} notes/min</title></circle>`).join('');
  return `<h2>Your pace <small>notes per minute, every 10 notes</small></h2><svg class="viz pace" viewBox="0 0 ${W} ${H + 26}" style="max-width:${W}px;margin:0 auto" role="img" aria-label="Pace per 10 notes">${grid}${line}${dots}
    <text x="${L}" y="${H + 24}" font-size="10" fill="#9A978F">start</text><text x="${W - R}" y="${H + 24}" text-anchor="end" font-size="10" fill="#9A978F">end</text></svg>`;
}
function practiceResults(ch, r) {
  const unlocked = store.canPlay(ch.id);
  show(`<main class="results">
      <div class="grade ${r.passed ? 'gS' : 'gC'}">${r.firstRight}/${r.total}</div>
      ${celebrate()}
      <p class="big">${r.passed ? 'Passed! Play (with the beat) is unlocked.' : `Right on the first try. You need ${r.need} to pass: practise again with new music.`}</p>
      <p class="small">Practice never runs out: repeat it as long as you like, even after it is passed.</p>
      <div class="row">
        <button id="again"${r.passed ? ' class="secondary"' : ' data-focus'}>Practice again <small>R</small></button>
        ${unlocked ? `<button id="play"${r.passed ? ' data-focus' : ' class="secondary"'}>Play with the beat</button>` : ''}
        <button id="les" class="secondary">Lesson again</button>
        <button id="back" class="secondary">Chapter <small>Esc</small></button>
      </div>
    </main>${footer()}`, { keys: { r: () => practice(ch), R: () => practice(ch), Escape: () => chapter(ch) } });
  root.querySelector('#again').onclick = () => practice(ch);
  root.querySelector('#play')?.addEventListener('click', () => run(ch, 'stretch'));
  root.querySelector('#les').onclick = () => lesson(ch);
  root.querySelector('#back').onclick = () => chapter(ch);
}

// ---------- run / drill ----------
function run(ch, mode, bpm = null) {
  if (!ready()) return;
  show('', { menu: false });
  startRun({ root, ch, mode, app, bpm, onEnd: res => (res.aborted ? chapter(ch) : results(ch, res)) });
}
function drill(ch, items, count, title, back = null) {
  if (!ready()) return;
  show('', { menu: false });
  startDrill({ root, ch, items, count, title, app, onEnd: res => (res.aborted ? (back ?? (() => chapter(ch)))() : drillResults(ch, res)) });
}

// ---------- endless note drill: pick the notes yourself ----------
function drillSetup() {
  const pool = notePool(store);
  const open = pool.filter(n => n.unlocked).map(n => n.key);
  let picked = new Set((S.drillNotes ?? open).filter(k => open.includes(k)));
  if (S.drillWeighted === undefined) S.drillWeighted = true;
  const groups = [['treble', 'Treble staff (right hand)'], ['bass', 'Bass staff (left hand)']];
  const draw = () => {
    const btn = n => {
      const m = store.mastery(n.key), on = picked.has(n.key);
      const label = n.midi === 60 ? 'C4 (middle C)' : n.name;
      return n.unlocked
        ? `<button class="pick ${on ? 'on' : ''} m-${m}" data-k="${n.key}" aria-pressed="${on}">${label}</button>`
        : `<button class="pick" disabled title="Unlocks with the lesson of chapter ${n.chapter}">${label} <small>ch ${n.chapter}</small></button>`;
    };
    show(`<header><button class="secondary" id="back">← Chapters</button><h1>Note drill</h1><span class="grow"></span>${inputChip()}</header>
      <main class="drillsetup">
        <p class="intro">One note at a time, no clock, <b>as long as you like</b>. Press <b>Esc</b> when you want to stop: you'll see how each note went.
        Notes unlock when you do the lesson that teaches them.</p>
        ${groups.map(([clef, title]) => { const ns = pool.filter(n => n.clef === clef); return ns.length ? `<h2>${title}</h2><div class="row picks">${ns.map(btn).join('')}</div>` : ''; }).join('')}
        <p class="legend">Colour: <span class="m-new">grey = new</span> · <span class="m-learning">white = learning</span> · <span class="m-fluent">blue = fluent</span> (95% right, under 0.8 s)</p>
        <div class="row">
          <button class="secondary" id="all">All unlocked</button>
          <button class="secondary" id="weak">My 5 weakest</button>
          <button class="secondary" id="none">Clear</button>
        </div>
        <label><input type="checkbox" id="weighted" ${S.drillWeighted ? 'checked' : ''}> Show my weak notes more often (recommended)</label>
        <div class="row"><button id="go" ${picked.size ? 'data-focus' : 'disabled'}>Drill · one note at a time <small>${picked.size} note${picked.size === 1 ? '' : 's'}</small></button>
          <button id="flow" class="secondary" ${picked.size > 1 ? '' : 'disabled'}>Endless practice · flowing music <small>faster reading</small></button></div>
        ${picked.size === 1 ? '<p class="small">Tip: with one note there is nothing to tell apart. Add a neighbour or two.</p>' : ''}
      </main>${footer()}`, { keys: { Escape: map } });
    const $ = id => root.querySelector('#' + id);
    $('back').onclick = map;
    root.querySelectorAll('.pick[data-k]').forEach(b => (b.onclick = () => { picked.has(b.dataset.k) ? picked.delete(b.dataset.k) : picked.add(b.dataset.k); save(); draw(); root.querySelector(`[data-k="${b.dataset.k}"]`)?.focus(); }));
    $('all').onclick = () => { picked = new Set(open); save(); draw(); };
    $('none').onclick = () => { picked = new Set(); save(); draw(); };
    $('weak').onclick = () => { picked = new Set([...open].sort((a, b) => store.weakness(b) - store.weakness(a)).slice(0, 5)); save(); draw(); };
    $('weighted').onchange = e => { S.drillWeighted = e.target.checked; store.save(); };
    $('go').onclick = () => endlessDrill(pool.filter(n => picked.has(n.key)));
    $('flow').onclick = () => flowPractice(pool.filter(n => picked.has(n.key)));
  };
  const save = () => { S.drillNotes = [...picked]; store.save(); };
  draw();
}
/** Endless practice on notes you picked: they are written as a melody (both hands take turns if both staves are picked). */
function flowPractice(items) {
  const both = new Set(items.map(n => n.clef)).size > 1, base = CHAPTERS[2];
  const ch = { id: 'drill', name: 'Practice', mode: both ? 'alternate' : 'melody', staff: staffFor(items), items: items.map(n => ({ midi: n.midi, clef: n.clef })),
    maxLeap: items.length >= 5 ? 2 : 1, cells: base.cells, cadences: base.cadences };
  endlessPractice(ch, { title: `Endless practice · ${items.length} notes`, back: drillSetup, backLabel: 'Choose notes' });
}
function endlessDrill(items) {
  if (!ready()) return;
  const ch = { id: 'drill', name: 'Note drill', staff: staffFor(items) };
  show('', { menu: false });
  startDrill({ root, ch, items, count: Infinity, title: `Note drill · ${items.length} notes · endless`, app, weighted: S.drillWeighted !== false,
    onEnd: res => (res.aborted ? drillSetup() : drillResults(ch, res, { again: () => endlessDrill(items), back: drillSetup, backLabel: 'Choose notes' })) });
}
function ready() {
  if (S.input === 'computer' || input.devices.length) return true;
  alert('No MIDI keyboard is connected. Plug it in (USB), or choose computer keys in Settings.');
  return false;
}

// ---------- results ----------
function results(ch, r) {
  const s = r.summary, acc = Math.round(s.accuracy);
  const md = Math.round(s.medianDelta);
  const tend = Math.abs(md) < 20 ? 'right on the beat' : `tending ${Math.abs(md)} ms ${md > 0 ? 'late' : 'early'}`;
  const troubleItems = r.trouble.map(k => { const [clef, name] = k.split(':'); return { clef, midi: fromName(name) }; });
  const conf = r.confusions.map(([k, n]) => { const [w, p] = k.split('>'); return `<li>You played <b>${p}</b> when <b>${w}</b> was written (${n}×)</li>`; }).join('');
  const reward = r.msgs.some(m => m.startsWith('Chapter complete') || m.startsWith('Test-out passed')) ? songsFor(ch.id) : [];   // finishing a chapter earns its song
  const stuck = stuckHelp(ch, r);
  const rec = troubleItems.length ? `Flash drill: your ${troubleItems.length} trouble note${troubleItems.length > 1 ? 's' : ''} (1 min)` : r.failed ? 'Try again: new music' : 'Next run: new music';
  show(`<main class="results ${r.failed ? 'failed' : ''}">
      <div class="grade g${r.failed ? 'F' : s.grade}">${r.failed ? 'Failed' : s.grade}</div>
      <p class="big">${r.failed ? `Out of Nerve at bar ${r.reachedBar} of ${r.bars}. Furthest ever: bar ${r.furthest}.` : `${acc}% · ${Math.round(s.pitchPct)}% correct notes, ${tend}.`}</p>
      <p class="small">${s.hits}/${s.total} notes · on time (±100 ms): ${Math.round(s.onTimePct)}% · best streak ${r.scorer.maxStreak} · score <span id="pts">0</span></p>
      ${r.msgs.map(m => `<div class="note">${esc(m)}</div>`).join('')}
      ${reward.length ? `<div class="reward"><h2>♪ You have earned a song</h2><p>Everything you need for ${reward.length > 1 ? 'these pieces' : 'this piece'} is in your hands now. Play some real music:</p>
        <div class="row">${reward.map((sg, i) => `<button data-song="${sg.id}"${i ? ' class="secondary"' : ''}>${esc(sg.title)} <small>${esc(sg.composer)}</small></button>`).join('')}</div></div>` : ''}
      ${stuck ? stuck.html : ''}
      ${celebrate()}
      ${troubleItems.length ? '<h2>Trouble notes</h2><div class="stage mini"><canvas id="cv"></canvas></div>' : ch.rhythmOnly ? '' : '<p>No trouble notes this run.</p>'}
      ${conf ? `<ul class="conf">${conf}</ul>` : ''}
      <div class="row">
        <button id="rec" data-focus>${rec} <small>Enter</small></button>
        <button id="retry" class="secondary">Retry with new music <small>R</small></button>
        <button id="back" class="secondary">Chapter <small>Esc</small></button>
      </div>
    </main>${footer()}`, {
    keys: { r: () => run(ch, r.mode, r.bpm), R: () => run(ch, r.mode, r.bpm), Escape: () => chapter(ch) },
  });
  // score count-up
  const pts = root.querySelector('#pts'), target = r.scorer.points, t0 = performance.now();
  const up = () => { const k = Math.min(1, (performance.now() - t0) / 900); pts.textContent = Math.round(target * k * (2 - k)); if (k < 1) requestAnimationFrame(up); };
  requestAnimationFrame(up);
  if (troubleItems.length) new StaffView(root.querySelector('#cv'), new Set(troubleItems.map(t => t.clef)).size > 1 ? 'grand' : troubleItems[0].clef).still(troubleItems);
  root.querySelector('#rec').onclick = () => (troubleItems.length ? drill(ch, troubleItems, 12, 'Flash drill: trouble notes') : run(ch, r.mode, r.bpm));
  root.querySelector('#retry').onclick = () => run(ch, r.mode, r.bpm);
  root.querySelector('#back').onclick = () => chapter(ch);
  root.querySelectorAll('[data-song]').forEach(b => (b.onclick = () => songPage(SONGS.find(x => x.id === b.dataset.song))));
  stuck?.wire();
}

/**
 * Several runs in a row with no progress (no step up, no gate pass): say what is holding you back,
 * from the last few runs, and offer the way round it. Null when you are not stuck.
 */
function stuckHelp(ch, r) {
  const st = store.chapter(ch.id);
  if (typeof ch.id !== 'number' || st.done || r.mode === 'testout' || (st.stuck || 0) < 3) return null;
  const runs = store.state.history.filter(h => h.chapter === ch.id && h.mode !== 'testout' && !h.failed).slice(-4);
  if (!runs.length) return null;
  const avg = k => runs.reduce((t, h) => t + (h[k] ?? 0), 0) / runs.length;
  const pitch = avg('pitch'), onTime = avg('onTime'), offset = avg('offset');
  const top = st.step === ch.tempos.length - 1, need = top ? 'a gate pass needs 95% correct notes and 90% on time' : `a step up needs ${STEP_UP}%`;
  const lower = st.step > 0 ? ch.tempos[st.step - 1] : null, slow = Math.max(30, ch.tempos[st.step] - 15);
  const eighths = ch.cells?.some(c => c.some(d => d > 0 && d < 1));
  let why, tip;
  if (pitch < 95) {
    why = `<b>Missed or wrong notes</b> are what's holding you back: ${Math.round(pitch)}% right over your last runs.`;
    tip = 'Speed comes from reading, so slow down: Practice waits for every note. Get the notes sure there, then come back to the beat.';
  } else if (Math.abs(offset) >= 40) {
    why = `Your notes are right (${Math.round(pitch)}%), but you play <b>${Math.round(Math.abs(offset))} ms ${offset > 0 ? 'late' : 'early'}</b> nearly every time.`;
    tip = `If you feel right on the click, your keyboard or computer has some delay. Settings → timing offset: move it about ${Math.round(Math.abs(offset) / 5) * 5} ms ${offset > 0 ? 'up' : 'down'} (it is ${S.latencyMs || 0} ms now). If you hear that you are ${offset > 0 ? 'behind' : 'ahead of'} the click, play along a few slower runs instead.`;
  } else {
    why = `Your notes are right (${Math.round(pitch)}%), but the <b>timing is uneven</b>: ${Math.round(onTime)}% on time.`;
    tip = `${eighths ? 'Count "1 and 2 and" out loud and keep the eighths even, like a ticking clock. ' : 'Count out loud with the clicks. '}A few runs a little slower let the beat settle in your hands.`;
  }
  const btn = (id, label, primary = false) => `<button id="${id}" class="${primary ? '' : 'secondary'}">${label}</button>`;
  const html = `<div class="stuck"><h2>Stuck? Here's what's going on</h2>
      <p>${runs.length} runs without moving on (${need}). ${why}</p><p>${tip}</p>
      <div class="row">${pitch < 95 ? btn('st-practice', 'Practice · no clock', true) : btn('st-slow', `Warm up at ${slow} BPM <small>doesn't count</small>`, true)}
        ${lower ? btn('st-down', `Go back to ${lower} BPM <small>you keep your gate passes</small>`) : ''}
        ${pitch >= 95 && Math.abs(offset) >= 40 ? btn('st-settings', 'Timing offset') : ''}
        ${pitch >= 95 ? btn('st-practice', 'Practice · no clock') : ''}</div></div>`;
  const wire = () => {
    const on = (id, f) => { const b = root.querySelector('#' + id); if (b) b.onclick = f; };
    on('st-practice', () => practice(ch));
    on('st-slow', () => run(ch, 'custom', slow));   // below the step's tempo: counts like Comfortable
    on('st-down', () => { st.step--; st.stuck = 0; store.save(); chapter(ch); });
    on('st-settings', settings);
  };
  return { html, wire };
}

function drillResults(ch, r, nav = null) {
  const back = nav?.back ?? (() => chapter(ch)), again = nav?.again ?? (() => drill(ch, ch.items, 20, 'Note drill'));
  const slow = r.slow.map(x => `<li><b>${x.key.split(':')[1]}</b> (${x.key.split(':')[0]}): ${Math.round(x.acc * 100)}% correct${x.med < 9999 ? `, median ${(x.med / 1000).toFixed(1)} s` : ''}</li>`).join('');
  show(`<main class="results">
      <div class="grade gS">${r.correct}/${r.total}</div>
      <p class="big">Correct on the first try${r.medianRt ? ` · median ${(r.medianRt / 1000).toFixed(2)} s per note` : ''}</p>
      <p class="small">Goal for a fluent note: 95% correct and under 0.8 s.</p>
      ${celebrate()}
      ${nav ? perNote(r) : slow ? `<h2>Slowest or least accurate</h2><ul class="conf">${slow}</ul>` : ''}
      <div class="row"><button id="again" data-focus>Drill again</button>${nav ? '' : '<button id="run" class="secondary">Sight-reading run</button>'}<button id="back" class="secondary">${nav?.backLabel ?? 'Chapter'}</button></div>
    </main>${footer()}`, { keys: { Escape: back } });
  root.querySelector('#again').onclick = again;
  root.querySelector('#run')?.addEventListener('click', () => run(ch, 'stretch'));
  root.querySelector('#back').onclick = back;
}

/** Endless drill results: a line per note, how it went this time. */
function perNote(r, { speed = true } = {}) {
  if (!r.perNote?.length) return '';
  return `<h2>Each note this time</h2><table class="pernote"><tr><th>Note</th><th>Right first try</th>${speed ? '<th>Speed</th>' : ''}<th>Now</th></tr>${r.perNote.map(x => {
    const [clef, name] = x.key.split(':');
    return `<tr><td>${name} <small>${clef}</small></td><td>${x.ok}/${x.n}</td>${speed ? `<td>${x.med != null ? (x.med / 1000).toFixed(2) + ' s' : '–'}</td>` : ''}<td class="m-${store.mastery(x.key)}">${store.mastery(x.key)}</td></tr>`;
  }).join('')}</table>`;
}

// ---------- stats ----------
function stats() {
  const p = progress(store);
  show(`<header><button class="secondary" id="back">← Chapters</button><h1>Stats</h1><span class="grow"></span><span class="small">Hover any chart for details</span></header>
    <main class="stats">${statsHTML(store, p)}</main>${footer()}`, { keys: { Escape: map } });
  root.querySelector('#back').onclick = map;
  unTips = wireTips(root.querySelector('main'));
}

// ---------- instruments ----------
async function applyInstrument() {
  const id = S.instrument || 'soft-piano';
  app.audio.setVolume(S.volume ?? 0.8);
  if (id.startsWith('samples:')) {
    const ctx = app.audio.ensure();
    try {
      const set = await loadSet(ctx, id.slice(8));
      if (set) { app.audio.setInstrument('samples', set); return; }
    } catch (err) { console.warn('could not load samples', err); }
    S.instrument = 'soft-piano'; store.save();
  }
  app.audio.setInstrument(INSTRUMENTS[id] ? id : 'soft-piano');
}
function testSound() {
  const ctx = app.audio.ensure(), t = ctx.currentTime + 0.05;
  [60, 64, 67, 72].forEach((m, i) => app.audio.note(m, { velocity: 85, when: t + i * 0.22, dur: 0.6 }));
  app.audio.note(48, { velocity: 70, when: t + 0.9, dur: 1.2 });
  [60, 64, 67].forEach(m => app.audio.note(m, { velocity: 70, when: t + 0.9, dur: 1.2 }));
}
const nameOf = n => n.replace(/[^\w .()-]/g, '').trim() || 'My samples';

// ---------- settings ----------
async function settings() {
  const sets = await listSets().catch(() => []);
  show(`<header><button class="secondary" id="back">← Chapters</button><h1>Settings</h1></header>
    <main class="settings">
      <h2>Input</h2><p>${inputChip()}</p>
      <div class="row"><button id="midi">Connect MIDI keyboard</button><button id="comp" class="secondary">Use computer keys</button></div>
      <label><input type="checkbox" id="synth" ${S.synthForMidi ? 'checked' : ''}> Play sound from the computer for MIDI keys (turn off if your keyboard has speakers)</label>
      <h2>Sound</h2>
      <div class="row">
        <label>Instrument <select id="inst">
          ${Object.entries(INSTRUMENTS).map(([id, i]) => `<option value="${id}" ${S.instrument === id || (!S.instrument && id === 'soft-piano') ? 'selected' : ''}>${i.name}</option>`).join('')}
          ${sets.map(n => `<option value="samples:${esc(n)}" ${S.instrument === 'samples:' + n ? 'selected' : ''}>${esc(n)} (your samples)</option>`).join('')}
        </select></label>
        <button id="test" class="secondary">Test sound</button>
        <label>Volume <input type="range" id="vol" min="0" max="1" step="0.05" value="${S.volume ?? 0.8}"></label>
      </div>
      <div class="note" id="delay">Measuring the sound delay…</div>
      <h3>Your own samples</h3>
      <p class="small">Choose a folder with one audio file per note (wav, ogg, mp3, flac). The game works out each file's note from its name or by listening to it, and stores the samples <b>in this browser only</b>. They are never uploaded.
      FL Studio's pianos work directly, for example <code>C:\\Program Files\\Image-Line\\FL Studio 2025\\Data\\Patches\\Packs\\Instruments\\Keyboard\\Close Grand</code> (or <code>Stage Grand</code>).</p>
      <div class="row">
        <label class="button secondary">Load a sample folder…<input type="file" id="folder" webkitdirectory multiple hidden></label>
        <label class="button secondary">Load sample files…<input type="file" id="files" multiple accept=".wav,.ogg,.mp3,.flac,audio/*" hidden></label>
      </div>
      <p class="status" id="imp"></p>
      ${sets.length ? `<ul class="sets">${sets.map(n => `<li>${esc(n)} <button class="link" data-del="${esc(n)}">remove</button></li>`).join('')}</ul>` : ''}
      <h2>Help</h2>
      <label><input type="checkbox" id="hints" ${S.keyHints !== false ? 'checked' : ''}> Show the starting key and brand-new notes in gold on the keyboard (they fade by themselves once you know a note)</label>
      <label><input type="checkbox" id="correct" ${S.correctNote !== false ? 'checked' : ''}> After a mistake in a run, play the right note softly so you hear how it should sound</label>
      <h2>Timing offset</h2>
      <p class="small">If the game says you are always late (or early) while you feel on the beat, adjust this. Positive = the game expects you later. Full calibration comes in Phase 2.</p>
      <label>Offset <input type="range" id="lat" min="-80" max="150" step="5" value="${S.latencyMs}"> <span id="latv">${S.latencyMs} ms</span></label>
      <h2>Progress</h2>
      <div class="row"><button id="export" class="secondary">Download backup</button><label class="button secondary">Restore backup<input type="file" id="import" accept=".json" hidden></label><button id="tutorial" class="secondary">Replay tutorial</button><button id="reset" class="danger">Reset all progress</button></div>
    </main>${footer()}`, { keys: { Escape: map } });
  const $ = id => root.querySelector('#' + id);
  $('back').onclick = map;
  $('midi').onclick = async () => { try { app.audio.ensure(); await input.connectMidi(() => settings()); S.input = 'midi'; store.save(); settings(); } catch { alert('MIDI is not available. Use Chrome or Edge, and allow MIDI access.'); } };
  $('comp').onclick = () => { input.enableComputerKeys(); S.input = 'computer'; store.save(); settings(); };
  $('synth').onchange = e => { S.synthForMidi = e.target.checked; store.save(); };
  $('inst').onchange = async e => { S.instrument = e.target.value; store.save(); $('imp').textContent = 'Loading…'; await applyInstrument(); $('imp').textContent = `Instrument: ${app.audio.instrumentName}`; testSound(); };
  $('test').onclick = testSound;
  // sound delay: what the browser reports for this computer's audio output
  app.audio.ensure();
  setTimeout(() => {
    const el = $('delay'); if (!el) return;
    const ms = app.audio.latencyMs();
    el.innerHTML = `<b>Sound delay from the computer: about ${ms} ms</b>${ms > 80 ? ' (high: probably Bluetooth headphones or speakers)' : ms > 35 ? ' (you can feel this)' : ' (good)'}. Your score is not affected: timing is judged from the moment you press the key.<br>
      To hear your notes sooner:<br>
      · <b>Best:</b> if your keyboard has its own speakers or a headphone socket, use its own sound and untick “Play sound from the computer” above. That has no delay at all.<br>
      · Use <b>wired</b> headphones or speakers. Bluetooth adds 100–300 ms.<br>
      · Windows: Settings → System → Sound → your output device → turn <b>Audio enhancements</b> off.`;
  }, 400);
  $('vol').oninput = e => { S.volume = Number(e.target.value); app.audio.setVolume(S.volume); store.save(); };
  const doImport = async files => {
    if (!files?.length) return;
    const first = files[0].webkitRelativePath?.split('/')[0];
    const name = nameOf(first || 'My samples');
    try {
      const r = await importSamples(files, name, (d, n) => ($('imp').textContent = `Reading samples… ${d}/${n}`));
      S.instrument = 'samples:' + r.name; store.save();
      await applyInstrument();
      await settings();
      $('imp').textContent = `Loaded "${r.name}": ${r.count} samples from ${noteLabel(r.low)} to ${noteLabel(r.high)}${r.skipped ? ` (${r.skipped} files could not be read)` : ''}.`;
      testSound();
    } catch (err) { $('imp').textContent = 'Could not load these samples: ' + err.message; }
  };
  $('folder').onchange = e => doImport(e.target.files);
  $('files').onchange = e => doImport(e.target.files);
  root.querySelectorAll('[data-del]').forEach(b => (b.onclick = async () => {
    await deleteSet(b.dataset.del);
    if (S.instrument === 'samples:' + b.dataset.del) { S.instrument = 'soft-piano'; store.save(); await applyInstrument(); }
    settings();
  }));
  $('lat').oninput = e => { S.latencyMs = Number(e.target.value); $('latv').textContent = S.latencyMs + ' ms'; store.save(); };
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
    a.download = `note-reader-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $('import').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { store.import(await f.text()); alert('Backup restored.'); map(); } catch { alert('That file is not a valid backup.'); } };
  $('tutorial').onclick = tutorial;
  $('hints').onchange = e => { S.keyHints = e.target.checked; store.save(); };
  $('correct').onchange = e => { S.correctNote = e.target.checked; store.save(); };
  $('reset').onclick = () => { if (confirm('Delete all progress and statistics? This cannot be undone (unless you downloaded a backup).')) { store.reset(); location.reload(); } };
}

// ---------- start ----------
async function boot() {
  applyInstrument();
  if (S.input === 'computer') input.enableComputerKeys();
  if (S.input === 'midi' && input.midiSupported) {
    try { await input.connectMidi(() => { if (app.menu && root.querySelector('.chip')) root.querySelectorAll('.chip').forEach(c => (c.outerHTML = inputChip())); }); } catch { /* permission not granted yet */ }
  }
  if (!S.onboarded) { show('', { menu: false }); startOnboarding({ root, app, onDone: route }); }
  else map();
}
boot();
