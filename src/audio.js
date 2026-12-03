// Metronome clicks and a simple piano-like synth, scheduled on the AudioContext clock.
export class Audio {
  constructor() { this.ctx = null; }
  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  /** Convert a performance.now() time (when it should be HEARD) to AudioContext time. */
  perfToCtx(perfMs) {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.performanceTime) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
    return this.ctx.currentTime + (perfMs - performance.now()) / 1000 - (this.ctx.outputLatency || 0);
  }
  /** A bus is a volume node for one run, so all of its scheduled sounds can be stopped at once. */
  newBus() { const g = this.ctx.createGain(); g.connect(this.master); return g; }
  stopBus(bus) { try { bus.gain.setValueAtTime(0, this.ctx.currentTime); bus.disconnect(); } catch { /* already stopped */ } }

  /** Woodblock-like click; accent = beat 1. */
  click(perfMs, accent = false, bus = this.master) {
    const t = Math.max(this.ctx.currentTime, this.perfToCtx(perfMs));
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = accent ? 1760 : 1180;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.6 : 0.4, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.08);
  }

  /** Short piano-like tone. Returns a stop function (for key release). */
  note(midi, { velocity = 90, when = null, gain = 1, bus = this.master, dur = 1.6 } = {}) {
    const ctx = this.ctx, t = when ?? ctx.currentTime;
    const f = 440 * 2 ** ((midi - 69) / 12), level = (velocity / 127) * 0.35 * gain;
    const out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 6);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(level, t + 0.005);
    out.gain.exponentialRampToValueAtTime(level * 0.35, t + 0.4); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const parts = [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]].map(([h, type, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f * h; g.gain.value = a; o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.05);
      return o;
    });
    lp.connect(out); out.connect(bus);
    return () => {
      const n = ctx.currentTime;
      try { out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0.0001, n, 0.06); parts.forEach(o => o.stop(n + 0.4)); } catch { /* already ended */ }
    };
  }
}
