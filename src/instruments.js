// Instruments: built-in synths and a sampler for your own samples.
// Every voice goes through one envelope gain whose changes are always ramps (no clicks).

export const INSTRUMENTS = {
  'soft-piano': { name: 'Soft piano (built-in)', release: 0.09 },
  'electric-piano': { name: 'Electric piano (built-in)', release: 0.12 },
  organ: { name: 'Organ (built-in)', release: 0.05 },
  pure: { name: 'Pure tone (built-in)', release: 0.05 },
};
const SAMPLE_RELEASE = 0.18;

const freq = m => 440 * 2 ** ((m - 69) / 12);

/** Creates and starts a voice. Returns {release(at?, timeConstant?)}. */
export function makeVoice(ctx, id, sampleSet, midi, level, t, bus) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.connect(bus);
  const sources = [];
  let rel;
  if (id === 'samples' && sampleSet?.samples?.length) {
    rel = SAMPLE_RELEASE;
    const s = nearest(sampleSet.samples, midi);
    const src = ctx.createBufferSource();
    src.buffer = s.buffer; src.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    src.connect(env); src.start(t); sources.push(src);
    const peak = 0.9 * level ** 1.4 * (sampleSet.gain ?? 1);
    env.gain.linearRampToValueAtTime(peak, t + 0.003);
    src.onended = () => env.disconnect();
  } else {
    const inst = INSTRUMENTS[id] ?? INSTRUMENTS['soft-piano'];
    rel = inst.release;
    const f = freq(midi);
    const osc = (type, fr, gain, dest = env) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = fr; g.gain.value = gain;
      o.connect(g); g.connect(dest); o.start(t); sources.push(o); return { o, g };
    };
    const peak = 0.3 * level;
    if (id === 'electric-piano') {
      // simple FM: a modulator whose depth decays gives the bell-like attack
      const car = osc('sine', f, 1);
      const mod = ctx.createOscillator(), depth = ctx.createGain();
      mod.frequency.value = f; depth.gain.setValueAtTime(f * 2.2 * level, t); depth.gain.exponentialRampToValueAtTime(f * 0.15 + 1, t + 1.2);
      mod.connect(depth); depth.connect(car.o.frequency); mod.start(t); sources.push(mod);
      osc('sine', f * 14, 0.04 * level);
      env.gain.linearRampToValueAtTime(peak, t + 0.004);
      env.gain.setTargetAtTime(peak * 0.15, t + 0.004, 1.4);
    } else if (id === 'organ') {
      [[1, 0.6], [2, 0.35], [3, 0.2], [4, 0.15], [8, 0.06]].forEach(([h, a]) => f * h < 12000 && osc('sine', f * h, a));
      env.gain.linearRampToValueAtTime(peak * 0.7, t + 0.012);
    } else if (id === 'pure') {
      osc('sine', f, 1);
      env.gain.linearRampToValueAtTime(peak, t + 0.006);
      env.gain.setTargetAtTime(peak * 0.4, t + 0.006, 2.5);
    } else {
      // soft piano: triangle + a few sine partials through a low-pass, with a piano-like decay
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 6); lp.connect(env);
      [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]].forEach(([h, type, a]) => osc(type, f * h, a, lp));
      env.gain.linearRampToValueAtTime(peak, t + 0.005);
      env.gain.setTargetAtTime(peak * 0.3, t + 0.005, 0.35);
      env.gain.setTargetAtTime(0, t + 0.8, 1.6);
    }
  }
  let released = false;
  return {
    release(at = ctx.currentTime, tc = rel) {
      if (released) return; released = true;
      const r = Math.max(at, ctx.currentTime);
      const g = env.gain;
      // continue from the current level instead of jumping (the jump was the click)
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(r); else { g.cancelScheduledValues(r); g.setValueAtTime(g.value, r); }
      g.setTargetAtTime(0, r, tc);
      const end = r + tc * 8;
      sources.forEach(s => { try { s.stop(end); } catch { /* already stopped */ } });
      setTimeout(() => { try { env.disconnect(); } catch { /* gone */ } }, (end - ctx.currentTime) * 1000 + 100);
    },
  };
}

function nearest(samples, midi) {
  let best = samples[0];
  for (const s of samples) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
  return best;
}
