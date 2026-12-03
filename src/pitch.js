// YIN pitch detection (same algorithm as the tested prototype in prototype/pitch.cjs).
export function yin(buf, sr, { threshold = 0.15, minFreq = 55, maxFreq = 2200 } = {}) {
  const W = buf.length >> 1;
  const maxTau = Math.min(W - 2, Math.floor(sr / minFreq)), minTau = Math.max(2, Math.floor(sr / maxFreq));
  const d = new Float32Array(maxTau + 2);
  for (let tau = 1; tau <= maxTau + 1; tau++) { let s = 0; for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; } d[tau] = s; }
  let run = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) { run += d[tau]; d[tau] = run ? (d[tau] * tau) / run : 1; }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) if (d[t] < threshold) { while (t + 1 <= maxTau && d[t + 1] < d[t]) t++; tau = t; break; }
  if (tau < 0) return null;
  const a = d[tau - 1], b = d[tau], c = d[tau + 1], den = a - 2 * b + c;
  return { freq: sr / (tau + (den ? (0.5 * (a - c)) / den : 0)), conf: 1 - b };
}
export const freqToMidi = f => Math.round(69 + 12 * Math.log2(f / 440));
