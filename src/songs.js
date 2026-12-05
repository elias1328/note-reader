// Real songs (all public domain), written in a small text format, and the parser that turns them into
// the same kind of exercise the generator makes, so they can be practised and played like any chapter.
//
// Format, one string per hand, tokens separated by spaces:
//   C4q  F#4e  Bb3h.  En4q    pitch + length: w h q e s (whole ... sixteenth), "." = dotted, n = natural
//   rq  re  rh.               rests
//   R                         a rest that fills the whole bar
//   [C3 E3 G3]h               a chord
//   ~C4q                      tied on from the note before (held, not played again)
//   |                         bar line (checked: it must fall where a bar ends)
//   Markings (chapter 31):  !p !mf !f (dynamics, on the next note)   C4q* (staccato)   ( ... ) (a slur over the notes between)
//   |: and :| (repeat signs, in place of a bar line)   [1 [2 (1st and 2nd ending, on the next bar)   Fine   DC (D.C. al Fine)
import { parseNote, KEYS } from './music.js';
import { barStarts, engrave } from './notation.js';

const LEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const EPS = 1e-6;

export const SONGS = [
  {
    id: 'hot-cross-buns', title: 'Hot Cross Buns', composer: 'Traditional (easy version)', chapter: 2, key: 'C', time: [4, 4], bpm: 70,
    rh: 'E4q D4q C4h | E4q D4q C4h | C4q C4q D4q D4q | E4q D4q C4h',
  },
  {
    id: 'mary', title: 'Mary Had a Little Lamb', composer: 'Traditional', chapter: 3, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | E4q D4q C4q D4q | E4q E4q E4q E4q | D4q D4q E4q D4q | C4w',
  },
  {
    id: 'ode-easy', title: 'Ode to Joy (easy)', composer: 'Beethoven', chapter: 3, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4h D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4h C4h',
  },
  {
    id: 'lightly-row', title: 'Lightly Row (Hänschen klein)', composer: 'Traditional', chapter: 3, key: 'C', time: [4, 4], bpm: 80,
    rh: 'G4q E4q E4h | F4q D4q D4h | C4q D4q E4q F4q | G4q G4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w | '
      + 'D4q D4q D4q D4q | D4q E4q F4h | E4q E4q E4q E4q | E4q F4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w',
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', composer: 'Traditional', chapter: 4, key: 'C', time: [4, 4], bpm: 80,
    rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h | '
      + 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h',
  },
  {
    id: 'frere-jacques', title: 'Frère Jacques', composer: 'Traditional', chapter: 9, key: 'C', time: [4, 4], bpm: 80,
    rh: 'C4q D4q E4q C4q | C4q D4q E4q C4q | E4q F4q G4h | E4q F4q G4h | G4e A4e G4e F4e E4q C4q | G4e A4e G4e F4e E4q C4q | C4q rq C4h | C4q rq C4h',
    lh: 'R | R | R | R | R | R | rq G3q rh | rq G3q rh',
    note: 'The low G is in the left hand, on the bass staff.',
  },
  {
    id: 'london-bridge', title: 'London Bridge', composer: 'Traditional', chapter: 11, key: 'C', time: [4, 4], bpm: 90,
    rh: 'G4q. A4e G4q F4q | E4q F4q G4h | D4q E4q F4h | E4q F4q G4h | G4q. A4e G4q F4q | E4q F4q G4h | D4h G4h | E4q C4h.',
  },
  {
    id: 'jingle-bells', title: 'Jingle Bells (chorus)', composer: 'James Lord Pierpont', chapter: 11, key: 'C', time: [4, 4], bpm: 100,
    rh: 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | E4q D4q D4q E4q | D4h G4h | '
      + 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | G4q G4q F4q D4q | C4w',
  },
  {
    id: 'ode', title: 'Ode to Joy', composer: 'Beethoven', chapter: 11, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h | '
      + 'D4q D4q E4q C4q | D4q E4e F4e E4q C4q | D4q E4e F4e E4q D4q | C4q D4q rh | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h',
    lh: 'R | R | R | R | R | R | R | R | R | R | R | rh G3h | R | R | R | R',
    note: 'The dotted quarter and eighth ("E. D") is the real rhythm. The low G is in the left hand.',
  },
  {
    id: 'twinkle-hands', title: 'Twinkle, Twinkle (both hands)', composer: 'Traditional', chapter: 16, key: 'C', time: [4, 4], bpm: 70,
    rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h | '
      + 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h',
    lh: 'C3w | F3h C3h | F3h C3h | G3h C3h | C3h F3h | C3h G3h | C3h F3h | C3h G3h | C3w | F3h C3h | F3h C3h | G3h C3h',
  },
  {
    id: 'au-clair', title: 'Au clair de la lune', composer: 'Traditional', chapter: 14, key: 'C', time: [4, 4], bpm: 80,
    rh: 'C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w | C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w | '
      + 'D4q D4q D4q D4q | A3h A3h | D4q C4q B3q A3q | R | C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w',
    lh: 'R | R | R | R | R | R | R | R | R | R | R | G3w | R | R | R | R',
    note: 'The middle part goes below middle C: ledger lines under the treble staff, and the low G is in the left hand.',
  },
  {
    id: 'minuet-g', title: 'Minuet in G', composer: 'Christian Petzold (once credited to J. S. Bach)', chapter: 19, key: 'G', time: [3, 4], bpm: 100,
    rh: 'D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q | C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | F#4q G4e A4e B4e G4e | A4h. | '
      + 'D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q | C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | A4q B4e A4e G4e F#4e | G4h.',
    lh: 'G3h. | B3h. | C4h. | B3h. | A3h. | G3h. | D4h. | D3h. | G3h. | B3h. | C4h. | B3h. | A3h. | G3h. | D3h. | G2h.',
    note: 'Left hand simplified to one long note per bar. G major: every F is F♯ (the key signature says so).',
  },
  {
    id: 'hot-cross-buns-lh', title: 'Hot Cross Buns (left hand)', composer: 'Traditional (easy version)', chapter: 5, key: 'C', time: [4, 4], bpm: 70,
    lh: 'E3q D3q C3h | E3q D3q C3h | C3q C3q D3q D3q | E3q D3q C3h',
    note: 'Your first song in the bass clef: C, D and E below middle C, with the left hand (fingers 5, 4, 3 on C, D, E).',
  },
  {
    id: 'lightly-row-lh', title: 'Lightly Row (left hand)', composer: 'Traditional', chapter: 6, key: 'C', time: [4, 4], bpm: 80,
    lh: 'G3q E3q E3h | F3q D3q D3h | C3q D3q E3q F3q | G3q G3q G3h | G3q E3q E3h | F3q D3q D3h | C3q E3q G3q G3q | C3w',
    note: 'Bass C to G: the left hand in C position, one finger on each key.',
  },
  {
    id: 'mary-call', title: 'Mary Had a Little Lamb (call and answer)', composer: 'Traditional', chapter: 7, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | R | R | R | R',
    lh: 'R | R | R | R | E3q D3q C3q D3q | E3q E3q E3q E3q | D3q D3q E3q D3q | C3w',
    note: 'The right hand sings the first half on the treble staff, the left hand answers an octave lower on the bass staff.',
  },
  {
    id: 'ode-low', title: 'Ode to Joy (low left hand)', composer: 'Beethoven', chapter: 13, key: 'C', time: [4, 4], bpm: 80,
    lh: 'B2q B2q C3q D3q | D3q C3q B2q A2q | G2q G2q A2q B2q | B2h A2h | B2q B2q C3q D3q | D3q C3q B2q A2q | G2q G2q A2q B2q | A2h G2h',
    note: 'Low in the bass clef, down to G2 (the bottom line). The tune is in G here, but it never uses F, so no sharp is needed.',
  },
  {
    id: 'old-macdonald', title: 'Old MacDonald Had a Farm', composer: 'Traditional', chapter: 15, key: 'C', time: [4, 4], bpm: 100,
    rh: 'G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4h. D4q | G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4h. D4e D4e | '
      + 'G4q G4q G4q D4e D4e | G4q G4q G4h | G4e G4e G4q G4e G4e G4q | G4e G4e G4e G4e G4q G4q | G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4w',
    note: 'Read the jumps as shapes: G down to D is a 4th (line to space, two steps skipped), B down to G a 3rd.',
  },
  {
    id: 'mary-octaves', title: 'Mary Had a Little Lamb (both hands)', composer: 'Traditional', chapter: 17, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | E4q D4q C4q D4q | E4q E4q E4q E4q | D4q D4q E4q D4q | C4w',
    lh: 'E3q D3q C3q D3q | E3q E3q E3h | D3q D3q D3h | E3q G3q G3h | E3q D3q C3q D3q | E3q E3q E3q E3q | D3q D3q E3q D3q | C3w',
    note: 'Both hands play the same tune an octave apart: every quarter note is two notes at once, moving together.',
  },
  {
    id: 'jingle-bells-d', title: 'Jingle Bells (in D, with sharps)', composer: 'James Lord Pierpont', chapter: 18, key: 'C', time: [4, 4], bpm: 100,
    rh: 'F#4q F#4q F#4h | F#4q F#4q F#4h | F#4q A4q D4q. E4e | F#4w | G4q G4q G4q. G4e | G4q F#4q F#4q F#4e F#4e | F#4q E4q E4q F#4q | E4h A4h | '
      + 'F#4q F#4q F#4h | F#4q F#4q F#4h | F#4q A4q D4q. E4e | F#4w | G4q G4q G4q. G4e | G4q F#4q F#4q F#4e F#4e | A4q A4q G4q E4q | D4w',
    note: 'No key signature: every F♯ is written. One ♯ lasts to the bar line, so only the first F in each bar has the sign.',
  },
  {
    id: 'lightly-row-f', title: 'Lightly Row (in F)', composer: 'Traditional', chapter: 20, key: 'F', time: [4, 4], bpm: 80,
    rh: 'C5q A4q A4h | Bb4q G4q G4h | F4q G4q A4q Bb4q | C5q C5q C5h | C5q A4q A4h | Bb4q G4q G4h | F4q A4q C5q C5q | F4w | '
      + 'G4q G4q G4q G4q | G4q A4q Bb4h | A4q A4q A4q A4q | A4q Bb4q C5h | C5q A4q A4h | Bb4q G4q G4h | F4q A4q C5q C5q | F4w',
    lh: 'F3w | C3w | F3w | F3w | F3w | C3w | F3w | F3h F2h | C3w | C3w | F3w | F3w | F3w | C3w | F3w | F2w',
    note: 'F major: the flat in the key signature makes every B a B♭.',
  },
  {
    id: 'ode-d', title: 'Ode to Joy (in D)', composer: 'Beethoven', chapter: 21, key: 'D', time: [4, 4], bpm: 80,
    rh: 'F#4q F#4q G4q A4q | A4q G4q F#4q E4q | D4q D4q E4q F#4q | F#4q. E4e E4h | F#4q F#4q G4q A4q | A4q G4q F#4q E4q | D4q D4q E4q F#4q | E4q. D4e D4h',
    lh: 'D3w | A2h C#3h | D3h F#3h | A2h C#3h | D3w | A2h C#3h | D3h F#3h | A2h D3h',
    note: 'D major: two sharps in the key signature, F♯ and C♯. The left hand plays the C♯.',
  },
  {
    id: 'au-clair-dyads', title: 'Au clair de la lune (two notes at once)', composer: 'Traditional', chapter: 24, key: 'C', time: [4, 4], bpm: 70,
    rh: '[E4 C5]q [E4 C5]q [E4 C5]q [B4 D5]q | [C5 E5]h [B4 D5]h | [E4 C5]q [C5 E5]q [B4 D5]q [B4 D5]q | [E4 C5]w | [E4 C5]q [E4 C5]q [E4 C5]q [B4 D5]q | [C5 E5]h [B4 D5]h | [E4 C5]q [C5 E5]q [B4 D5]q [B4 D5]q | [E4 C5]w | '
      + 'D5q D5q D5q D5q | [F4 A4]h [F4 A4]h | D5q C5q B4q A4q | G4w | [E4 C5]q [E4 C5]q [E4 C5]q [B4 D5]q | [C5 E5]h [B4 D5]h | [E4 C5]q [C5 E5]q [B4 D5]q [B4 D5]q | [E4 C5]w',
    lh: '[C3 G3]w | [C3 G3]h [G2 D3]h | [C3 G3]h [G2 D3]h | [C3 G3]w | [C3 G3]w | [C3 G3]h [G2 D3]h | [C3 G3]h [G2 D3]h | [C3 G3]w | '
      + '[G2 D3]w | [D3 A3]w | [G2 D3]w | [G2 D3]w | [C3 G3]w | [C3 G3]h [G2 D3]h | [C3 G3]h [G2 D3]h | [C3 G3]w',
    note: 'The right hand plays 3rds (C–E, B–D) and 6ths (E–C) on one stem; the left hand plays 5ths.',
  },
  {
    id: 'amazing-grace', title: 'Amazing Grace', composer: 'Traditional (tune "New Britain", 1829)', chapter: 12, key: 'C', time: [3, 4], bpm: 80, pickup: 1,
    rh: 'G4q | C5h E5e C5e | E5h D5q | C5h A4q | G4h G4q | C5h E5e C5e | E5h D5q | G5h. | ~G5h E5q | G5h E5e C5e | E5h D5q | C5h A4q | G4h G4q | C5h E5e C5e | E5h D5q | C5h.',
    note: 'Up to G5 above the staff. It starts with a pickup: one beat before the first full bar. The long note is tied over the bar line.',
  },
  {
    id: 'greensleeves', title: 'Greensleeves', composer: 'Traditional (16th century)', chapter: 22, key: 'Am', time: [3, 4], bpm: 90, pickup: 1,
    rh: 'A4q | C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5h A4q | A4q. G#4e A4q | B4h G#4q | E4h A4q | '
      + 'C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5q. B4e A4q | G#4q. F#4e G#4q | A4h.',
    note: 'A minor: home is A, and the raised 7th (G♯) leads back to it. Near the end F♯ comes in too.',
  },
  {
    id: 'twinkle-triads', title: 'Twinkle, Twinkle (with triads)', composer: 'Traditional', chapter: 25, key: 'C', time: [4, 4], bpm: 70,
    rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h | '
      + 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h',
    lh: '[C3 E3 G3]w | [F2 A2 C3]h [C3 E3 G3]h | [F2 A2 C3]h [C3 E3 G3]h | [G2 B2 D3]h [C3 E3 G3]h | [C3 E3 G3]h [F2 A2 C3]h | [C3 E3 G3]h [G2 B2 D3]h | [C3 E3 G3]h [F2 A2 C3]h | [C3 E3 G3]h [G2 B2 D3]h | [C3 E3 G3]w | [F2 A2 C3]h [C3 E3 G3]h | [F2 A2 C3]h [C3 E3 G3]h | [G2 B2 D3]h [C3 E3 G3]h',
    note: 'Three chords in root position: C, F and G. The melody note is always part of the chord under it.',
  },
  {
    id: 'ode-chords', title: 'Ode to Joy (with chords)', composer: 'Beethoven', chapter: 26, key: 'C', time: [4, 4], bpm: 80,
    rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h',
    lh: '[C3 E3 G3]w | [B2 D3 G3]w | [C3 E3 G3]w | [B2 D3 G3]w | [C3 E3 G3]w | [B2 D3 G3]w | [C3 E3 G3]w | [B2 D3 G3]h [C3 E3 G3]h',
    note: 'C and G in close position: from C E G to B D G only two fingers move.',
  },
  {
    id: 'lightly-row-alberti', title: 'Lightly Row (Alberti bass)', composer: 'Traditional', chapter: 27, key: 'C', time: [4, 4], bpm: 70,
    rh: 'G4q E4q E4h | F4q D4q D4h | C4q D4q E4q F4q | G4q G4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w | '
      + 'D4q D4q D4q D4q | D4q E4q F4h | E4q E4q E4q E4q | E4q F4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w',
    lh: 'C3e G3e E3e G3e C3e G3e E3e G3e | B2e G3e D3e G3e B2e G3e D3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | B2e G3e D3e G3e B2e G3e D3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | B2e G3e D3e G3e B2e G3e D3e G3e | B2e G3e D3e G3e B2e G3e D3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | B2e G3e D3e G3e B2e G3e D3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e | [C3 E3 G3]w',
    note: 'The Alberti bass: low, high, middle, high, on the C chord (C G E G) and the G chord (B G D G).',
  },
  {
    id: 'amazing-grace-waltz', title: 'Amazing Grace (waltz bass)', composer: 'Traditional (tune "New Britain", 1829)', chapter: 27, key: 'C', time: [3, 4], bpm: 80, pickup: 1,
    rh: 'G4q | C5h E5e C5e | E5h D5q | C5h A4q | G4h G4q | C5h E5e C5e | E5h D5q | G5h. | ~G5h E5q | G5h E5e C5e | E5h D5q | C5h A4q | G4h G4q | C5h E5e C5e | E5h D5q | C5h.',
    lh: 'rq | C3q [E3 G3]q [E3 G3]q | C3q [E3 G3]q [E3 G3]q | F2q [A2 C3]q [A2 C3]q | C3q [E3 G3]q [E3 G3]q | C3q [E3 G3]q [E3 G3]q | G2q [B2 D3]q [B2 D3]q | G2q [B2 D3]q [B2 D3]q | C3q [E3 G3]q [E3 G3]q | C3q [E3 G3]q [E3 G3]q | G2q [B2 D3]q [B2 D3]q | F2q [A2 C3]q [A2 C3]q | C3q [E3 G3]q [E3 G3]q | C3q [E3 G3]q [E3 G3]q | G2q [B2 D3]q [B2 D3]q | [C3 E3 G3]h.',
    note: 'Oom-pah-pah: the root of the chord on beat 1, the rest of the chord on beats 2 and 3.',
  },
  {
    id: 'fur-elise', title: 'Für Elise (opening)', composer: 'Beethoven', chapter: 29, key: 'Am', time: [3, 8], bpm: 50, pickup: 0.5,
    rh: 'E5s D#5s | E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s G#4s B4s | C5e rs E4s E5s D#5s | '
      + 'E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s C5s B4s | A4q.',
    lh: 're | R | A2s E3s A3s rs re | E2s E3s G#3s rs re | A2s E3s A3s rs re | R | A2s E3s A3s rs re | E2s E3s G#3s rs re | A2s E3s A3s rs re',
    note: '3/8 time: three eighths in a bar. It starts with a pickup (two sixteenths before the first full bar).',
  },
  {
    id: 'ode-markings', title: 'Ode to Joy (with repeats)', composer: 'Beethoven', chapter: 31, key: 'C', time: [4, 4], bpm: 80,
    rh: '!mf ( E4q E4q F4q G4q ) | ( G4q F4q E4q D4q ) | C4q* C4q* D4q E4q | [1 E4h D4h :| [2 D4h C4h | '
      + '!f D4q D4q E4q C4q | D4q ( E4e F4e ) E4q C4q | D4q ( E4e F4e ) E4q D4q | C4q D4q D4h | '
      + '!p ( E4q E4q F4q G4q ) | ( G4q F4q E4q D4q ) | C4q* C4q* D4q E4q | D4h C4h',
    lh: 'C3w | G3w | E3w | G3w | C3w | G3w | C3w | G3w | G3w | C3w | G3w | E3w | G3h C3h',
    note: 'Repeat signs and a 1st and 2nd ending: play the first line twice, the 2nd ending the second time. Soft, loud, soft again.',
  },
  {
    id: 'twinkle-sixteenths', title: 'Twinkle, Twinkle (a variation)', composer: 'Traditional; variation written for this course', chapter: 28, key: 'C', time: [4, 4], bpm: 60,
    rh: 'C4e C4e C4s D4s C4s D4s G4e G4e G4s A4s G4s F4s | A4e A4e A4s B4s C5s A4s G4h | F4e F4e F4s G4s F4s E4s E4e E4e E4s F4s E4s D4s | D4e D4e D4s E4s D4s B3s C4h | '
      + 'G4e G4q G4e F4e F4q F4e | E4e E4q E4e D4h | G4s A4s G4s A4s G4e G4e F4s G4s F4s G4s F4e F4e | E4e E4q E4e D4h | '
      + 'C4e C4e C4s D4s C4s D4s G4e G4e G4s A4s G4s F4s | A4e A4e A4s B4s C5s A4s G4h | F4e F4q F4e E4e E4q E4e | D4s E4s D4s E4s D4e B3e C4h',
    note: 'The tune you know, dressed up: sixteenths ("1 e and a") in the first lines, and syncopation (eighth, quarter, eighth) where the notes repeat.',
  },
  {
    id: 'yankee-doodle-a', title: 'Yankee Doodle (in A major)', composer: 'Traditional', chapter: 30, key: 'A', time: [4, 4], bpm: 90,
    rh: 'A4q A4q B4q C#5q | A4q C#5q B4q E4q | A4q A4q B4q C#5q | A4h G#4h | A4q A4q B4q C#5q | D5q C#5q B4q A4q | G#4q E4q F#4q G#4q | A4h A4h',
    lh: 'A2h E3h | A2h E3h | A2h C#3h | A2h E3h | A2h E3h | D3h A2h | E3w | A2w',
    note: 'Three sharps, F♯ C♯ G♯: A major. The G♯ just below home pulls up to A.',
  },
  {
    id: 'bach-prelude-c', title: 'Prelude in C (bars 1–15)', composer: 'J. S. Bach, BWV 846 (simplified: the left hand plays its two notes together)', chapter: 28, key: 'C', time: [4, 4], bpm: 60,
    rh: 're G4s C5s E5s G4s C5s E5s re G4s C5s E5s G4s C5s E5s | re A4s D5s F5s A4s D5s F5s re A4s D5s F5s A4s D5s F5s | re G4s D5s F5s G4s D5s F5s re G4s D5s F5s G4s D5s F5s | re G4s C5s E5s G4s C5s E5s re G4s C5s E5s G4s C5s E5s | re A4s E5s A5s A4s E5s A5s re A4s E5s A5s A4s E5s A5s | re F#4s A4s D5s F#4s A4s D5s re F#4s A4s D5s F#4s A4s D5s | re G4s D5s G5s G4s D5s G5s re G4s D5s G5s G4s D5s G5s | re E4s G4s C5s E4s G4s C5s re E4s G4s C5s E4s G4s C5s | re E4s G4s C5s E4s G4s C5s re E4s G4s C5s E4s G4s C5s | re D4s F#4s C5s D4s F#4s C5s re D4s F#4s C5s D4s F#4s C5s | re D4s G4s B4s D4s G4s B4s re D4s G4s B4s D4s G4s B4s | re E4s G4s C#5s E4s G4s C#5s re E4s G4s C#5s E4s G4s C#5s | re D4s A4s D5s D4s A4s D5s re D4s A4s D5s D4s A4s D5s | re D4s F4s B4s D4s F4s B4s re D4s F4s B4s D4s F4s B4s | re C4s G4s C5s C4s G4s C5s re C4s G4s C5s C4s G4s C5s | [E4 G4 C5]w',
    lh: '[C4 E4]h [C4 E4]h | [C4 D4]h [C4 D4]h | [B3 D4]h [B3 D4]h | [C4 E4]h [C4 E4]h | [C4 E4]h [C4 E4]h | [C4 D4]h [C4 D4]h | [B3 D4]h [B3 D4]h | [B3 C4]h [B3 C4]h | [A3 C4]h [A3 C4]h | [D3 A3]h [D3 A3]h | [G3 B3]h [G3 B3]h | [G3 Bb3]h [G3 Bb3]h | [F3 A3]h [F3 A3]h | [F3 Ab3]h [F3 Ab3]h | [E3 G3]h [E3 G3]h | [C3 G3]w',
    note: 'One broken chord per half bar, sixteenths all the way. Read each bar as one chord shape: the hand stays, only the shape changes.',
  },
  {
    id: 'pachelbel-canon', title: 'Canon in D (opening)', composer: 'J. Pachelbel (bass an octave higher)', chapter: 21, key: 'D', time: [4, 4], bpm: 70,
    rh: 'R | R | F#5q E5q D5q C#5q | B4q A4q B4q C#5q | D5q C#5q B4q A4q | G4q F#4q G4q E4q | '
      + 'D4e F#4e A4e G4e F#4e D4e F#4e E4e | D4e B3e D4e A4e G4e B4e A4e G4e | F#4e D4e E4e C#5e D5e F#5e A5e A4e | B4e G4e A4e F#4e D4e D5e D5q',
    lh: 'D4q A3q B3q F#3q | G3q D3q G3q A3q | D4q A3q B3q F#3q | G3q D3q G3q A3q | D4q A3q B3q F#3q | G3q D3q G3q A3q | D4q A3q B3q F#3q | G3q D3q G3q A3q | D4q A3q B3q F#3q | G3q D3q G3q A3q',
    note: 'The same eight bass notes over and over, while the melody above gets busier: first quarters, then eighths. Keep the bass steady.',
  },
];

