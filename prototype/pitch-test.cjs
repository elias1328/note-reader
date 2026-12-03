// Automated proof-of-accuracy test for pitch.js using synthesized, realistic piano-like tones.
const P = require("./pitch.cjs");
const SR = 48000, FRAME = 2048, HOP = 512;
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

// Piano-like tone: inharmonic partials, per-partial decay, hammer noise, optional weak fundamental,
// detune and vibrato. Added into `out` starting at sample `start`, released (damped) at `end`.
function addNote(out, midi, start, end, o = {}) {
  const cents = o.detune || 0;
  const f0 = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
  const B = 0.0003, amp = o.amp ?? 0.3;
  for (let k = 1; k <= 30; k++) {
    const fk = k * f0 * Math.sqrt(1 + B * k * k);
    if (fk > SR / 2.3) break;
    let a = amp / k ** 0.9;
    if (k === 1) a *= o.fundGain ?? 1;
    const decay = 1.2 + 0.4 * k, ph = rnd() * 2 * Math.PI;
    let phase = ph;
    for (let n = start; n < out.length; n++) {
      const t = (n - start) / SR;
      let env = Math.exp(-decay * t) * Math.min(1, t / 0.004);
      if (n >= end) env *= Math.exp(-(n - end) / SR / 0.025); // damper: ~25 ms release
      if (env < 1e-4 && n > end) break;
      const vib = o.vibrato ? 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) : 1;
      phase += 2 * Math.PI * fk * vib / SR;
      out[n] += a * env * Math.sin(phase);
    }
  }
  for (let n = start; n < Math.min(start + SR * 0.015, out.length); n++) out[n] += amp * 0.3 * gauss() * (1 - (n - start) / (SR * 0.015));
}
function addNoise(out, snrDb, refRms) {
  const s = refRms / 10 ** (snrDb / 20);
  for (let n = 0; n < out.length; n++) out[n] += s * gauss();
}

// Runs the tracker over a signal; returns [{t, midi}] fire events (t = time the decision was available)
function run(sig, stopAt = Infinity) {
  const tr = new P.NoteTracker();
  const ev = [];
  for (let end = FRAME; end <= sig.length && end / SR <= stopAt; end += HOP) {
    const e = tr.push(sig.subarray(end - FRAME, end), SR);
    if (e) ev.push({ t: end / SR, midi: e.midi, mf: e.mf });
  }
  return ev;
}

// ---------- Test 1: single notes C2..C7 under different conditions ----------
const conditions = [
  ['Clean', {}],
  ['Room noise (20 dB SNR)', { snr: 20 }],
  ['Loud noise (10 dB SNR)', { snr: 10 }],
  ['Weak fundamental + noise', { fundGain: 0.15, snr: 20 }],
  ['Out of tune ±35c + vibrato', { detuneMax: 35, vibrato: true, snr: 20 }],
];
console.log('TEST 1: single notes C2..C7 (61 notes each)');
console.log('condition'.padEnd(30), 'correct', ' octErr', ' wrong', ' miss', ' latency median/p95', '  game-mode*');
for (const [name, c] of conditions) {
  let ok = 0, okTol = 0, oct = 0, wrong = 0, miss = 0; const lat = [];
  for (let m = 36; m <= 96; m++) {
    const on = 0.15, sig = new Float32Array(Math.round(SR * 0.6));
    const detune = c.detuneMax ? (rnd() * 2 - 1) * c.detuneMax : 0;
    addNote(sig, m, on * SR, sig.length, { fundGain: c.fundGain, detune, vibrato: c.vibrato });
    if (c.snr) addNoise(sig, c.snr, 0.3 / Math.SQRT2 * 0.6);
    const ev = run(sig, on + 0.35);
    const first = ev.find(e => e.t > on);
    if (first && Math.abs(first.mf - m) < 0.75) okTol++;
    if (!first) miss++;
    else if (first.midi === m) { ok++; lat.push((first.t - on) * 1000); }
    else if ((first.midi - m) % 12 === 0) oct++;
    else wrong++;
  }
  lat.sort((a, b) => a - b);
  const q = p => lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))].toFixed(0) : '-';
  console.log(name.padEnd(30), `${(ok / 61 * 100).toFixed(1)}%`.padStart(7), String(oct).padStart(7), String(wrong).padStart(6), String(miss).padStart(5), `   ${q(0.5)} ms / ${q(0.95)} ms`, `      ${(okTol / 61 * 100).toFixed(1)}%`);
}

