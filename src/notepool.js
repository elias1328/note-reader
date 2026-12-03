// Notes you can pick for the endless Note drill. A note unlocks when you have done the lesson
// of the first chapter that teaches it, so you never drill a note nobody explained to you.
import { CHAPTERS } from './chapters.js';
import { itemKey, noteName } from './music.js';

/** [{key, midi, clef, name, chapter, unlocked}] in reading order: treble low to high, then bass low to high. */
export function notePool(store) {
  const seen = new Map();
  for (const ch of CHAPTERS) {
    if (!ch.items) continue;
    const st = store.chapter(ch.id), open = !!(st.lessonDone || st.done);
    for (const it of ch.items) {
      const key = itemKey(it.midi, it.clef);
      if (!seen.has(key)) seen.set(key, { key, midi: it.midi, clef: it.clef, name: noteName(it.midi), chapter: ch.id, unlocked: false });
      if (open) seen.get(key).unlocked = true;
    }
  }
  const clefOrder = { treble: 0, bass: 1 };
  return [...seen.values()].sort((a, b) => clefOrder[a.clef] - clefOrder[b.clef] || a.midi - b.midi);
}

/** Staff to show a set of notes on: one clef, or the grand staff if both. */
export function staffFor(items) {
  const clefs = new Set(items.map(i => i.clef));
  return clefs.size === 1 ? [...clefs][0] : 'grand';
}
