// One input interface for a MIDI keyboard and (for testing without one) the computer keyboard.
// Events: {type:'on'|'off', midi, velocity, t, source} and {type:'pedal', down, t, source}.
// t is performance.now() time in ms (MIDI events carry their own exact timestamp).

// Computer keys laid out like a piano: A W S E D F T G Y H U J K = C to C. Z / X change octave.
const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15 };

export class Input {
  constructor() {
    this.listeners = new Set();
    this.access = null;
    this.devices = [];
    this.octave = 4;
    this.computer = false;
    this.pressed = new Set();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(e) { for (const f of [...this.listeners]) { try { f(e); } catch (err) { console.error(err); } } }  // one failing listener must not swallow the note

  get midiSupported() { return typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess; }

  /** Ask for MIDI access and listen to every connected keyboard (also ones plugged in later). */
  async connectMidi(onDevices) {
    if (!this.midiSupported) throw new Error('unsupported');
    this.access = await navigator.requestMIDIAccess();
    const hook = () => {
      this.devices = [...this.access.inputs.values()];
      this.devices.forEach(i => (i.onmidimessage = ev => this.onMidi(ev)));
      onDevices?.(this.devices.map(d => d.name));
    };
    this.access.onstatechange = hook;
    hook();
    return this.devices.map(d => d.name);
  }

  onMidi(ev) {
    const [st, d1, d2] = ev.data, type = st & 0xf0, t = ev.timeStamp || performance.now();
    if (type === 0x90 && d2 > 0) this.emit({ type: 'on', midi: d1, velocity: d2, t, source: 'midi' });
    else if (type === 0x80 || (type === 0x90 && d2 === 0)) this.emit({ type: 'off', midi: d1, t, source: 'midi' });
    else if (type === 0xb0 && d1 === 64) this.emit({ type: 'pedal', down: d2 >= 64, t, source: 'midi' });
  }

  enableComputerKeys() {
    if (this.computer) return;
    this.computer = true;
    const target = e => e.target?.closest?.('input, textarea, select');
    window.addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || target(e)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') { this.octave = Math.max(1, this.octave - 1); return; }
      if (k === 'x') { this.octave = Math.min(7, this.octave + 1); return; }
      if (!(k in KEYMAP)) return;
      const midi = (this.octave + 1) * 12 + KEYMAP[k];
      this.pressed.add(k + midi);
      this.emit({ type: 'on', midi, velocity: 90, t: e.timeStamp || performance.now(), source: 'computer' });
    });
    window.addEventListener('keyup', e => {
      const k = e.key.toLowerCase();
      if (!(k in KEYMAP)) return;
      for (const p of [...this.pressed]) if (p.startsWith(k)) {
        this.pressed.delete(p);
        this.emit({ type: 'off', midi: Number(p.slice(k.length)), t: e.timeStamp || performance.now(), source: 'computer' });
      }
    });
  }
}
