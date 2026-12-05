// Help that makes the first steps possible without turning the game into "follow the lights":
// - ghosts: what you play is always shown on the staff (after you play it)
// - key hints: the starting note during the count-in, and brand-new notes until you have met them a few times
import { itemKey } from './music.js';

export const NEW_NOTE_SEEN = 8;   // a note counts as "brand new" until you have played it this many times

/** Tracks the keys being held, for drawing see-through "ghost" notes. */
export function ghostTracker(input) {
  const ghosts = new Map();
  const off = input.on(e => {
    if (e.type === 'on') ghosts.set(e.midi, { midi: e.midi, at: performance.now(), up: 0 });
    else if (e.type === 'off') { const g = ghosts.get(e.midi); if (g) g.up = performance.now(); }
  });
  return {
    list(now = performance.now()) {
      for (const [m, g] of ghosts) if (g.up && now - g.up > 300) ghosts.delete(m);
      return [...ghosts.values()];
    },
    dispose: off,
  };
}

export const isNewNote = (store, midi, clef) => store.note(itemKey(midi, clef)).seen < NEW_NOTE_SEEN;

/** Keyboard hints for a run or practice. next = the note to play next ({midi, clef}) or null. */
export function keyHints({ ch, store, countIn, first, next, key = null }) {
  const S = store.state.settings, h = {};
  if (!S.keyHints || ch.mode === 'rhythm') return h;
  if (countIn) {
    if (!first || (!ch.song && store.chapter(ch.id).done)) return h;
    // the hand position (only the staff/hand you start with), and the starting key
    const items = ch.variants?.find(v => v.key === key)?.items ?? ch.items;   // a chapter in two keys: this piece's notes
    items.filter(it => it.clef === first.clef).forEach(it => (h[it.midi] = 'area'));
    h[first.midi] = 'start';
    return h;
  }
  if (next && isNewNote(store, next.midi, next.clef)) h[next.midi] = 'new';
  return h;
}

/** Only touch the DOM when the hints actually change. */
export function hintUpdater(kb) {
  let last = '';
  return hints => { const k = JSON.stringify(hints); if (k !== last) { last = k; kb.hint(hints); } };
}
