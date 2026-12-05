// Your own instrument samples: import from files (including FL Studio's Ogg-in-WAV format),
// work out which note each file plays, and keep them in this browser (IndexedDB). Never uploaded.
import { yin, freqToMidi } from './pitch.js';
import { fromName } from './music.js';

const AUDIO_EXT = /\.(wav|ogg|oga|mp3|flac|m4a|aiff?)$/i;
const MAX_SECONDS = 6;      // samples are trimmed (with a fade) to save memory
const MAX_SAMPLES = 32;     // more than this: keep every 3rd semitone, the sampler fills the gaps

// ---------- tiny IndexedDB wrapper (your samples and your MIDI files: kept in this browser only) ----------
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('noteReader', 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('samples')) r.result.createObjectStore('samples', { keyPath: 'name' });
      if (!r.result.objectStoreNames.contains('midi')) r.result.createObjectStore('midi', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn, store = 'samples') {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result); t.onerror = () => rej(t.error);
  });
}
// MIDI files: {id, name, bytes (ArrayBuffer), opts (import settings), added}
export const listMidi = () => tx('readonly', s => s.getAll(), 'midi');
export const getMidi = id => tx('readonly', s => s.get(id), 'midi');
export const saveMidi = rec => tx('readwrite', s => s.put(rec), 'midi');
export const deleteMidi = id => tx('readwrite', s => s.delete(id), 'midi');
export const listSets = () => tx('readonly', s => s.getAllKeys());
export const deleteSet = name => tx('readwrite', s => s.delete(name));
const saveSet = set => tx('readwrite', s => s.put(set));
const getSet = name => tx('readonly', s => s.get(name));

