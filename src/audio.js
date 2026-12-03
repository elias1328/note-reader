// Audio: metronome, instruments (built-in synths or your own samples) and a voice manager.
// Click-free by design: every volume change is a ramp, releases continue from the current level,
// and a limiter on the output prevents clipping when many notes ring together.
import { makeVoice, INSTRUMENTS } from './instruments.js';

export class Audio {
  constructor() { this.ctx = null; this.instrument = 'soft-piano'; this.sampleSet = null; this.voices = new Map(); this.pedal = false; this.volume = 0.8; }

  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -8; limiter.knee.value = 6; limiter.ratio.value = 12;
      limiter.attack.value = 0.002; limiter.release.value = 0.15;
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
      this.master.connect(limiter); limiter.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  /** id: a built-in instrument id, or 'samples' together with a decoded sample set. */
  setInstrument(id, sampleSet = null) { this.instrument = id; this.sampleSet = sampleSet; }
  get instrumentName() { return this.instrument === 'samples' ? (this.sampleSet?.name ?? 'Samples') : INSTRUMENTS[this.instrument]?.name; }

  /** Convert a performance.now() time (when it should be HEARD) to AudioContext time. */
  perfToCtx(perfMs) {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.performanceTime) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
    return this.ctx.currentTime + (perfMs - performance.now()) / 1000 - (this.ctx.outputLatency || 0);
  }
  /** A bus is a volume node for one run, so all of its scheduled sounds can be stopped at once. */
  newBus() { const g = this.ctx.createGain(); g.connect(this.master); return g; }
  stopBus(bus) {
    try { const t = this.ctx.currentTime; bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + 0.05); setTimeout(() => bus.disconnect(), 200); } catch { /* already stopped */ }
  }

  /** Woodblock-like click; accent = beat 1. */
  click(perfMs, accent = false, bus = null) {
    this.ensure(); bus ??= this.master;
    const t = Math.max(this.ctx.currentTime, this.perfToCtx(perfMs));
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = accent ? 1760 : 1180;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.33, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.08);
  }

  /** Play a note with the current instrument. Returns a release function. */
  note(midi, { velocity = 90, when = null, gain = 1, bus = null, dur = null } = {}) {
    this.ensure(); bus ??= this.master;
    const v = makeVoice(this.ctx, this.instrument, this.sampleSet, midi, velocity / 127 * gain, when ?? this.ctx.currentTime, bus);
    if (dur != null) v.release((when ?? this.ctx.currentTime) + dur);
    return () => v.release();
  }

  // ---- live keys from the player: one voice per key, re-striking a key fades the old voice ----
  keyDown(midi, velocity, bus = null) {
    this.ensure(); bus ??= this.master;
    this.voices.get(midi)?.voice.release(undefined, 0.03);
    const voice = makeVoice(this.ctx, this.instrument, this.sampleSet, midi, velocity / 127, this.ctx.currentTime, bus);
    this.voices.set(midi, { voice, held: true });
  }
  keyUp(midi) {
    const v = this.voices.get(midi);
    if (!v) return;
    v.held = false;
    if (!this.pedal) { v.voice.release(); this.voices.delete(midi); }
  }
  setPedal(down) {
    this.pedal = down;
    if (!down) for (const [m, v] of this.voices) if (!v.held) { v.voice.release(); this.voices.delete(m); }
  }
  allOff() { for (const v of this.voices.values()) v.voice.release(); this.voices.clear(); this.pedal = false; }
}