/** Parse one hand into events [{beat, dur, rest, midi, spell, alter, clef, tie}], checking bar lines. */
export function parseHand(src, clef, ex, starts) {
  const toks = src.match(/\[[^\]]*\][^\s|]*|\|:|:\||\||\S+/g) ?? [];
  const events = [], marks = [];
  let beat = 0, dyn = null, slur = false;
  const lastNote = () => events.findLast(e => !e.rest);
  const barLen = b => { const i = starts.findLastIndex(s => s <= b + EPS); return (starts[i + 1] ?? ex.totalBeats ?? Infinity) - starts[i]; };
  for (const t of toks) {
    if (/^!(pp|p|mp|mf|f|ff)$/.test(t)) { dyn = t.slice(1); continue; }
    if (t === '(') { slur = true; continue; }
    if (t === ')') { const n = lastNote(); if (n) n.slurEnd = true; continue; }
    if (t === '[1' || t === '[2') { marks.push({ beat, volta: +t[1] }); continue; }
    if (t === 'Fine' || t === 'DC') { marks.push({ beat, [t === 'Fine' ? 'fine' : 'dc']: true }); continue; }
    if (t === '|:' || t === ':|') marks.push({ beat, [t === '|:' ? 'repStart' : 'repEnd']: true });
    if (t === '|' || t === '|:' || t === ':|') {
      if (!starts.some(s => Math.abs(s - beat) < EPS) && !(ex.pickup && Math.abs(beat - ex.pickup) < EPS)) throw new Error(`bar line at beat ${beat} is not at the end of a bar`);
      continue;
    }
    if (t === 'R') { const d = barLen(beat); events.push({ beat, dur: d, rest: true, clef }); beat += d; continue; }
    const m = /^(~?)(\[[^\]]+\]|r|[A-G][#bn]?-?\d)([whqes])(\.?)(\*?)$/.exec(t);
    if (!m) throw new Error(`can't read "${t}"`);
    const dur = LEN[m[3]] * (m[4] ? 1.5 : 1);
    if (m[2] === 'r') events.push({ beat, dur, rest: true, clef });
    else {
      const names = m[2].startsWith('[') ? m[2].slice(1, -1).trim().split(/\s+/) : [m[2]];
      for (const n of names) {
        const p = parseNote(n);
        events.push({ beat, dur, rest: false, midi: p.midi, spell: p.dia, alter: p.alter, clef, ...(m[1] ? { tie: true } : {}),
          ...(m[5] ? { stacc: true } : {}), ...(dyn ? { dynMark: dyn } : {}), ...(slur ? { slur: 'start' } : {}) });
      }
      dyn = null; slur = false;
    }
    beat += dur;
  }
  return { events, beats: beat, marks };
}

