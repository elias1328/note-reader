// Curriculum: one small new thing per chapter, treble before bass.
// Every chapter: 1. Lesson  2. Practice (the music waits for you)  3. Play (scored, in time).
// Rhythm cells are one 4/4 bar each, in beats; a negative number is a rest.
import { fromName, parseNote } from './music.js';

// a black key keeps the spelling it is taught with (F♯4 or B♭4), so it is written that way
// 'G#4>' marks a leading note (the raised 7th of a minor key): melodies resolve it up to home
const item = (clef, name) => {
  const lead = name.endsWith('>'), p = parseNote(name.replace('>', ''));
  return { clef, midi: p.midi, ...(p.alter ? { spell: p.dia, alter: p.alter } : {}), ...(lead ? { lead: true } : {}) };
};
const T = n => item('treble', n), B = n => item('bass', n);

const EASY = [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [2, -2], [1, 1, -2], [1, 1, 1, -1]];
const CADENCE = [[4], [2, 2], [2, -2]];
const OCTAVE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
// eighths: in pairs on the beat (count "1 and"), now and then an eighth rest on the "and"
const EIGHTHS = [[1, 1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1, 1], [1, 1, 1, 0.5, 0.5],
  [2, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [1, 1, 2], [1, 0.5, -0.5, 2], [0.5, 0.5, 1, 0.5, 0.5, 1]];

/**
 * A chapter in two keys: each piece is in one of them (its own notes, key signature and home);
 * the chapter's items are all the notes of both, for stats and the note drill.
 */
function twoKeys(...keys) {
  const variants = keys.map(k => ({ key: k.key, ...(k.name ? { keyName: k.name } : {}), items: [...k.treble.map(T), ...k.bass.map(B)], home: { treble: fromName(k.home[0]), bass: fromName(k.home[1]) } }));
  const items = [];
  for (const v of variants) for (const it of v.items) if (!items.some(u => u.midi === it.midi && u.clef === it.clef)) items.push(it);
  items.sort((a, b) => (a.clef === b.clef ? a.midi - b.midi : a.clef === 'treble' ? -1 : 1));
  return { variants, items, key: variants[0].key, home: variants[0].home };
}

// keys for chapters 30 and 32: treble and bass notes (a '>' marks a minor key's raised 7th) and the home notes
const KEYSPEC = {
  G: { key: 1, treble: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'], bass: ['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F#3', 'G3'], home: ['G4', 'G2'] },
  F: { key: -1, treble: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5'], bass: ['F2', 'G2', 'A2', 'Bb2', 'C3', 'D3', 'E3', 'F3'], home: ['F4', 'F2'] },
  D: { key: 2, treble: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5'], bass: ['A2', 'B2', 'C#3', 'D3', 'E3', 'F#3', 'G3', 'A3'], home: ['D4', 'D3'] },
  Bb: { key: -2, treble: ['D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'], bass: ['Bb2', 'C3', 'D3', 'Eb3', 'F3', 'G3', 'A3', 'Bb3'], home: ['Bb4', 'Bb2'] },
  A: { key: 3, treble: ['E4', 'F#4', 'G#4', 'A4', 'B4', 'C#5', 'D5', 'E5'], bass: ['A2', 'B2', 'C#3', 'D3', 'E3', 'F#3', 'G#3', 'A3'], home: ['A4', 'A2'] },
  E: { key: 4, treble: ['E4', 'F#4', 'G#4', 'A4', 'B4', 'C#5', 'D#5', 'E5'], bass: ['E2', 'F#2', 'G#2', 'A2', 'B2', 'C#3', 'D#3', 'E3'], home: ['E4', 'E2'] },
  Eb: { key: -3, treble: ['Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5', 'D5', 'Eb5'], bass: ['Eb2', 'F2', 'G2', 'Ab2', 'Bb2', 'C3', 'D3', 'Eb3'], home: ['Eb4', 'Eb2'] },
  Ab: { key: -4, treble: ['Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5', 'Db5', 'Eb5'], bass: ['Ab2', 'Bb2', 'C3', 'Db3', 'Eb3', 'F3', 'G3', 'Ab3'], home: ['Ab4', 'Ab2'] },
  Am: { key: 0, treble: ['E4', 'F4', 'G#4>', 'A4', 'B4', 'C5', 'D5', 'E5'], bass: ['A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G#3>', 'A3'], home: ['A4', 'A2'] },
  Em: { key: 1, treble: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D#5>', 'E5'], bass: ['E2', 'F#2', 'G2', 'A2', 'B2', 'C3', 'D#3>', 'E3'], home: ['E4', 'E2'] },
  Dm: { key: -1, treble: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C#5>', 'D5'], bass: ['A2', 'Bb2', 'C#3>', 'D3', 'E3', 'F3', 'G3', 'A3'], home: ['D4', 'D3'] },
  Bm: { key: 2, treble: ['D4', 'E4', 'F#4', 'G4', 'A4', 'A#4>', 'B4', 'C#5', 'D5'], bass: ['B2', 'C#3', 'D3', 'E3', 'F#3', 'G3', 'A#3>', 'B3'], home: ['B4', 'B2'] },
  'F#m': { key: 3, treble: ['C#4', 'D4', 'E#4>', 'F#4', 'G#4', 'A4', 'B4', 'C#5'], bass: ['F#2', 'G#2', 'A2', 'B2', 'C#3', 'D3', 'E#3>', 'F#3'], home: ['F#4', 'F#2'] },
  Cm: { key: -3, treble: ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'B4>', 'C5'], bass: ['G2', 'Ab2', 'B2>', 'C3', 'D3', 'Eb3', 'F3', 'G3'], home: ['C5', 'C3'] },
  Gm: { key: -2, treble: ['D4', 'Eb4', 'F#4>', 'G4', 'A4', 'Bb4', 'C5', 'D5'], bass: ['G2', 'A2', 'Bb2', 'C3', 'D3', 'Eb3', 'F#3>', 'G3'], home: ['G4', 'G2'] },
};
const inKeys = (...names) => twoKeys(...names.map(n => ({ ...KEYSPEC[n], name: n })));

// harmony chapters (24-27): the melody in C major over the left hand's chords (F2 to B3)
const HARMONY_ITEMS = [...['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5'].map(T), ...['F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3'].map(B)];

export const CURRICULUM_VERSION = 2;

export const CHAPTERS = [
  {
    id: 0, name: 'Pulse', mode: 'rhythm', staff: 'rhythm', tempos: [60, 70, 80], bars: 8,
    goal: 'Read note lengths and keep a steady beat. Any key counts, so only the rhythm matters.',
    cells: [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [1, -1, 1, 1], [2, -2], [-1, 1, 2], [1, 1, -2], [2, 1, -1], [-2, 2], [1, 1, 1, -1]],
    cadences: CADENCE, practice: false, rhythmOnly: true,
  },
  {
    id: 1, name: 'Middle C', mode: 'melody', staff: 'treble', tempos: [60, 70, 80], bars: 8, hand: 'right',
    goal: 'Your first note: middle C, played with your right thumb. Read its rhythm too.',
    items: [T('C4')], newNotes: ['C4'], maxLeap: 0, cells: EASY, cadences: CADENCE,
  },
  {
    id: 2, name: 'C D E', mode: 'melody', staff: 'treble', tempos: [60, 70, 80], bars: 8, hand: 'right',
    goal: 'Add D and E. Move step by step: thumb, finger 2, finger 3.',
    items: ['C4', 'D4', 'E4'].map(T), newNotes: ['D4', 'E4'], maxLeap: 1, cells: EASY, cadences: CADENCE,
  },
  {
    id: 3, name: 'C to G', mode: 'melody', staff: 'treble', tempos: [60, 70, 80], bars: 8, hand: 'right',
    goal: 'Add F and G: one finger on each key from C to G (the "C position").',
    items: ['C4', 'D4', 'E4', 'F4', 'G4'].map(T), newNotes: ['F4', 'G4'], maxLeap: 1, cells: EASY, cadences: CADENCE,
  },
  {
    id: 4, name: 'Up to high C', mode: 'melody', staff: 'treble', tempos: [60, 70, 80], bars: 8, hand: 'right',
    goal: 'A, B and the C above: the whole octave. Notes can now skip (jump over one key).',
    items: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].map(T), newNotes: ['A4', 'B4', 'C5'], maxLeap: 2, cells: EASY, cadences: CADENCE,
  },
  {
    id: 5, name: 'Bass clef: C D E', mode: 'melody', staff: 'bass', tempos: [60, 70, 80], bars: 8, hand: 'left',
    goal: 'The bass clef for your left hand: low C, D and E.',
    items: ['C3', 'D3', 'E3'].map(B), newNotes: ['C3', 'D3', 'E3'], maxLeap: 1, cells: EASY, cadences: CADENCE,
  },
  {
    id: 6, name: 'Bass C to G', mode: 'melody', staff: 'bass', tempos: [60, 70, 80], bars: 8, hand: 'left',
    goal: 'Add F and G in the bass clef. F is the line between the two dots of the clef.',
    items: ['C3', 'D3', 'E3', 'F3', 'G3'].map(B), newNotes: ['F3', 'G3'], maxLeap: 1, cells: EASY, cadences: CADENCE,
  },
  {
    id: 7, name: 'Both staves', mode: 'alternate', staff: 'grand', tempos: [60, 70, 80], bars: 8, hand: 'both',
    goal: 'The melody passes between your hands: right hand on the top staff, left hand on the bottom staff.',
    items: [...['C4', 'D4', 'E4', 'F4', 'G4'].map(T), ...['C3', 'D3', 'E3', 'F3', 'G3'].map(B)], newNotes: [], maxLeap: 1, cells: EASY, cadences: CADENCE,
  },
  {
    id: 8, name: 'Landmarks', mode: 'landmarks', staff: 'grand', tempos: [50, 60, 70], bars: 12, hand: 'both',
    goal: 'Recognise the landmark notes instantly, one per beat, on both staves. Other notes are read as steps from them.',
    items: [B('C3'), B('F3'), T('C4'), B('C4'), T('G4'), T('C5')], newNotes: ['C4'], cells: [[1, 1, 1, 1]], cadences: [[4]],
  },
  {
    id: 9, name: 'Eighth notes', mode: 'melody', staff: 'treble', tempos: [50, 60, 70], bars: 8, hand: 'right',
    goal: 'Two notes in one beat: count "1 and 2 and". Eighths are joined by a beam; alone, an eighth has a flag.',
    items: OCTAVE.map(T), newNotes: [], maxLeap: 2, cells: EIGHTHS, cadences: [[2, 2], [4], [1, 1, 2], [0.5, 0.5, 1, 2]],
  },
  {
    id: 10, name: 'Three-four time', mode: 'alternate', staff: 'grand', tempos: [60, 70, 80], bars: 8, hand: 'both', time: [3, 4],
    goal: 'Three beats in a bar, the waltz: ONE two three. The dotted half note fills a whole 3/4 bar.',
    items: [...OCTAVE.map(T), ...['C3', 'D3', 'E3', 'F3', 'G3'].map(B)], newNotes: [], maxLeap: 2,
    cells: [[3], [2, 1], [1, 2], [1, 1, 1], [1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [2, -1], [1, 1, -1], [1, -1, 1]],
    cadences: [[3], [2, 1], [1, 2]],
  },
  {
    id: 11, name: 'Dots and ties', mode: 'melody', staff: 'treble', tempos: [50, 60, 70], bars: 8, hand: 'right',
    goal: 'A dot adds half the note again: the dotted quarter and eighth. A tie joins two notes into one longer one: play once, hold.',
    items: OCTAVE.map(T), newNotes: [], maxLeap: 2, ties: 0.3,
    cells: [[1.5, 0.5, 1, 1], [1, 1, 1.5, 0.5], [1.5, 0.5, 2], [3, 1], [2, 1.5, 0.5], [1, 1, 1, 1], [2, 1, 1], [1, 0.5, 0.5, 2], [1, 1, 2]],
    cadences: [[2, 2], [4], [1.5, 0.5, 2], [3, 1]],
  },
  {
    id: 12, name: 'High treble', mode: 'melody', staff: 'treble', tempos: [60, 70, 80], bars: 8, hand: 'right',
    goal: 'Above the staff: D, E and F on top, then G5 (a landmark: the space above the top line) and A5 on a ledger line.',
    items: ['C5', 'D5', 'E5', 'F5', 'G5', 'A5'].map(T), newNotes: ['D5', 'E5', 'F5', 'G5', 'A5'], landmarks: ['C5', 'G5'], home: fromName('C5'),
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE,
  },
  {
    id: 13, name: 'Low bass', mode: 'melody', staff: 'bass', tempos: [60, 70, 80], bars: 8, hand: 'left',
    goal: 'Below low C: B, A, G and F2. G2 is the bottom line, and F2 (a landmark) hangs just under the staff: the F an octave below the F line.',
    items: ['F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3'].map(B), newNotes: ['F2', 'G2', 'A2', 'B2'], landmarks: ['F2', 'C3', 'F3'], home: fromName('C3'),
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE,
  },
  {
    id: 14, name: 'The middle ledger lines', mode: 'alternate', staff: 'grand', tempos: [60, 70, 80], bars: 8, hand: 'both',
    goal: 'The notes around middle C, written on either staff: A3 and B3 under the treble staff, D4 and E4 above the bass staff. The same keys, two ways.',
    items: [...['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4'].map(T), ...['G3', 'A3', 'B3', 'C4', 'D4', 'E4'].map(B)],
    newNotes: ['A3', 'B3', 'D4', 'E4'], landmarks: ['C4'], home: { treble: fromName('C4'), bass: fromName('C4') },
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE,
  },
  {
    id: 15, name: 'Intervals as shapes', mode: 'alternate', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'Read the gap, not the name: 2nds, 3rds, 4ths and 5ths. A 3rd is line to line, a 5th is line to line to line.',
    items: [...OCTAVE.map(T), ...['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'].map(B)], newNotes: [], intervals: true,
    maxLeap: 4, cells: EASY, cadences: CADENCE,
  },
  {
    id: 16, name: 'Hands together: long notes', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'Both hands at once: the left hand holds whole and half notes while the right hand plays the melody. Notes above each other are played together.',
    items: [...['C4', 'D4', 'E4', 'F4', 'G4'].map(T), ...['C3', 'D3', 'E3', 'F3', 'G3'].map(B)], newNotes: [], home: { treble: fromName('C4'), bass: fromName('C3') },
    maxLeap: 1, cells: EASY, cadences: CADENCE, lhCells: [[4], [2, 2], [4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 17, name: 'Hands together: both moving', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'Both hands play quarter notes at once, in the same and in opposite directions. Read each beat as one picture.',
    items: [...['C4', 'D4', 'E4', 'F4', 'G4'].map(T), ...['C3', 'D3', 'E3', 'F3', 'G3'].map(B)], newNotes: [], home: { treble: fromName('C4'), bass: fromName('C3') },
    maxLeap: 1, cells: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [1, 1, 1, 1]], cadences: [[2, 2], [1, 1, 2], [4]],
    lhCells: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [4]], lhLeap: 1,
  },
  {
    id: 18, name: 'Sharps, flats and naturals', mode: 'melody', staff: 'treble', tempos: [50, 60, 70], bars: 8, hand: 'right',
    goal: 'The black keys: ♯ raises a note to the very next key, ♭ lowers it, ♮ cancels. An accidental lasts until the bar line.',
    items: ['C4', 'C#4', 'D4', 'E4', 'F4', 'F#4', 'G4', 'A4', 'Bb4', 'B4', 'C5'].map(T), newNotes: ['C#4', 'F#4', 'Bb4'], home: fromName('C4'),
    maxLeap: 2, cells: EASY, cadences: CADENCE,
  },
  {
    id: 19, name: 'G major', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: 1,
    goal: 'The first key signature: one sharp, on the F line, so every F is F♯. Music in G major comes home to G.',
    items: [...['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'].map(T), ...['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F#3', 'G3'].map(B)],
    newNotes: ['F#4', 'F#3'], home: { treble: fromName('G4'), bass: fromName('G2') },
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 20, name: 'F major', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: -1,
    goal: 'One flat, on the B line: every B is B♭. Music in F major comes home to F.',
    items: [...['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5'].map(T), ...['F2', 'G2', 'A2', 'Bb2', 'C3', 'D3', 'E3', 'F3'].map(B)],
    newNotes: ['Bb4', 'Bb2'], home: { treble: fromName('F4'), bass: fromName('F2') },
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 21, name: 'D major and B♭ major', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'Two sharps (F♯ and C♯) is D major; two flats (B♭ and E♭) is B♭ major. Each piece is in one of them: read the key signature first.',
    ...twoKeys(
      { key: 2, treble: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5'], bass: ['A2', 'B2', 'C#3', 'D3', 'E3', 'F#3', 'G3', 'A3'], home: ['D4', 'D3'] },
      { key: -2, treble: ['D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'], bass: ['Bb2', 'C3', 'D3', 'Eb3', 'F3', 'G3', 'A3', 'Bb3'], home: ['Bb4', 'Bb2'] }),
    newNotes: ['C#5', 'C#3', 'Eb4', 'Eb3'],
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 22, name: 'A minor', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: 0,
    goal: 'The relative minor of C major: the same key signature (none), but home is A. The raised 7th, G♯, pulls up to A.',
    items: [...['E4', 'F4', 'G4', 'G#4>', 'A4', 'B4', 'C5', 'D5', 'E5'].map(T), ...['A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G#3>', 'A3'].map(B)],
    newNotes: ['G#4', 'G#3'], home: { treble: fromName('A4'), bass: fromName('A2') },
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 23, name: 'E minor and D minor', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'E minor shares G major\'s sharp and raises D to D♯; D minor shares F major\'s flat and raises C to C♯. A raised 7th that leads home means minor.',
    ...twoKeys(
      { key: 1, treble: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5', 'D#5>', 'E5'], bass: ['E2', 'F#2', 'G2', 'A2', 'B2', 'C3', 'D#3>', 'E3'], home: ['E4', 'E2'] },
      { key: -1, treble: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'C#5>', 'D5'], bass: ['A2', 'Bb2', 'C#3>', 'D3', 'E3', 'F3', 'G3', 'A3'], home: ['D4', 'D3'] }),
    newNotes: ['D#5', 'D#3'],
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 24, name: 'Two notes at once', mode: 'harmony', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: 0,
    goal: 'Harmonic intervals: two notes on one stem, played together. A 3rd is line-line or space-space, a 5th skips one more, a 6th is line-space far apart.',
    items: HARMONY_ITEMS, newNotes: [], home: { treble: fromName('C5'), bass: fromName('C3') },
    phrases: [['C', 'F', 'G', 'C'], ['C', 'G', 'C', 'G'], ['F', 'C', 'G', 'C'], ['C', 'F', 'C', 'G']], voicing: 'root',
    lhPatterns: ['dyad'], lhCells: [[4], [2, 2]], rhDyads: 0.45,
    maxLeap: 2, cells: EASY, cadences: CADENCE,
  },
  {
    id: 25, name: 'Major and minor triads', mode: 'harmony', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: 0,
    goal: 'Three notes stacked in 3rds: a snowman, line-line-line or space-space-space. C, F and G are major; Am, Dm and Em are minor. The lowest note names the chord.',
    items: HARMONY_ITEMS, newNotes: [], home: { treble: fromName('C5'), bass: fromName('C3') },
    phrases: [['C', 'Am', 'F', 'G'], ['C', 'Em', 'F', 'G'], ['Am', 'Dm', 'G', 'C'], ['C', 'F', 'Dm', 'G'], ['F', 'G', 'Em', 'Am'], ['C', 'Am', 'Dm', 'G']], voicing: 'root',
    lhPatterns: ['block'], lhCells: [[4], [2, 2]],
    maxLeap: 2, cells: EASY, cadences: CADENCE,
  },
  {
    id: 26, name: 'Inversions and progressions', mode: 'harmony', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both', key: 0,
    goal: 'The same chord in other shapes: the left hand stays in one place and only the nearest notes move. I–IV–V–I: C, F/C, G/B, C.',
    items: HARMONY_ITEMS, newNotes: [], home: { treble: fromName('C5'), bass: fromName('C3') },
    phrases: [['C', 'F', 'G', 'C'], ['C', 'Am', 'F G', 'C'], ['C F', 'C G', 'C F', 'G C'], ['C', 'Dm G', 'C', 'F G'], ['Am', 'Dm', 'G', 'C'], ['C', 'F', 'C', 'G']], voicing: 'close',
    lhPatterns: ['block'], lhCells: [[4], [2, 2], [2], [1, 1]],
    maxLeap: 2, cells: EASY, cadences: CADENCE,
  },
  {
    id: 27, name: 'Accompaniment patterns', mode: 'harmony', staff: 'grand', tempos: [45, 55, 65], bars: 8, hand: 'both', key: 0,
    goal: 'Chords played one note at a time under the melody: broken chords and the Alberti bass in 4/4, the waltz bass (oom-pah-pah) in 3/4. Read the chord, not every note.',
    items: HARMONY_ITEMS, newNotes: [], home: { treble: fromName('C5'), bass: fromName('C3') }, voicing: 'close', maxLeap: 2,
    variants: [
      { time: [4, 4], lhPatterns: ['broken', 'alberti'], cells: [[2, 2], [1, 1, 2], [2, 1, 1], [4], [1, 1, 1, 1], [3, 1]], cadences: [[2, 2], [4]],
        phrases: [['C', 'F', 'G', 'C'], ['C', 'Am', 'F', 'G'], ['C', 'Dm', 'G', 'C'], ['C', 'F', 'C', 'G']] },
      { time: [3, 4], lhPatterns: ['waltz'], voicing: 'root', cells: [[2, 1], [1, 1, 1], [3], [1, 2]], cadences: [[3], [2, 1]],
        phrases: [['C', 'G', 'G', 'C'], ['C', 'F', 'G', 'C'], ['C', 'Am', 'Dm', 'G'], ['F', 'C', 'G', 'C']] },
    ],
    phrases: [['C', 'F', 'G', 'C']], lhPatterns: ['broken'], cells: EASY, cadences: CADENCE,
  },
  {
    id: 28, name: 'Sixteenths and syncopation', mode: 'melody', staff: 'treble', tempos: [50, 60, 70], bars: 8, hand: 'right',
    goal: 'Four sixteenths in a beat ("1 e and a"), joined by two beams. And syncopation: a note that starts between the beats and is held across one, like eighth-quarter-eighth.',
    items: OCTAVE.map(T), newNotes: [], home: fromName('C4'),
    maxLeap: 2, cells: [[1, 1, 1, 1], [0.25, 0.25, 0.25, 0.25, 1, 2], [1, 0.25, 0.25, 0.25, 0.25, 2], [0.5, 0.25, 0.25, 1, 2], [0.25, 0.25, 0.5, 1, 1, 1],
      [0.5, 1, 0.5, 2], [0.5, 1, 0.5, 1, 1], [1, 0.5, 1, 0.5, 1], [0.5, 1, 1, 1, 0.5], [2, 0.25, 0.25, 0.25, 0.25, 1]], cadences: [[2, 2], [1, 1, 2], [0.5, 1, 0.5, 2]],
  },
  {
    id: 29, name: 'Two-four, six-eight and three-eight', mode: 'melody', staff: 'treble', tempos: [50, 60, 70], bars: 8, hand: 'right',
    goal: 'In 6/8 and 3/8 the beat is a dotted quarter: three eighths, beamed together. 6/8 has two of them in a bar, 3/8 one. 2/4 is two quarter beats, a march.',
    items: OCTAVE.map(T), newNotes: [], home: fromName('C4'), maxLeap: 2,
    variants: [
      { time: [6, 8], cells: [[1.5, 1.5], [1, 0.5, 1, 0.5], [0.5, 0.5, 0.5, 1.5], [1.5, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], [1, 0.5, 1.5], [3]],
        cadences: [[1.5, 1.5], [1, 0.5, 1.5], [3]], finalCell: [3] },
      { time: [3, 8], bars: 16, cells: [[0.5, 0.5, 0.5], [1, 0.5], [0.5, 1], [1.5], [0.5, 0.5, 0.5]], cadences: [[1, 0.5], [1.5]], finalCell: [1.5] },
      { time: [2, 4], bars: 16, cells: [[1, 1], [0.5, 0.5, 1], [1, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [2]], cadences: [[1, 1], [2]], finalCell: [2] },
    ],
    cells: EASY, cadences: CADENCE,
  },
  {
    id: 30, name: 'More keys', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 8, hand: 'both',
    goal: 'Up to four sharps or flats: A, E, E♭ and A♭ major; B, F♯, C and G minor. Name the key from the signature, find home, and watch for a minor key\'s raised 7th.',
    ...inKeys('A', 'E', 'Eb', 'Ab', 'Bm', 'F#m', 'Cm', 'Gm'),
    newNotes: ['G#4', 'Ab4', 'E#4'],
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 31, name: 'Markings', mode: 'together', staff: 'grand', tempos: [50, 60, 70], bars: 4, hand: 'both', key: 0, page: true,
    goal: 'What else is on the page: p, mf and f (soft, medium, loud), slurs (smooth), staccato dots (short), repeat signs, 1st and 2nd endings, and D.C. al Fine. The music is on a page now: follow the cursor, and jump back where the repeats say.',
    items: [...['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].map(T), ...['C3', 'D3', 'E3', 'F3', 'G3'].map(B)], newNotes: [], home: { treble: fromName('C4'), bass: fromName('C3') },
    forms: ['repeat', 'volta', 'dc'], markings: true,
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 4)], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 2]], lhLeap: 4,
  },
  {
    id: 32, name: 'The real page', mode: 'together', staff: 'grand', tempos: [60, 70, 80], bars: 4, hand: 'both', page: true,
    goal: 'The final exam: a whole piece you have never seen, in any key you know, with markings, repeats and page turns, at the marked tempo. Read ahead, keep going, and play it like music.',
    ...inKeys('G', 'F', 'D', 'Bb', 'A', 'Eb', 'Am', 'Em', 'Dm', 'Gm'),
    newNotes: [], forms: ['binary', 'volta', 'dc', 'long'], markings: true,
    maxLeap: 2, cells: [...EASY, ...EIGHTHS.slice(0, 6), [1.5, 0.5, 2], [1, 1.5, 0.5, 1]], cadences: CADENCE, lhCells: [[4], [2, 2], [2, 1, 1], [1, 1, 2]], lhLeap: 4,
  },
];

/** Run tempo for a chosen difficulty at the chapter's current tempo step. */
export function tempoFor(ch, step, difficulty) {
  const base = ch.tempos[Math.min(step, ch.tempos.length - 1)];
  return difficulty === 'comfortable' ? Math.max(40, base - 10) : difficulty === 'push' ? base + 10 : base;
}

/** Timing windows (± ms) for the early chapters, from GAME_PLAN.md section 4.2. */
export const WINDOWS = { perfect: 60, great: 110, good: 180 };

/** Practice must reach this share of notes right on the first try to unlock Play. */
export const PRACTICE_PASS = 0.85;
/** A run at the current tempo step (Stretch or harder) with this accuracy moves you up a step. */
export const STEP_UP = 88;
/** Gate passes at the top tempo that finish a chapter. They add up: a weaker run never takes one away. */
export const GATE_PASSES = 5;

/**
 * The rest of the road to sight-reading (GAME_PLAN.md 2). Each becomes a playable chapter as it is built;
 * until then the map shows it as coming, and songs that need it say so. Ids continue after CHAPTERS.
 */
export const PARTS = ['First notes', 'Rhythm and range', 'Two hands', 'Keys and scales', 'Harmony and chords', 'The real page'];
/** What each part is about (the map shows it under the part's name). */
export const PART_ABOUT = [
  'Middle C, the treble and bass clefs, note lengths and the first notes in each hand.',
  'Eighths, 3/4 time, dots and ties, and notes high and low, on and off the staff.',
  'Both hands at once: long notes under a melody, then both hands moving.',
  'Sharps and flats, key signatures, and the first major and minor keys.',
  'Two and three notes at once: triads, inversions, progressions and accompaniments.',
  'Sixteenths, compound time, more keys, markings, and whole pieces on a page.',
];
export const PLANNED = [
  [9, 1, 'Eighth notes', 'Two notes in one beat: count "1 and 2 and". Eighths are joined by a beam.'],
  [10, 1, 'Three-four time', 'Three beats in a bar, the waltz. The dotted half note lasts a whole 3/4 bar.'],
  [11, 1, 'Dots and ties', 'A dot adds half the note again: the dotted quarter and eighth. A tie joins two notes into one longer one.'],
  [12, 1, 'High treble', 'Up to G5 and A5 above the staff. New landmark: G5, the space above the top line.'],
  [13, 1, 'Low bass', 'Down to F2 and up to C4 in the bass clef. New landmark: F2, two spaces below the staff.'],
  [14, 1, 'The middle ledger lines', 'A3 and B3 in the treble clef, D4 and E4 in the bass clef: the same keys written on the other staff.'],
  [15, 1, 'Intervals as shapes', 'Read the gap, not the name: 2nds, 3rds, 4ths and 5ths, and moving the hand to a new position.'],
  [16, 2, 'Hands together: long notes', 'The left hand holds whole and half notes while the right hand plays the melody.'],
  [17, 2, 'Hands together: both moving', 'Both hands play quarter notes at once, in the same and in opposite directions.'],
  [18, 3, 'Sharps, flats and naturals', 'The black keys: ♯ raises a note, ♭ lowers it, ♮ cancels. An accidental lasts until the bar line.'],
  [19, 3, 'G major', 'The first key signature: every F is F♯. The G major scale, thumb under.'],
  [20, 3, 'F major', 'One flat: every B is B♭. The F major scale.'],
  [21, 3, 'D major and B♭ major', 'Two sharps and two flats, and how to name a key from its signature.'],
  [22, 3, 'A minor', 'The relative minor of C: same notes, a darker home. The harmonic minor raises G to G♯.'],
  [23, 3, 'E minor and D minor', 'More minor keys, with their raised 7ths (D♯ and C♯). Telling major from minor by ear and by eye.'],
  [24, 4, 'Two notes at once', 'Harmonic 3rds, 5ths and 6ths in each hand: read them as shapes.'],
  [25, 4, 'Major and minor triads', 'C, F, G, Am, Dm and Em: three notes stacked line-line-line or space-space-space.'],
  [26, 4, 'Inversions and progressions', 'The same chord in three shapes, and the I–IV–V–I progression with close hand movement.'],
  [27, 4, 'Accompaniment patterns', 'Broken chords, Alberti bass and the waltz bass (oom-pah-pah) under a melody.'],
  [28, 5, 'Sixteenths and syncopation', 'Four notes in a beat, upbeats (pickup bars) and notes tied over the beat.'],
  [29, 5, 'Two-four, six-eight and three-eight', 'Compound time: six eighths felt as two big beats.'],
  [30, 5, 'More keys', 'A, E, E♭ and A♭ major; B, F♯, C and G minor: up to four sharps or flats.'],
  [31, 5, 'Markings', 'Dynamics, slurs, staccato, repeats, first and second endings, D.C. al Fine.'],
  [32, 5, 'The real page', 'Whole pieces at the marked tempo, with page turns. The final exam: a printed page you have never seen.'],
].map(([id, part, name, goal]) => ({ id, part, name, goal })).filter(p => !CHAPTERS[p.id]);   // built chapters leave the list
/** Chapters 0–8 are part 0. */
export const partOf = id => (id <= 8 ? 0 : id <= 15 ? 1 : id <= 17 ? 2 : id <= 23 ? 3 : id <= 27 ? 4 : 5);
export const chapterName = id => CHAPTERS[id]?.name ?? PLANNED.find(p => p.id === id)?.name ?? `Chapter ${id}`;
