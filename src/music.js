// Pitch helpers. MIDI note numbers: 60 = middle C (C4).
export const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const WHITE_SEMIS = [0, 2, 4, 5, 7, 9, 11];

export const noteName = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);
export const isBlack = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
/** Diatonic index (white-key steps); C4 = 28. */
export const dia = m => (Math.floor(m / 12) - 1) * 7 + LETTER[m % 12];
export function fromName(s) { return parseNote(s).midi; }

// ---------- spelling: the same key can be written two ways (A♯ or B♭), and that decides its line or space ----------
const LETTERS = 'CDEFGAB', LETTER_SEMI = [0, 2, 4, 5, 7, 9, 11];
/** "Bb4", "F#5", "C4", "En4" (n = natural, written) -> {midi, dia (letter step, C4 = 28), alter (-1, 0, 1)} */
export function parseNote(s) {
  const r = /^([A-G])(#|b|n)?(-?\d)$/.exec(s);
  if (!r) throw new Error('bad note ' + s);
  const l = LETTERS.indexOf(r[1]), oct = Number(r[3]), alter = r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0;
  return { midi: (oct + 1) * 12 + LETTER_SEMI[l] + alter, dia: oct * 7 + l, alter };
}
/** Default spelling of a key: sharps, or flats in flat keys (fifths < 0). */
export function spell(midi, fifths = 0) {
  if (!isBlack(midi)) return { dia: dia(midi), alter: 0 };
  return fifths < 0 ? { dia: dia(midi + 1), alter: -1 } : { dia: dia(midi - 1), alter: 1 };
}
/** Written name of a spelled note, e.g. "B♭4". */
export const spelledName = (d, alter) => LETTERS[((d % 7) + 7) % 7] + (alter > 0 ? '♯' : alter < 0 ? '♭' : '') + Math.floor(d / 7);
/** Key signatures: number of sharps (positive) or flats (negative). */
export const KEYS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5,
  Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, Dm: -1, Gm: -2, Cm: -3, Fm: -4 };
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];   // F C G D A E B / B E A D G C F as letter indexes
/** How the key signature alters a letter (0..6). */
export function keyAlter(letter, fifths) {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(letter) ? 1 : 0;
  if (fifths < 0) return FLAT_ORDER.slice(0, -fifths).includes(letter) ? -1 : 0;
  return 0;
}
/** Letters of the key signature in the order they are written. */
export const keySigLetters = fifths => (fifths > 0 ? SHARP_ORDER.slice(0, fifths) : FLAT_ORDER.slice(0, -fifths));
export const letterOf = d => ((d % 7) + 7) % 7;

/** Move a natural note by a number of white-key steps. */
export function stepWhite(m, steps) {
  const d = dia(m) + steps, oct = Math.floor(d / 7), l = ((d % 7) + 7) % 7;
  return (oct + 1) * 12 + WHITE_SEMIS[l];
}
/** Staff position: 0 = bottom line, 1 = first space, ... 8 = top line. */
const BOTTOM = { treble: dia(64), bass: dia(43) };
export const staffPos = (m, clef) => dia(m) - BOTTOM[clef];
/** Staff position of a spelled note (its letter step). */
export const posOfDia = (d, clef) => d - BOTTOM[clef];
/** Clef that a sounding note is drawn in, for a grand staff. */
export const defaultClef = m => (m >= 60 ? 'treble' : 'bass');
/** Key used to store per-note statistics, e.g. "treble:C4". */
export const itemKey = (midi, clef) => `${clef}:${noteName(midi)}`;
