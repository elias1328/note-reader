// Monophonic real-time pitch detector (YIN algorithm) + note tracker.
// Works in the browser (window.Pitch) and in Node (module.exports).
(function (root) {
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function midiToName(m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function freqToMidiFloat(f) { return 69 + 12 * Math.log2(f / 440); }

  // YIN pitch estimate for one frame. Returns {freq, conf} or null (no clear pitch).
  function yin(buf, sr, opts = {}) {
    const thresh = opts.threshold ?? 0.15;
    const minF = opts.minFreq ?? 55, maxF = opts.maxFreq ?? 2200;
    const W = buf.length >> 1;
    const maxTau = Math.min(W - 2, Math.floor(sr / minF));
    const minTau = Math.max(2, Math.floor(sr / maxF));
    const d = new Float32Array(maxTau + 2);
    for (let tau = 1; tau <= maxTau + 1; tau++) {
      let s = 0;
      for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
      d[tau] = s;
    }
    d[0] = 1;
    let run = 0;
    for (let tau = 1; tau <= maxTau + 1; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
    let tau = -1;
    for (let t = minTau; t <= maxTau; t++) {
      if (d[t] < thresh) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; }
    }
    if (tau < 0) return null;
    const a = d[tau - 1], b = d[tau], c = d[tau + 1];
    const den = a - 2 * b + c;
    const shift = den ? 0.5 * (a - c) / den : 0;
    return { freq: sr / (tau + shift), conf: 1 - b };
  }

  function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }

  // Turns per-frame estimates into stable note events.
  // A note "fires" once the same pitch is seen in `confirm` consecutive frames.
  // A re-strike of the same note is detected via a jump in loudness.
  class NoteTracker {
    constructor(opts = {}) {
      this.confirm = opts.confirm ?? 2;
      this.gate = opts.gate ?? 0.01;      // minimum RMS to count as sound
      this.hop = opts.hop ?? 512;         // samples between calls
      this.cand = null; this.count = 0; this.current = null;
      this.prevHop = 0; this.armed = false; this.wait = 0; this.silent = 0;
    }
    // returns {midi, name, cents, mf} when a new note starts, else null
    push(buf, sr) {
      const n = buf.length;
      // onset = loudness of the newest hop jumps vs the previous hop (a key/string was struck)
      const recent = rms(buf.subarray(n - this.hop));
      const onset = recent > this.gate && recent > this.prevHop * 1.6;
      this.prevHop = recent;
      if (onset) {
        this.armed = true;                                   // allow the same note to fire again
        this.wait = Math.ceil(n * 0.5 / this.hop);           // let the new note fill the window
        this.cand = null; this.count = 0;
      }
      if (rms(buf) < this.gate) {
        if (++this.silent > 3) { this.current = null; this.armed = false; }
        this.cand = null; this.count = 0; return null;
      }
      this.silent = 0;
      if (this.wait > 0) { this.wait--; return null; }
      const p = yin(buf, sr);
      if (!p) { this.cand = null; this.count = 0; return null; }
      const mf = freqToMidiFloat(p.freq), midi = Math.round(mf);
      if (midi === this.cand) this.count++; else { this.cand = midi; this.count = 1; }
      if (this.count >= this.confirm && (midi !== this.current || this.armed)) {
        this.current = midi; this.armed = false;
        return { midi, mf, name: midiToName(midi), cents: Math.round((mf - midi) * 100), freq: p.freq };
      }
      return null;
    }
    // what is sounding right now (for display)
    get sounding() { return this.current; }
  }

  const api = { yin, rms, NoteTracker, midiToName, freqToMidiFloat, NOTE_NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pitch = api;
})(typeof window !== 'undefined' ? window : globalThis);
