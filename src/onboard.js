// First run: connect the keyboard, then learn the absolute basics by playing (GAME_PLAN.md 11, "First run").
import { noteName } from './music.js';
import { runLesson, BASICS } from './lessons.js';

export function startOnboarding({ root, app, onDone }) {
  const { store, audio, input } = app;
  const settings = store.state.settings;
  let off = () => {}, cleanup = () => {};
  const listen = fn => {
    off();
    off = input.on(e => { if (e.type === 'on') fn(e); });
  };
  const finish = () => { off(); cleanup(); settings.onboarded = true; store.save(); onDone('chapters'); };

  const page = html => {
    root.innerHTML = `<div class="onboard"><div class="card">${html}</div>
      <div class="row"><button class="link" id="skip">Skip the tutorial</button></div></div>`;
    root.querySelector('#skip').onclick = finish;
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

  // ---- the basics lesson (replayable from the main screen) ----
  function staff() { off(); cleanup(); startTutorial({ root, app, onDone: choice => { settings.onboarded = true; store.save(); onDone(choice); } }); }

  connect();
}

/** The basics tutorial. onDone('chapters' | 'free' | 'quit'); 'again' restarts it. */
export function startTutorial({ root, app, onDone }) {
  runLesson({
    root, app, lesson: BASICS,
    finalButtons: [{ id: 'chapters', label: 'Go to the chapters' }, { id: 'again', label: 'Tutorial again' }, { id: 'free', label: 'Free play' }],
    onDone: choice => (choice === 'again' ? startTutorial({ root, app, onDone }) : onDone(choice)),
  });
}
