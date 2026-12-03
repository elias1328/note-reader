// Curriculum for Phase 1 (chapters 0-2 of GAME_PLAN.md).
// Rhythm cells are one 4/4 bar each, in beats; a negative number is a rest.
import { fromName } from './music.js';

const item = (clef, name) => ({ clef, midi: fromName(name) });

export const CHAPTERS = [
  {
    id: 0, name: 'Pulse', staff: 'rhythm', tempos: [60, 75, 90], bars: 12, rhythmOnly: true,
    goal: 'Read note lengths and keep a steady beat. Any key counts, so only the rhythm matters.',
    learn: 'A whole note lasts 4 beats, a half note 2, a quarter note 1. Rests are silent beats: do not play on them.',
    cells: [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [1, -1, 1, 1], [2, -2], [-1, 1, 2], [1, 1, -2], [2, 1, -1], [-2, 2], [1, 1, 1, -1]],
    cadences: [[4], [2, 2], [2, -2]],
  },
  {
    id: 1, name: 'Landmarks', staff: 'grand', tempos: [50, 60, 70], bars: 12,
    goal: 'Recognise the five landmark notes instantly, one per beat, on both staves.',
    learn: 'Middle C sits on a short line between the staves. Treble G is the line the treble clef curls around. Bass F is the line between the two dots of the bass clef. C5 and C3 are one octave above and below middle C.',
    items: [item('bass', 'C3'), item('bass', 'F3'), item('treble', 'C4'), item('bass', 'C4'), item('treble', 'G4'), item('treble', 'C5')],
    cells: [[1, 1, 1, 1]],
    cadences: [[4]],
  },
  {
    id: 2, name: 'Middle C Steps', staff: 'treble', tempos: [60, 70, 80], bars: 12,
    goal: 'Read C D E F G in the treble clef with your right hand, moving step by step.',
    learn: 'A step goes from a line to the next space (or space to line): the next white key. Put your thumb on middle C and one finger on each key up to G.',
    items: ['C4', 'D4', 'E4', 'F4', 'G4'].map(n => item('treble', n)),
    cells: [[4], [2, 2], [2, 1, 1], [1, 1, 2], [1, 1, 1, 1], [1, 1, 1, -1], [2, -2], [1, 1, -2], [1, 1, 1, 1]],
    cadences: [[4], [2, 2], [2, -2]],
  },
];

/** Run tempo for a chosen difficulty at the chapter's current tempo step. */
export function tempoFor(ch, step, difficulty) {
  const base = ch.tempos[Math.min(step, ch.tempos.length - 1)];
  return difficulty === 'comfortable' ? Math.max(40, base - 10) : difficulty === 'push' ? base + 10 : base;
}

/** Timing windows (± ms) for chapters 0-3, from GAME_PLAN.md section 4.2. */
export const WINDOWS = { perfect: 60, great: 110, good: 180 };
