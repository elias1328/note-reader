// First run: connect the keyboard, then learn the absolute basics by playing (GAME_PLAN.md 11, "First run").
import { StaffView } from './render.js';
import { noteName } from './music.js';

export function startOnboarding({ root, app, onDone }) {
  const { store, audio, input } = app;
  const settings = store.state.settings;
  let off = () => {}, cleanup = () => {};
  const sounding = new Map();
  const listen = fn => {
    off();
    off = input.on(e => {
      if (e.type === 'on' && (e.source === 'computer' || settings.synthForMidi)) { audio.ensure(); sounding.set(e.midi, audio.note(e.midi, { velocity: e.velocity })); }
      if (e.type === 'off') { sounding.get(e.midi)?.(); sounding.delete(e.midi); }
      if (e.type === 'on') fn(e);
    });
  };
  const finish = () => { off(); cleanup(); settings.onboarded = true; store.save(); onDone(); };

  const page = (html, staffKind) => {
    cleanup();
    root.innerHTML = `<div class="onboard"><div class="card">${html}</div>${staffKind ? '<div class="stage small"><canvas id="cv"></canvas></div>' : ''}
      <div class="row"><button class="link" id="skip">Skip the tutorial</button></div></div>`;
    root.querySelector('#skip').onclick = finish;
    if (!staffKind) return null;
    const view = new StaffView(root.querySelector('#cv'), staffKind);
    const r = () => view.resize();
    window.addEventListener('resize', r);
    cleanup = () => window.removeEventListener('resize', r);
    return view;
  };

  // ---- step 0: connect ----
  function connect() {
    const midiOk = input.midiSupported;
    page(`
      <h1>Learn to read music by playing it</h1>
      <p>Plug your MIDI keyboard into this computer with USB, then press <b>Connect</b>. Your browser will ask for permission to use MIDI devices: allow it.</p>
      ${midiOk ? '' : '<p class="warn">This browser cannot use MIDI keyboards. Use <b>Chrome</b> or <b>Edge</b> on a computer. (On iPad, microphone mode comes in a later version.)</p>'}
      <div class="row">
        <button id="midi" ${midiOk ? '' : 'disabled'}>Connect MIDI keyboard</button>
        <button id="comp" class="secondary">No keyboard: use computer keys</button>
      </div>
      <p id="status" class="status"></p>`);
    const status = root.querySelector('#status');
    root.querySelector('#midi').onclick = async () => {
      audio.ensure();
      try {
        await input.connectMidi(names => {
          status.textContent = names.length ? `Found: ${names.join(', ')}. Press any key on it.` : 'No keyboard found yet. Check that it is switched on and plugged in by USB, and that no other music program is using it. It connects automatically.';
        });
        settings.input = 'midi'; store.save();
      } catch (err) { status.textContent = 'MIDI permission was blocked. Click the icon in the address bar to allow MIDI, then try again.'; return; }
      listen(e => { if (e.source === 'midi') askSound(noteName(e.midi)); });
    };
    root.querySelector('#comp').onclick = () => {
      audio.ensure(); input.enableComputerKeys(); settings.input = 'computer'; store.save();
      page(`<h2>Computer keys</h2><p>The row <b>A S D F G H J K</b> are the white keys C D E F G A B C (middle C = <b>A</b>). <b>W E T Y U</b> are the black keys. <b>Z</b> / <b>X</b> move an octave down / up.</p>
        <p>This is fine for trying the game, but a real keyboard teaches your hands the distances. Press <b>A</b> to continue.</p>`);
      listen(e => { if (e.midi === 60) staff(); });
    };
  }

  function askSound(first) {
    off();
    page(`<h2>Got it: you played ${first}.</h2><p>Does your keyboard make its own sound (does it have speakers or headphones plugged in)?</p>
      <div class="row"><button id="yes">Yes, I hear it</button><button id="no" class="secondary">No, play sound from the computer</button></div>`);
    root.querySelector('#yes').onclick = () => { settings.synthForMidi = false; store.save(); staff(); };
    root.querySelector('#no').onclick = () => { settings.synthForMidi = true; store.save(); staff(); };
  }

  // ---- step 1: lines, spaces, higher = right ----
  function staff() {
    const view = page(`<h2>1 · The staff</h2><p>Music is written on a <b>staff</b>: 5 lines and 4 spaces. A note sits <b>on a line</b> or <b>in a space</b>.</p>
      <p>Higher on the staff = a higher sound = <b>further right</b> on the keyboard. Play some notes, low and high, and watch them move.</p>
      <p class="status" id="s">Play 4 different notes…</p>`, 'grand');
    const seen = new Set();
    view.still([]);
    listen(e => {
      seen.add(e.midi);
      view.still([{ midi: e.midi, clef: e.midi >= 60 ? 'treble' : 'bass' }]);
      if (seen.size >= 4) { root.querySelector('#s').innerHTML = 'Top staff (treble clef 𝄞) = right hand, higher notes. Bottom staff (bass clef 𝄢) = left hand, lower notes. <button id="n">Next</button>'; root.querySelector('#n').onclick = middleC; off(); }
    });
  }

  // ---- step 2: middle C (the only keyboard picture in the whole game) ----
  function middleC() {
    const view = page(`<h2>2 · Middle C</h2><p>Middle C sits on its own short line between the two staves. On the keyboard it is the white key just left of the <b>two black keys</b> nearest the middle (near the brand name).</p>
      ${keyboardSvg()}
      <p>This picture is shown only once. From now on you find notes by reading. <b>Play middle C.</b></p><p class="status" id="s"></p>`, 'grand');
    view.still([{ midi: 60, clef: 'treble' }]);
    listen(e => {
      if (e.midi === 60) { off(); view.still([{ midi: 60, clef: 'treble', f: { state: 'hit', timing: 'perfect', delta: 0, at: performance.now(), name: true } }]); setTimeout(steps, 900); }
      else root.querySelector('#s').textContent = `That was ${noteName(e.midi)}. ${e.midi > 60 ? 'Go further left.' : 'Go further right.'}`;
    });
  }

  // ---- step 3: steps and skips ----
  function steps() {
    const target = [60, 62, 60, 64];
    const view = page(`<h2>3 · Steps and skips</h2><p>From a line to the next space is a <b>step</b>: the next white key. From a line to the next line is a <b>skip</b>: jump over one white key.</p>
      <p>Play the four notes: C, D (a step up), C, E (a skip up).</p><p class="status" id="s"></p>`, 'treble');
    let i = 0;
    const draw = () => view.still(target.map((m, k) => ({ midi: m, clef: 'treble', f: k < i ? { state: 'hit', timing: 'perfect', delta: 0, at: 0 } : null })));
    draw();
    listen(e => {
      if (e.midi === target[i]) { i++; draw(); if (i === target.length) { off(); setTimeout(read, 700); } }
      else root.querySelector('#s').textContent = `Not quite (${noteName(e.midi)}). Note ${i + 1} is ${i === 1 ? 'one step above C' : i === 3 ? 'a skip above C: line, then the next line' : 'middle C'}.`;
    });
  }

  // ---- step 4: read on your own ----
  function read() {
    const seq = [62, 64, 62, 60, 64, 62];
    const view = page(`<h2>4 · Now read</h2><p>No names, no help. Read each note from the staff and play it.</p><p class="status" id="s"></p>`, 'treble');
    let i = 0;
    const draw = () => view.still(seq.map((m, k) => ({ midi: m, clef: 'treble', f: k < i ? { state: 'hit', timing: 'perfect', delta: 0, at: 0 } : null })));
    draw();
    listen(e => {
      if (e.midi === seq[i]) { i++; draw(); if (i === seq.length) { off(); done(); } }
      else root.querySelector('#s').textContent = 'Try again: is it on a line or in a space? Step or skip from the note before?';
    });
  }

  function done() {
    page(`<h2>You just read real music.</h2><p>That is the whole idea: read, play, and slowly read faster. The game gives you fresh music every time, so the only way to win is to actually read it.</p>
      <p>Start with <b>Chapter 0 · Pulse</b> (rhythm), or jump ahead with a test-out if you already know it.</p>
      <div class="row"><button id="go">Go to chapters</button></div>`);
    root.querySelector('#go').onclick = finish;
  }

  connect();
}

function keyboardSvg() {
  // two octaves, C3..B4, middle C highlighted
  const whites = 14, w = 26, h = 100, bw = 16, bh = 62;
  let s = `<svg class="kbd" viewBox="0 0 ${whites * w} ${h}" role="img" aria-label="Keyboard with middle C marked">`;
  for (let i = 0; i < whites; i++) s += `<rect x="${i * w}" y="0" width="${w}" height="${h}" fill="${i === 7 ? '#0072B2' : '#fff'}" stroke="#333"/>`;
  [0, 1, 3, 4, 5].forEach(b => [0, 7].forEach(o => { const i = b + o; s += `<rect x="${(i + 1) * w - bw / 2}" y="0" width="${bw}" height="${bh}" fill="#222"/>`; }));
  s += `<text x="${7 * w + w / 2}" y="${h - 10}" text-anchor="middle" fill="#fff" font-size="12" font-weight="bold">C</text></svg>`;
  return s;
}