/**
 * A song as an exercise. hands: 'both' | 'rh' | 'lh'. bpm: the tempo to play it at (default: the song's).
 * Each bar's length is checked, so a typo in a song is caught by the tests, not by a player.
 */
export function parseSong(song, { hands = 'both', bpm = song.bpm } = {}) {
  const time = song.time ?? [4, 4], beatsPerBar = (time[0] * 4) / time[1], pickup = song.pickup ?? 0;
  const base = { song: song.id, title: song.title, bpm, key: song.fifths ?? KEYS[song.key] ?? 0, time, beatsPerBar, pickup, explicitRests: true };
  // the length comes from the right hand (or the left if that's all there is)
  const lenOf = src => parseHand(src, 'treble', { ...base, totalBeats: Infinity }, barStarts({ ...base, totalBeats: 1e4 })).beats;
  const total = lenOf(song.rh ?? song.lh);
  const ex = { ...base, totalBeats: total };
  const full = (total - pickup) / beatsPerBar;
  if (Math.abs(full - Math.round(full)) > EPS) throw new Error(`${song.id}: the last bar is not full (${total} beats)`);
  const starts = barStarts(ex);
  const parts = [];
  if (song.rh && hands !== 'lh') parts.push(parseHand(song.rh, 'treble', ex, starts));
  if (song.lh && hands !== 'rh') parts.push(parseHand(song.lh, 'bass', ex, starts));
  for (const p of parts) if (Math.abs(p.beats - total) > EPS) throw new Error(`${song.id}: the hands have different lengths (${p.beats} and ${total} beats)`);
  const barOf = b => starts.findLastIndex(s => s <= b + EPS);
  // bar sums: every bar must be full (the pickup bar is as long as the pickup)
  for (const p of parts) {
    for (const e of p.events) {
      const bar = barOf(e.beat);
      if (e.beat + e.dur > starts[bar + 1] + EPS) throw new Error(`${song.id}: a note crosses the bar line at beat ${starts[bar + 1]} (use a tie)`);
    }
  }
  const events = parts.flatMap(p => p.events)
    .map(e => ({ ...e, bar: barOf(e.beat) }))
    .sort((a, b) => a.beat - b.beat || (a.clef === b.clef ? 0 : a.clef === 'treble' ? -1 : 1) || (a.midi ?? 0) - (b.midi ?? 0));
  const staff = parts.length === 2 ? 'grand' : parts[0].events[0]?.clef ?? 'treble';
  // bar marks: a start repeat or an ending belongs to the bar starting there; an end repeat, Fine or D.C. to the bar ending there
  const barMarks = [];
  for (const mk of parts.flatMap(p => p.marks)) {
    const { beat, ...m } = mk, endsHere = m.repEnd || m.fine || m.dc;
    const bar = endsHere ? barOf(beat - 0.01) : barOf(beat + 0.01);
    Object.assign((barMarks[bar] ??= {}), m);
  }
  setDynamics(events);
  return { ...ex, staff, bars: starts.length - 1, events, hasLh: !!song.lh, hasRh: !!song.rh, ...(barMarks.length ? { barMarks } : {}) };
}

