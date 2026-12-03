// Curriculum: one small new thing per chapter, treble before bass.
// Every chapter: 1. Lesson  2. Practice (the music waits for you)  3. Play (scored, in time).
// Rhythm cells are one 4/4 bar each, in beats; a negative number is a rest.
import { fromName } from './music.js';

const item = (clef, name) => ({ clef, midi: fromName(name) });
const T = n => item('treble', n), B = n => item('bass', n);

const EASY = [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [2, -2], [1, 1, -2], [1, 1, 1, -1]];
const CADENCE = [[4], [2, 2], [2, -2]];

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