// ---------- decoding ----------
const decoder = () => new OfflineAudioContext(2, 44100, 44100);
async function decode(bytes) {
  try { return { buffer: await decoder().decodeAudioData(bytes.slice(0)), bytes }; }
  catch {
    // FL Studio stores Ogg Vorbis inside a .wav wrapper: find the Ogg stream and decode that
    const u8 = new Uint8Array(bytes);
    for (let i = 0; i < Math.min(u8.length - 4, 4096); i++) {
      if (u8[i] === 0x4f && u8[i + 1] === 0x67 && u8[i + 2] === 0x67 && u8[i + 3] === 0x53) {
        const ogg = bytes.slice(i);
        return { buffer: await decoder().decodeAudioData(ogg.slice(0)), bytes: ogg };
      }
    }
    throw new Error('cannot decode');
  }
}
function mono(buffer, start, len) {
  const out = new Float32Array(len);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) out[i] += (d[start + i] || 0) / buffer.numberOfChannels;
  }
  return out;
}
function detectMidi(buffer) {
  const sr = buffer.sampleRate, len = 8192;
  for (const at of [0.15, 0.4, 0.8]) {
    const start = Math.round(sr * at);
    if (start + len > buffer.length) break;
    const p = yin(mono(buffer, start, len), sr, { minFreq: 26, maxFreq: 4300 });
    if (p && p.conf > 0.8) return freqToMidi(p.freq);
  }
  return null;
}
function nameMidi(fileName) {
  const base = fileName.replace(AUDIO_EXT, '');
  const r = /(?:^|[^A-Za-z])([A-G])(#|b|s|sharp)?(-?\d)(?!\d)/.exec(base);
  if (!r) return null;
  let m = fromName(r[1] + r[3]);
  if (r[2] === '#' || r[2] === 's' || r[2] === 'sharp') m++; else if (r[2] === 'b') m--;
  return m;
}
const trailingNumber = n => { const r = /(\d+)\D*$/.exec(n.replace(AUDIO_EXT, '')); return r ? Number(r[1]) : null; };

/**
 * Import audio files as a named sample set. onProgress(done, total).
 * Returns {name, count, low, high, skipped}.
 */
export async function importSamples(files, name, onProgress = () => {}) {
  const list = [...files].filter(f => AUDIO_EXT.test(f.name));
  if (!list.length) throw new Error('No audio files found (wav, ogg, mp3, flac).');
  const items = [];
  for (let i = 0; i < list.length; i++) {
    onProgress(i, list.length);
    try {
      const { buffer, bytes } = await decode(await list[i].arrayBuffer());
      items.push({ file: list[i].name, bytes, named: nameMidi(list[i].name), num: trailingNumber(list[i].name), detected: detectMidi(buffer) });
    } catch { /* not audio we can read: skipped */ }
  }
  onProgress(list.length, list.length);
  // numbered files ("Close Grand 40"): if most detections agree on note = number + offset, use that for all
  const offsets = {};
  items.forEach(it => { if (it.num != null && it.detected != null) offsets[it.detected - it.num] = (offsets[it.detected - it.num] || 0) + 1; });
  const [bestOff, votes] = Object.entries(offsets).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const withNum = items.filter(it => it.num != null && it.detected != null).length;
  const useOffset = bestOff != null && votes >= 3 && votes >= withNum * 0.6;
  items.forEach(it => { it.midi = it.named ?? (useOffset && it.num != null ? it.num + Number(bestOff) : it.detected); });
  let usable = items.filter(it => it.midi != null && it.midi >= 12 && it.midi <= 120);
  // one sample per note; thin out big sets
  const byMidi = new Map(); usable.forEach(it => { if (!byMidi.has(it.midi)) byMidi.set(it.midi, it); });
  usable = [...byMidi.values()].sort((a, b) => a.midi - b.midi);
  if (usable.length > MAX_SAMPLES) { const lo = usable[0].midi; usable = usable.filter((it, i) => (it.midi - lo) % 3 === 0 || i === usable.length - 1); }
  if (!usable.length) throw new Error('Could not work out the pitch of any of these files.');
  await saveSet({ name, entries: usable.map(it => ({ midi: it.midi, bytes: it.bytes })) });
  return { name, count: usable.length, low: usable[0].midi, high: usable.at(-1).midi, skipped: list.length - items.length };
}

/** Load a stored set and decode it for playback: {name, samples:[{midi, buffer}], gain}. */
export async function loadSet(ctx, name) {
  const set = await getSet(name);
  if (!set) return null;
  const samples = [];
  let peak = 0;
  for (const e of set.entries) {
    const full = await ctx.decodeAudioData(e.bytes.slice(0));
    const buffer = trim(ctx, full);
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < Math.min(d.length, buffer.sampleRate); i++) peak = Math.max(peak, Math.abs(d[i])); }
    samples.push({ midi: e.midi, buffer });
  }
  return { name, samples, gain: peak > 0 ? Math.min(4, 0.8 / peak) : 1 };
}
/** Cut silence at the start (it would delay every note) and limit the length, with short fades so nothing clicks. */
export function onsetIndex(channels, sampleRate) {
  let peak = 0;
  for (const d of channels) for (let i = 0; i < Math.min(d.length, sampleRate); i++) peak = Math.max(peak, Math.abs(d[i]));
  if (!peak) return 0;
  let first = channels[0].length;
  for (const d of channels) for (let i = 0; i < first; i++) if (Math.abs(d[i]) > peak * 0.01) { first = i; break; }
  return Math.max(0, first - Math.round(0.001 * sampleRate));   // keep 1 ms before the attack
}
function trim(ctx, buf) {
  const chans = [...Array(buf.numberOfChannels).keys()].map(c => buf.getChannelData(c));
  const start = onsetIndex(chans, buf.sampleRate);
  const len = Math.min(buf.length - start, Math.round(MAX_SECONDS * buf.sampleRate));
  if (start === 0 && len === buf.length) return buf;
  const out = ctx.createBuffer(buf.numberOfChannels, len, buf.sampleRate);
  const fadeIn = Math.min(len, Math.round(0.001 * buf.sampleRate)), fadeOut = Math.min(len, Math.round(0.3 * buf.sampleRate));
  chans.forEach((src, c) => {
    const dst = out.getChannelData(c);
    dst.set(src.subarray(start, start + len));
    if (start > 0) for (let i = 0; i < fadeIn; i++) dst[i] *= i / fadeIn;   // fade in from the cut
    if (len < buf.length - start) for (let i = 0; i < fadeOut; i++) dst[len - fadeOut + i] *= 1 - i / fadeOut;   // fade out: no click
  });
  return out;
}