/** Every note gets the dynamic in force (e.dyn) from the last marking on its staff (none: mf, not checked). */
export function setDynamics(events) {
  const now = {};
  for (const e of events) { if (e.rest) continue; if (e.dynMark) now[e.clef] = e.dynMark; if (now[e.clef]) e.dyn = now[e.clef]; }
  return events;
}

/** A pseudo-chapter for a song, so the run and practice screens can use it. */
export function songChapter(song, ex) {
  const seen = new Map();
  for (const e of ex.events) if (!e.rest) seen.set(`${e.clef}:${e.midi}`, { midi: e.midi, clef: e.clef });
  return { song: true, songId: song.id, id: 'song:' + song.id, name: song.title, staff: ex.staff, items: [...seen.values()], tempos: [ex.bpm] };
}

/** How hard a piece is, 1 (beginner) to 5 (very hard), from the music itself: so imported MIDI files get one too. */
export const LEVELS = ['Beginner', 'Easy', 'Medium', 'Hard', 'Very hard'];
export function difficulty(ex) {
  const ev = ex.events.filter(e => !e.rest && !e.tie);
  if (!ev.length) return { level: 1, label: LEVELS[0], score: 0 };
  const secs = (ex.totalBeats * 60) / (ex.bpm || 80);
  const nps = ev.length / secs;                                                          // notes per second at full tempo
  const both = ev.some(e => e.clef === 'bass') && ev.some(e => e.clef === 'treble');      // two hands to read
  const chord = ev.length / new Set(ev.map(e => `${e.clef}:${e.beat}`)).size;             // notes per hand per onset
  const en = engrave(ex), acc = en.notes.filter(n => n?.acc).length / ev.length;          // written ♯ ♭ ♮
  let leap = 0, n = 0;
  for (const clef of ['treble', 'bass']) {
    const line = ev.filter(e => e.clef === clef);
    for (let i = 1; i < line.length; i++) { leap += Math.abs(line[i].midi - line[i - 1].midi); n++; }
  }
  leap = n ? leap / n : 0;
  const short = Math.min(...ev.map(e => e.dur));
  const score = nps + (both ? 0.6 : 0) + (chord - 1) * 0.6 + acc * 3 + Math.min(leap, 5) * 0.15
    + (short <= 0.25 + EPS ? 0.4 : short < 1 - EPS ? 0.15 : 0) + Math.abs(ex.key || 0) * 0.1;
  const level = score < 1.8 ? 1 : score < 2.8 ? 2 : score < 3.8 ? 3 : score < 5 ? 4 : 5;
  return { level, label: LEVELS[level - 1], score };
}