// ---------- Test 2: rhythm-game melodies (what the game actually needs) ----------
// Score like a rhythm game: a note is HIT if the detector reports that exact note
// within 150 ms after its onset. Extra = detections that matched no expected note.
function melodyTest(label, notesPerSec, opts = {}) {
  const N = 80, dur = 1 / notesPerSec, notes = [];
  let prev = 60;
  for (let i = 0; i < N; i++) {
    let m = rnd() < 0.15 ? prev : 48 + Math.floor(rnd() * 37); // C3..C6, 15% repeated notes
    notes.push(m); prev = m;
  }
  const sig = new Float32Array(Math.round(SR * (0.3 + N * dur + 0.5)));
  notes.forEach((m, i) => {
    const s = Math.round((0.3 + i * dur) * SR);
    const e = opts.pedal ? sig.length : Math.round(s + dur * SR * 0.95); // key released just before next note
    addNote(sig, m, s, e, { amp: 0.2 + rnd() * 0.15 });
  });
  addNoise(sig, opts.snr ?? 25, 0.1);
  const ev = run(sig);
  let hit = 0; const used = new Set(); const lat = [];
  notes.forEach((m, i) => {
    const on = 0.3 + i * dur;
    const j = ev.findIndex((e, k) => !used.has(k) && e.midi === m && e.t >= on && e.t <= on + 0.15);
    if (j >= 0) { hit++; used.add(j); lat.push((ev[j].t - on) * 1000); }
  });
  lat.sort((a, b) => a - b);
  const extra = ev.length - used.size;
  console.log(label.padEnd(44), `${(hit / N * 100).toFixed(1)}% hit`.padStart(10), `  extra ${extra}`.padEnd(10), ` median latency ${lat.length ? lat[lat.length >> 1].toFixed(0) : '-'} ms`);
}
console.log('\nTEST 2: rhythm-game melodies, 80 random notes C3..C6 (incl. repeated notes)');
melodyTest('Slow (1 note/s, beginner level)', 1);
melodyTest('Medium (2 notes/s = quarters @120bpm)', 2);
melodyTest('Fast (4 notes/s = eighths @120bpm)', 4);
melodyTest('Very fast (8 notes/s = 16ths @120bpm)', 8);
melodyTest('Medium, sustain pedal held (notes overlap)', 2, { pedal: true });

// ---------- Test 3: chord (known limitation) ----------
const chord = new Float32Array(SR * 0.6);
[60, 64, 67].forEach(m => addNote(chord, m, 0.1 * SR, chord.length));
const ce = run(chord);
console.log('\nTEST 3: C major chord C4+E4+G4 ->', ce.map(e => P.midiToName(e.midi)).join(', ') || 'nothing', '(monophonic detector: reports at most one note)');

// ---------- Test 4: CPU cost per frame ----------
const buf = new Float32Array(FRAME); addNote(buf, 40, 0, FRAME);
const t0 = performance.now(); for (let i = 0; i < 500; i++) P.yin(buf, SR);
const ms = (performance.now() - t0) / 500;
console.log(`\nTEST 4: CPU ${ms.toFixed(2)} ms per frame on this PC (budget ${(HOP / SR * 1000).toFixed(1)} ms) -> ${(ms / (HOP / SR * 1000) * 100).toFixed(0)}% of real time`);
