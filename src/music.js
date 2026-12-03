// Pitch helpers. MIDI note numbers: 60 = middle C (C4).
export const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const WHITE_SEMIS = [0, 2, 4, 5, 7, 9, 11];

export const noteName = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);
export const isBlack = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
/** Diatonic index (white-key steps); C4 = 28. */
export const dia = m => (Math.floor(m / 12) - 1) * 7 + LETTER[m % 12];
export function fromName(s) {
  const r = /^([A-G]#?)(-?\d)$/.exec(s);
  if (!r) throw new Error('bad note ' + s);
  return (Number(r[2]) + 1) * 12 + NAMES.indexOf(r[1]);
}
/** Move a natural note by a number of white-key steps. */
export function stepWhite(m, steps) {
  const d = dia(m) + steps, oct = Math.floor(d / 7), l = ((d % 7) + 7) % 7;
  return (oct + 1) * 12 + WHITE_SEMIS[l];
}
/** Staff position: 0 = bottom line, 1 = first space, ... 8 = top line. */
const BOTTOM = { treble: dia(64), bass: dia(43) };
export const staffPos = (m, clef) => dia(m) - BOTTOM[clef];
/** Clef that a sounding note is drawn in, for a grand staff. */
export const defaultClef = m => (m >= 60 ? 'treble' : 'bass');
/** Key used to store per-note statistics, e.g. "treble:C4". */
export const itemKey = (midi, clef) => `${clef}:${noteName(midi)}`;
