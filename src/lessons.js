// Lessons: short cards that teach one thing and let you try it on the keyboard right away.
// Every card can be repeated ("Again") and you can go back; nothing is timed or scored.
import { StaffView } from './render.js';
import { KeyboardView } from './keyboard.js';
import { ghostTracker, hintUpdater } from './assist.js';
import { noteName, parseNote, defaultClef, KEYS } from './music.js';
import { parseSong } from './songs.js';
import { playable } from './notation.js';

// ---------- helpers for writing lessons ----------
const n = (name, clef, extra = {}) => { const p = parseNote(name); return { midi: p.midi, clef, ...(p.alter ? { spell: p.dia, alter: p.alter } : {}), ...extra }; };
const tr = (name, extra) => n(name, 'treble', extra);
const bs = (name, extra) => n(name, 'bass', extra);
const rh = (dur, extra = {}) => ({ midi: 71, clef: 'rhythm', dur, ...extra });
/** Real notation on a card (beams, dots, ties), written like a song: 'C4q C4e C4e | C4h.' */
const score = (text, time = [4, 4], kind = 'treble', lh = null) => ({ kind: lh ? 'grand' : kind, score: parseSong({ id: 'lesson', time, rh: text, ...(lh ? { lh } : {}) }) });
const both = (rhText, lhText, time = [4, 4]) => score(rhText, time, 'grand', lhText);
/** A score in a key ('G', 'F', ...): the key signature is drawn and accidentals follow it. */
const inKey = (key, rhText, lhText = null) => ({ kind: lhText ? 'grand' : 'treble', key, score: parseSong({ id: 'lesson', key, time: [4, 4], rh: rhText, ...(lhText ? { lh: lhText } : {}) }) });
const RHYTHM_SAY = 'Press any key to start: one bar of clicks, then play the rhythm as it reaches the blue line.';

// ---------- the tutorial (basics) ----------
export const BASICS = {
  title: 'Tutorial: the basics',
  cards: [
    { title: 'How lessons work', text: `<p>Read a little, then try it on the keyboard. Take as long as you like: every card has <b>Again</b>, and you can go <b>Back</b>.</p>
        <p>The keyboard at the bottom <b>always shows what you play</b>, with the note's name. The blue see-through note on the staff shows where your note is written.</p>
        <p>Try it: play any keys.</p>`,
      staff: { kind: 'grand', notes: [] }, task: { type: 'explore', count: 3 } },
    { title: 'The staff', text: `<p>Music is written on a <b>staff</b>: 5 lines with 4 spaces between them. A note sits either <b>on a line</b> (the line goes through it) or <b>in a space</b> (between two lines).</p>`,
      staff: { kind: 'treble', notes: [tr('E4', { label: 'line' }), tr('F4', { label: 'space' }), tr('G4', { label: 'line' }), tr('A4', { label: 'space' }), tr('B4', { label: 'line' }), tr('C5', { label: 'space' })] } },
    { title: 'High and low', text: `<p><b>Higher on the staff = higher sound = further right on the keyboard.</b> Lower on the staff = further left.</p>
        <p>Play some low keys and some high keys, and watch where the blue note appears.</p>`,
      staff: { kind: 'grand', notes: [] }, task: { type: 'explore', count: 5, distinct: true } },
    { title: 'Two staves, two hands', text: `<p>Piano music uses two staves joined together (the <b>grand staff</b>).</p>
        <p><b>Top staff</b>, marked with the <b>treble clef</b> 𝄞: higher notes, usually your <b>right hand</b>.<br>
        <b>Bottom staff</b>, marked with the <b>bass clef</b> 𝄢: lower notes, usually your <b>left hand</b>.</p>
        <p>The clef at the start of a staff tells you which notes its lines mean. You will learn the treble clef first.</p>`,
      staff: { kind: 'grand', notes: [tr('G4', { label: 'treble staff: right hand' }), bs('F3', { label: 'bass staff: left hand' })] } },
    { title: 'Middle C', text: `<p><b>Middle C</b> is the note between the two staves. It sits on its own short extra line, called a <b>ledger line</b>.</p>
        <p>On the keyboard: find a group of <b>two black keys</b> near the middle (often near the brand name). Middle C is the white key <b>just left</b> of them. It is marked in gold.</p>`,
      staff: { kind: 'treble', notes: [tr('C4', { label: 'middle C' })] }, hint: true,
      task: { type: 'play', seq: [tr('C4'), tr('C4'), tr('C4')], say: 'Play middle C three times.' } },
    { title: 'Steps and skips', text: `<p>From a line to the <b>next space</b> (or a space to the next line) is a <b>step</b>: the very next white key.</p>
        <p>From a line to the <b>next line</b> is a <b>skip</b>: jump over one white key.</p>`,
      staff: { kind: 'treble', notes: [] },
      task: { type: 'play', seq: [tr('C4', { label: 'C' }), tr('D4', { label: 'step' }), tr('C4', { label: 'C' }), tr('E4', { label: 'skip' })], say: 'Play C, step up to D, back to C, then skip up to E.', hintAll: true } },
    { title: 'You know the basics', text: `<p>That's everything you need to start. Each chapter has its own short lesson before you practise.</p>
        <p>You can replay this tutorial any time (<b>Tutorial</b> on the main screen), or use <b>Free play</b> to explore the keyboard and staff for as long as you like.</p>`,
      final: true },
  ],
};

// ---------- one lesson per chapter ----------
export const LESSONS = {
  0: {
    title: 'Lesson: note lengths and rhythm',
    cards: [
      { title: 'Bars and beats', text: `<p>Music is read <b>left to right</b>, like text. <b>Bar lines</b> (the vertical lines) cut it into <b>bars</b>.</p>
          <p>The <b>4 over 4</b> at the start is the <b>time signature</b>: every bar has <b>4 beats</b>. Count them: "1, 2, 3, 4".</p>
          <p>In this chapter <b>any key counts</b>. Only the rhythm matters.</p>`,
        staff: { kind: 'rhythm', notes: [rh(1), rh(1), rh(2), rh(4)] } },
      { title: 'The parts of a note', text: `<p>A note has a round <b>head</b>. Most notes also have a <b>stem</b>: the thin line coming out of the head.</p>
          <p>The head <b>filled</b> or <b>hollow</b>, with or without a stem, tells you <b>how long</b> the note lasts.</p>
          <p>A stem can point <b>up or down</b>. That changes nothing about how you play it: notes low on the staff get their stem up, high notes get it down, just so it fits neatly.</p>`,
        staff: { kind: 'treble', notes: [tr('E4', { label: 'stem up' }), tr('C5', { label: 'stem down' }), tr('G4', { dur: 4, label: 'no stem' })] } },
      { title: 'Quarter note: 1 beat', text: `<p>A <b>filled head with a stem</b> is a <b>quarter note</b>. It lasts <b>1 beat</b>.</p><p>Press any key and let go when the counter has said "1".</p>`,
        staff: { kind: 'rhythm', notes: [rh(1, { label: '1 beat' })] }, task: { type: 'hold', beats: 1 } },
      { title: 'Half note: 2 beats', text: `<p>A <b>hollow head with a stem</b> is a <b>half note</b>. It lasts <b>2 beats</b>: hold the key through "1, 2".</p>`,
        staff: { kind: 'rhythm', notes: [rh(2, { label: '2 beats' })] }, task: { type: 'hold', beats: 2 } },
      { title: 'Whole note: 4 beats', text: `<p>A <b>hollow head without a stem</b> is a <b>whole note</b>. It fills a whole bar: <b>4 beats</b>. Hold it through "1, 2, 3, 4".</p>`,
        staff: { kind: 'rhythm', notes: [rh(4, { label: '4 beats' })] }, task: { type: 'hold', beats: 4 } },
      { title: 'Rests: silent beats', text: `<p>A <b>rest</b> means: <b>don't play</b>, stay silent for that long.</p>
          <p><b>Quarter rest</b> (the zig-zag): 1 silent beat. <b>Half rest</b> (a block sitting <i>on</i> the line, like a hat): 2 beats. <b>Whole rest</b> (a block hanging <i>under</i> the line, like a hole): 4 beats.</p>`,
        staff: { kind: 'rhythm', notes: [rh(1, { rest: true, label: '1 beat' }), rh(2, { rest: true, label: '2 beats' }), rh(4, { rest: true, label: '4 beats' })] } },
      { title: 'How a run works', text: `<p>First you hear <b>2 bars of clicks</b> (count along: 1 2 3 4, 1 2 3 4). Then the music slides towards the <b>blue line</b>.</p>
          <p><b>Play when a note touches the blue line.</b> Hold long notes, stay silent on rests, and <b>keep going after mistakes</b>.</p>
          <p>Marks you will see: <span style="color:#7cc4f0">blue tick</span> = good, <span style="color:#E69F00">amber dash</span> = a bit early or late, <span style="color:#ff8a4c">✕</span> = wrong key, <span style="color:#ff8a4c">dashed circle</span> = missed.</p>`,
        final: true },
    ],
  },
  1: {
    title: 'Lesson: middle C',
    cards: [
      { title: 'Middle C on the treble staff', text: `<p>Middle C sits <b>below</b> the treble staff on a short <b>ledger line</b>: an extra line for notes that don't fit on the staff.</p>
          <p>On the keyboard it is the white key just left of the two black keys near the middle (gold).</p>`,
        staff: { kind: 'treble', notes: [tr('C4', { label: 'middle C' })] }, hint: true },
      { title: 'Your right hand', text: `<p>Fingers are numbered: <b>1 = thumb</b>, 2 = pointer, 3 = middle, 4 = ring, 5 = little finger.</p>
          <p>Put your <b>right thumb (1) on middle C</b>. Keep the other fingers resting on the next white keys.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4'), tr('C4'), tr('C4'), tr('C4')], say: 'Play middle C four times with your thumb.' } },
      { title: 'Same note, different lengths', text: `<p>In this chapter every note is middle C, so you can focus on <b>how long</b> each one is: whole note 4 beats, half note 2, quarter note 1.</p>`,
        staff: { kind: 'treble', notes: [tr('C4', { dur: 4, label: '4' }), tr('C4', { dur: 2, label: '2' }), tr('C4', { label: '1' }), tr('C4', { label: '1' })] }, final: true },
    ],
  },
  2: {
    title: 'Lesson: D and E',
    cards: [
      { title: 'D: hanging under the staff', text: `<p><b>D</b> is one step above C. It sits in the space <b>just below</b> the staff, hanging under the bottom line. Play it with finger 2.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'C' }), tr('D4', { label: 'D' }), tr('C4', { label: 'C' }), tr('D4', { label: 'D' })], say: 'C, D, C, D.' } },
      { title: 'E: on the bottom line', text: `<p><b>E</b> is the next step: it sits <b>on the bottom line</b> of the staff. Finger 3.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'C' }), tr('D4', { label: 'D' }), tr('E4', { label: 'E' })], say: 'Walk up: C, D, E.' } },
      { title: 'Now read them', text: `<p>Ledger line = C. Hanging under the staff = D. On the bottom line = E.</p><p>No gold keys this time: read each note.</p>`,
        staff: { kind: 'treble', notes: [] },
        task: { type: 'play', seq: ['E4', 'D4', 'C4', 'D4', 'E4', 'C4'].map(x => tr(x)), say: 'Read and play.' } },
    ],
  },
  3: {
    title: 'Lesson: F and G',
    cards: [
      { title: 'F: the first space', text: `<p><b>F</b> is one step above E: the <b>first space</b> inside the staff. Finger 4.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('E4', { label: 'E' }), tr('F4', { label: 'F' }), tr('E4', { label: 'E' }), tr('F4', { label: 'F' })], say: 'E, F, E, F.' } },
      { title: 'G: the line the clef curls around', text: `<p><b>G</b> sits on the <b>second line</b>. The treble clef curls around exactly this line: that's why it's also called the <b>G clef</b>. G is a <b>landmark</b>: a note you'll know by sight. Finger 5.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('F4', { label: 'F' }), tr('G4', { label: 'G' }), tr('F4', { label: 'F' }), tr('G4', { label: 'G' })], say: 'F, G, F, G.' } },
      { title: 'The C position', text: `<p>One finger per key: <b>C D E F G = fingers 1 2 3 4 5</b>. This hand position is where most beginner music lives.</p>`,
        staff: { kind: 'treble', notes: [] },
        task: { type: 'play', seq: ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4'].map(x => tr(x)), say: 'Up and down: read each note.' } },
    ],
  },
  4: {
    title: 'Lesson: up to high C',
    cards: [
      { title: 'Skips', text: `<p>From now on notes can <b>skip</b>: line to the next line, or space to the next space. On the keyboard you jump over one white key.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [tr('C4', { label: 'line' }), tr('E4', { label: 'line' }), tr('G4', { label: 'line' })], say: 'C, E, G: line, line, line. Each is a skip.' } },
      { title: 'A and B', text: `<p><b>A</b> is the second space, <b>B</b> is the middle line.</p><p>In the C position your little finger (5) is on G, so A and B are out of reach. For now just play them; the next cards show which fingers to use.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('G4', { label: 'G' }), tr('A4', { label: 'A' }), tr('B4', { label: 'B' })], say: 'G, A, B.' } },
      { title: 'High C: a landmark', text: `<p><b>C5</b> is in the <b>third space</b>. It's the C one octave (8 white keys) above middle C. Another landmark.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'middle C' }), tr('C5', { label: 'high C' }), tr('C4'), tr('C5')], say: 'Middle C, high C, and again.' } },
      { title: 'Eight notes, five fingers', text: `<p>Fingering is not optional: good fingering lets your hand find notes <b>without looking</b>, and that is what makes reading at tempo possible.</p>
          <p>Going <b>up</b> from middle C: play C D E with fingers <b>1 2 3</b>. Then pass your <b>thumb under</b> your hand onto F, and go on F G A B C with <b>1 2 3 4 5</b>.</p>
          <p>The small numbers under the notes are the fingers.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [['C4', 1], ['D4', 2], ['E4', 3], ['F4', '1 (thumb under)'], ['G4', 2], ['A4', 3], ['B4', 4], ['C5', 5]].map(([n, f]) => tr(n, { label: String(f) })), say: 'Up the octave: 1 2 3, thumb under, 1 2 3 4 5.' } },
      { title: 'Coming back down', text: `<p>Going <b>down</b> from high C it's the mirror: C B A G F with <b>5 4 3 2 1</b>, then <b>cross finger 3 over</b> your thumb onto E, and finish E D C with <b>3 2 1</b>.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [['C5', 5], ['B4', 4], ['A4', 3], ['G4', 2], ['F4', 1], ['E4', '3 (over)'], ['D4', 2], ['C4', 1]].map(([n, f]) => tr(n, { label: String(f) })), say: 'Down the octave: 5 4 3 2 1, cross 3 over, 3 2 1.' } },
      { title: 'Fingers in real music', text: `<p>In real pieces the notes jump around, so there isn't one fixed fingering for every tune. Use these rules:</p>
          <p>1. <b>Look ahead</b> a few notes and put your hand where they fit under your fingers.<br>
          2. Melody stays low (C to G)? Stay in the <b>C position</b>: 1 on C.<br>
          3. Melody goes high (G to high C)? Move your hand so <b>1 is on F</b> (F G A B C = 1 2 3 4 5).<br>
          4. Moving through in one run? <b>Thumb under</b> going up, <b>3 over</b> going down.</p>
          <p>Printed music often writes small finger numbers above the notes. When it does, follow them.</p>` },
      { title: 'Read the octave', text: `<p>All of them, from high C down to middle C. This time there are no gold keys: <b>read</b> each note. The numbers are your fingers (the same as on the card before).</p>`,
        staff: { kind: 'treble', notes: [] },
        task: { type: 'play', seq: [['C5', 5], ['B4', 4], ['A4', 3], ['G4', 2], ['F4', 1], ['E4', 3], ['D4', 2], ['C4', 1]].map(([n, f]) => tr(n, { label: String(f) })), say: 'Read and play: 5 4 3 2 1, cross 3 over, 3 2 1.' } },
    ],
  },
  5: {
    title: 'Lesson: the bass clef',
    cards: [
      { title: 'The bass clef', text: `<p>The <b>bass clef</b> 𝄢 is for lower notes, usually your <b>left hand</b>. Its lines mean <b>different notes</b> than in the treble clef.</p>
          <p>Its two dots sit around the <b>4th line</b>: that line is <b>F</b> (below middle C). That's why it's also called the <b>F clef</b>.</p>`,
        staff: { kind: 'bass', notes: [bs('F3', { label: 'F (between the dots)' })] } },
      { title: 'Low C', text: `<p><b>C3</b> sits in the <b>second space</b> of the bass staff. It's the C one octave below middle C.</p>
          <p>Put your <b>left little finger (5)</b> on it.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('C3', { label: 'C' }), bs('C3'), bs('C3')], say: 'Play low C three times with your left little finger.' } },
      { title: 'D and E', text: `<p><b>D</b> is the <b>middle line</b> (finger 4), <b>E</b> is the <b>third space</b> (finger 3). Steps again: space, line, space.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('C3', { label: 'C' }), bs('D3', { label: 'D' }), bs('E3', { label: 'E' })], say: 'C, D, E.' } },
      { title: 'Now read them', text: `<p>No gold keys: read each note.</p>`,
        staff: { kind: 'bass', notes: [] },
        task: { type: 'play', seq: ['E3', 'D3', 'C3', 'D3', 'E3', 'C3'].map(x => bs(x)), say: 'Read and play.' } },
    ],
  },
  6: {
    title: 'Lesson: bass F and G',
    cards: [
      { title: 'F: between the dots', text: `<p><b>F</b> is the <b>4th line</b>, right between the two dots of the bass clef. A landmark. Finger 2.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('E3', { label: 'E' }), bs('F3', { label: 'F' }), bs('E3'), bs('F3')], say: 'E, F, E, F.' } },
      { title: 'G: the top space', text: `<p><b>G</b> is the <b>top space</b>. Thumb (1). Now your left hand covers C D E F G with fingers 5 4 3 2 1.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('F3', { label: 'F' }), bs('G3', { label: 'G' }), bs('F3'), bs('G3')], say: 'F, G, F, G.' } },
      { title: 'Read the position', text: `<p>Up and down in the bass clef.</p>`,
        staff: { kind: 'bass', notes: [] },
        task: { type: 'play', seq: ['C3', 'D3', 'E3', 'F3', 'G3', 'F3', 'E3', 'D3', 'C3'].map(x => bs(x)), say: 'Read and play.' } },
    ],
  },
  7: {
    title: 'Lesson: both staves',
    cards: [
      { title: 'Both hands ready', text: `<p><b>Right thumb on middle C</b> (top staff), <b>left little finger on low C</b> (bottom staff). In this chapter the music <b>passes between your hands</b>, two bars at a time.</p>
          <p>Always check <b>which staff</b> a note is on: that tells you which hand plays it.</p>`,
        staff: { kind: 'grand', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'right' }), bs('C3', { label: 'left' }), tr('C4'), bs('C3')], say: 'Right, left, right, left.' } },
      { title: 'Read across both staves', text: `<p>Three notes in each hand.</p>`,
        staff: { kind: 'grand', notes: [] },
        task: { type: 'play', seq: [tr('C4'), tr('D4'), tr('E4'), bs('E3'), bs('D3'), bs('C3')], say: 'Read and play.' } },
    ],
  },
  8: {
    title: 'Lesson: landmarks',
    cards: [
      { title: 'Landmarks', text: `<p><b>Landmarks</b> are notes you recognise instantly. Every other note you read as a <b>step or skip from the nearest landmark</b>. That's how good readers read fast.</p>`,
        staff: { kind: 'grand', notes: [bs('C3', { label: 'C3' }), bs('F3', { label: 'F3' }), tr('C4', { label: 'middle C' }), tr('G4', { label: 'G4' }), tr('C5', { label: 'C5' })] } },
      { title: 'Middle C, written two ways', text: `<p>Middle C can be written <b>under the treble staff</b> or <b>above the bass staff</b>, each time on its own ledger line. It's the <b>same key</b>.</p>`,
        staff: { kind: 'grand', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'treble' }), bs('C4', { label: 'bass' })], say: 'Both are middle C.' } },
      { title: 'Jump between landmarks', text: `<p>No hints: find each one.</p>`,
        staff: { kind: 'grand', notes: [] },
        task: { type: 'play', seq: [bs('C3'), bs('F3'), tr('C4'), tr('G4'), tr('C5'), bs('C4')], say: 'Read and play.' } },
    ],
  },
  9: {
    title: 'Lesson: eighth notes',
    cards: [
      { title: 'Half a beat', text: `<p>A <b>quarter note</b> lasts 1 beat. An <b>eighth note</b> lasts <b>half a beat</b>: two eighths fit in one beat.</p>
          <p>Eighths next to each other are joined by a <b>beam</b> (the thick line). An eighth on its own has a <b>flag</b> instead. Same length.</p>
          <p>Count the beats "<b>1 and 2 and 3 and 4 and</b>": a quarter takes "1 and", an eighth pair is "1" and "and".</p>`,
        staff: score('G4q G4e G4e G4e G4e G4q') },
      { title: 'Play it: 1 and 2 and', text: `<p>Any key counts here: only the rhythm. Two quarters, then an eighth pair, then a quarter.</p><p>Count out loud with the clicks: "1, 2, 3 and 4".</p>`,
        staff: score('C4q C4q C4e C4e C4q'), task: { type: 'rhythm', bpm: 70, say: RHYTHM_SAY } },
      { title: 'More eighths', text: `<p>Four eighths in a row: "1 and 2 and". Keep them even, like a ticking clock.</p>`,
        staff: score('C4e C4e C4e C4e C4q C4q | C4e C4e C4q C4e C4e C4q'), task: { type: 'rhythm', bpm: 70, say: RHYTHM_SAY } },
      { title: 'Eighths with notes', text: `<p>Now read the notes too: steps up and down, two in a beat. Eighths usually move by step, so read the <b>direction</b> (up or down) and keep going.</p>`,
        staff: score('C4e D4e E4e F4e G4q G4q | G4e F4e E4e D4e C4h'), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'The eighth rest', text: `<p>The <b>eighth rest</b> looks like a 7 with a dot: silent for half a beat. Here it is on the "and" of beat 2: play "1, 2" and stay silent on "and".</p>`,
        staff: score('C4q C4e re C4h'), task: { type: 'rhythm', bpm: 70, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>In this chapter the music has eighth pairs among the quarters. Read <b>a beat at a time</b>: one quarter, or one beamed pair.</p>
          <p>The tempos start lower (50 BPM): eighths come twice as fast as the beat.</p>`, final: true },
    ],
  },
  10: {
    title: 'Lesson: three-four time',
    cards: [
      { title: 'Three beats in a bar', text: `<p>The time signature <b>3 over 4</b> means <b>3 beats</b> in every bar (each beat a quarter note). Count "<b>ONE</b> two three, <b>ONE</b> two three": the first beat is the strongest. That's the waltz.</p>
          <p>The click on beat 1 is the higher one.</p>`,
        staff: score('C4q D4q E4q | F4h E4q | D4h.', [3, 4]) },
      { title: 'The dotted half note: 3 beats', text: `<p>A <b>dot</b> after a note makes it half as long again. A half note is 2 beats, so a <b>dotted half</b> is 2 + 1 = <b>3 beats</b>: it fills a 3/4 bar.</p>`,
        staff: score('C4h C4q | C4q C4q C4q | C4h.', [3, 4]), task: { type: 'rhythm', bpm: 80, say: RHYTHM_SAY } },
      { title: 'A waltz', text: `<p>Read the notes and keep the "ONE two three".</p>`,
        staff: score('E4q F4q G4q | G4h E4q | F4q E4q D4q | C4h.', [3, 4]), task: { type: 'rhythm', pitch: true, bpm: 70, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>In this chapter the melody passes between your hands, in 3/4. Watch the time signature at the start: from now on it isn't always 4.</p>`, final: true },
    ],
  },
  11: {
    title: 'Lesson: dots and ties',
    cards: [
      { title: 'The dot', text: `<p>A dot adds <b>half the note again</b>. Dotted half note: 2 + 1 = 3 beats. <b>Dotted quarter</b>: 1 + ½ = <b>1½ beats</b>.</p>
          <p>A dotted quarter is usually followed by an eighth, so together they make 2 beats: "<b>1 (2) and</b>": play on 1, hold through 2, play on the "and".</p>`,
        staff: score('C4h. C4q | C4q. C4e C4h') },
      { title: 'Play the dotted rhythm', text: `<p>Long-short, long-short. Count "1, 2 and, 3, 4".</p>`,
        staff: score('C4q. C4e C4q C4q | C4q. C4e C4h'), task: { type: 'rhythm', bpm: 60, say: RHYTHM_SAY } },
      { title: 'Ties', text: `<p>A <b>tie</b> is a curve joining two notes of the <b>same pitch</b>. They become one note: <b>play it once</b> and hold it for both lengths.</p>
          <p>Ties are used when a note is too long for what is left of the bar (it continues over the bar line), or to keep beat 3 visible in the middle of a 4/4 bar.</p>
          <p>(A curve joining <i>different</i> notes is a slur: play them smoothly. That comes later.)</p>`,
        staff: score('D4q E4q ~E4q D4q | C4h ~C4h') },
      { title: 'Play through the tie', text: `<p>Don't play the tied note again: keep holding.</p>`,
        staff: score('C4q C4q E4h | ~E4q D4q C4h'), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>In this chapter: dotted quarters and eighths, dotted halves, and ties. For a tie, the second note is <b>not</b> played.</p>`, final: true },
    ],
  },
  12: {
    title: 'Lesson: high treble',
    cards: [
      { title: 'Above the staff', text: `<p>The top line of the treble staff is <b>F5</b>. Above it the notes keep going, line, space, line:</p>
          <p><b>G5</b> sits in the space <b>just above</b> the top line: a new <b>landmark</b>. <b>A5</b> gets its own <b>ledger line</b> above the staff, like middle C does below.</p>`,
        staff: { kind: 'treble', notes: [tr('F5', { label: 'F: top line' }), tr('G5', { label: 'G: above' }), tr('A5', { label: 'A: ledger' })] } },
      { title: 'A new hand position', text: `<p>Move your right hand up an octave: <b>thumb (1) on high C</b>, the third space. Then C D E F G = fingers 1 2 3 4 5, just like the C position, one octave higher.</p>
          <p>D is the 4th line, E the top space.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C5', { label: '1' }), tr('D5', { label: '2' }), tr('E5', { label: '3' }), tr('F5', { label: '4' }), tr('G5', { label: '5' })], say: 'C D E F G, fingers 1 to 5.' } },
      { title: 'Up to A', text: `<p>A5 is one step above G5: stretch finger 5 up, or move the hand. It's on the ledger line.</p>`,
        staff: { kind: 'treble', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('G5', { label: 'G' }), tr('A5', { label: 'A' }), tr('G5'), tr('A5'), tr('F5', { label: 'F' })], say: 'G, A, G, A, F.' } },
      { title: 'Read from the landmarks', text: `<p>No gold keys. Find each note from its nearest landmark: <b>high C</b> (third space) or <b>G5</b> (just above the staff).</p>`,
        staff: { kind: 'treble', notes: [] },
        task: { type: 'play', seq: ['C5', 'E5', 'G5', 'A5', 'F5', 'D5', 'C5'].map(x => tr(x)), say: 'Read and play.' } },
    ],
  },
  13: {
    title: 'Lesson: low bass',
    cards: [
      { title: 'Below low C', text: `<p>Low C is the second space of the bass staff. Below it, step by step: <b>B2</b> on the second line, <b>A2</b> in the first space, <b>G2</b> on the <b>bottom line</b>, and <b>F2</b> hanging <b>just under</b> the staff.</p>
          <p>F2 is a <b>landmark</b>: the F an octave below the F line between the clef's dots.</p>`,
        staff: { kind: 'bass', notes: [bs('C3', { label: 'C' }), bs('B2', { label: 'B' }), bs('A2', { label: 'A' }), bs('G2', { label: 'G' }), bs('F2', { label: 'F2' })] } },
      { title: 'Walk down', text: `<p>Left hand: <b>thumb (1) on C3</b>, then B A G F = fingers 2 3 4 5.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('C3', { label: '1' }), bs('B2', { label: '2' }), bs('A2', { label: '3' }), bs('G2', { label: '4' }), bs('F2', { label: '5' })], say: 'C, B, A, G, F.' } },
      { title: 'Two Fs', text: `<p>The F line (F3, between the dots) and F2 under the staff are an <b>octave</b> apart: eight white keys, the same letter.</p>`,
        staff: { kind: 'bass', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('F3', { label: 'F line' }), bs('F2', { label: 'F2' }), bs('F3'), bs('F2')], say: 'High F, low F, and again.' } },
      { title: 'Read them', text: `<p>No gold keys. Landmarks: <b>F2</b> under the staff, <b>C3</b> second space, <b>F3</b> between the dots.</p>`,
        staff: { kind: 'bass', notes: [] },
        task: { type: 'play', seq: ['C3', 'A2', 'F2', 'G2', 'B2', 'D3', 'C3'].map(x => bs(x)), say: 'Read and play.' } },
    ],
  },
  14: {
    title: 'Lesson: the middle ledger lines',
    cards: [
      { title: 'One key, two places', text: `<p>Notes near middle C can be written on <b>either staff</b>. Which staff tells you which <b>hand</b> plays it, not which key.</p>
          <p>Under the treble staff: middle C on its ledger line, <b>B3</b> just under it, <b>A3</b> on a second ledger line. Above the bass staff: middle C on its ledger line, <b>D4</b> just above it, <b>E4</b> on a second ledger line.</p>`,
        staff: { kind: 'grand', notes: [tr('A3', { label: 'A3' }), tr('B3', { label: 'B3' }), tr('C4', { label: 'C4' }), bs('C4', { label: 'C4' }), bs('D4', { label: 'D4' }), bs('E4', { label: 'E4' })] } },
      { title: 'Right hand, going down', text: `<p>Right thumb on middle C, then cross finger 2 over to B3 and 3 to A3 (or move the hand).</p>`,
        staff: { kind: 'grand', notes: [] }, hint: true,
        task: { type: 'play', seq: [tr('C4', { label: 'C' }), tr('B3', { label: 'B' }), tr('A3', { label: 'A' }), tr('B3'), tr('C4')], say: 'C, B, A, B, C in the right hand.' } },
      { title: 'Left hand, going up', text: `<p>Left thumb on middle C, then D4 and E4 above it: the left hand reaching into the right hand's area.</p>`,
        staff: { kind: 'grand', notes: [] }, hint: true,
        task: { type: 'play', seq: [bs('C4', { label: 'C' }), bs('D4', { label: 'D' }), bs('E4', { label: 'E' }), bs('D4'), bs('C4')], say: 'C, D, E, D, C in the left hand.' } },
      { title: 'Same key, two ways', text: `<p>Each pair below is the <b>same key</b>, written on the other staff. Read the ledger lines: count them from the staff.</p>`,
        staff: { kind: 'grand', notes: [] },
        task: { type: 'play', seq: [tr('D4'), bs('D4'), tr('B3'), bs('B3'), tr('E4'), bs('E4'), tr('A3'), bs('A3')], say: 'Read and play: each pair is one key.' } },
    ],
  },
  15: {
    title: 'Lesson: intervals as shapes',
    cards: [
      { title: 'Read the gap', text: `<p>Fast readers don't name every note. They read the <b>first</b> note, then the <b>gap</b> to the next one, and move their hand by that much. The gap is called an <b>interval</b>.</p>
          <p>Count letters, including both ends: C to D is a <b>2nd</b>, C to E a <b>3rd</b>, C to F a <b>4th</b>, C to G a <b>5th</b>.</p>`,
        staff: { kind: 'treble', notes: [tr('C4', { label: 'C' }), tr('D4', { label: '2nd' }), tr('E4', { label: '3rd' }), tr('F4', { label: '4th' }), tr('G4', { label: '5th' })] } },
      { title: '2nds and 3rds', text: `<p><b>2nd</b>: line to the <b>next space</b> (they touch): the next key, the next finger.</p>
          <p><b>3rd</b>: line to the <b>next line</b>, or space to the next space: skip one key and one finger.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [tr('E4', { label: 'start' }), tr('F4', { label: '2nd up' }), tr('A4', { label: '3rd up' }), tr('G4', { label: '2nd down' }), tr('E4', { label: '3rd down' })], say: 'Move by the gap: 2nd, 3rd, 2nd, 3rd.' } },
      { title: '4ths and 5ths', text: `<p><b>4th</b>: line to space (or space to line) with <b>one line in between</b>. <b>5th</b>: line to line with <b>one line in between</b> (or space to space with one space between): thumb to little finger in a five-finger position.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [tr('C4', { label: 'start' }), tr('G4', { label: '5th up' }), tr('D4', { label: '4th down' }), tr('A4', { label: '5th up' }), tr('E4', { label: '4th down' })], say: '5th, 4th, 5th, 4th.' } },
      { title: 'Same shapes in the bass', text: `<p>The shapes don't depend on the clef: a 3rd is line to line on any staff.</p>`,
        staff: { kind: 'bass', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [bs('C3', { label: 'start' }), bs('E3', { label: '3rd' }), bs('G3', { label: '3rd' }), bs('C3', { label: '5th down' }), bs('F3', { label: '4th up' })], say: 'Read the gaps.' } },
      { title: 'Read by shape', text: `<p>No gold keys. Read only the first note by name, then every other note by its gap from the one before.</p>`,
        staff: { kind: 'grand', notes: [] },
        task: { type: 'play', seq: [tr('C4'), tr('G4'), tr('E4'), tr('A4'), tr('D4'), bs('G3'), bs('C3'), bs('F3'), bs('A3')], say: 'Read and play.' } },
    ],
  },
  16: {
    title: 'Lesson: hands together',
    cards: [
      { title: 'Read up and down, too', text: `<p>Until now one hand played at a time. Now <b>both hands play together</b>. Notes lined up <b>one above the other</b> (on the same beat) are played <b>at the same moment</b>, even when they are on different staves.</p>
          <p>Read music like this: across, as before, and at every beat also <b>down</b>: what does the right hand play, and the left?</p>`,
        staff: both('E4q F4q G4h | E4q D4q C4h', 'C3w | G3h C3h') },
      { title: 'The left hand holds', text: `<p>In this chapter the left hand plays <b>long notes</b> (whole and half notes) while the right hand plays the tune. Press the left note <b>with</b> the right one, then keep holding it while the right hand moves on.</p>
          <p>Hands: right thumb on middle C, left little finger on low C.</p>`,
        staff: both('C4q D4q E4q F4q | G4w', 'C3w | G3w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Two long notes a bar', text: `<p>Now the left hand changes in the middle of the bar, on beat 3: <b>together with</b> the right hand's note there.</p>`,
        staff: both('E4q E4q F4q G4q | G4q F4q E4h', 'C3h G3h | C3h C3h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Tips: read the <b>left hand first</b> when it changes (it's slower), then the melody. If it's hard, use <b>Practice</b>: it waits until you have played <b>both notes</b> of each beat.</p>
          <p>You need a MIDI keyboard for this part: computer keys can't play two octaves at once.</p>`, final: true },
    ],
  },
  17: {
    title: 'Lesson: both hands moving',
    cards: [
      { title: 'Both hands moving', text: `<p>Now the left hand plays quarter notes too. On many beats you play <b>two notes at once</b>, one per hand. Read each beat <b>as one picture</b>: top note and bottom note together.</p>`,
        staff: both('C4q D4q E4q F4q | G4h G4h', 'C3q D3q E3q F3q | G3h C3h') },
      { title: 'Same direction', text: `<p><b>Parallel motion</b>: both hands move the same way. Here they play the same notes an octave apart: same fingers in a mirror (right 1 2 3 4 5, left 5 4 3 2 1).</p>`,
        staff: both('C4q D4q E4q F4q | G4q F4q E4q D4q | C4w', 'C3q D3q E3q F3q | G3q F3q E3q D3q | C3w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Opposite directions', text: `<p><b>Contrary motion</b>: the hands move <b>away from each other</b> and back. Right thumb on middle C, left thumb on G3: the hands move apart, then come back together.</p>`,
        staff: both('C4q D4q E4q F4q | E4q D4q C4h', 'G3q F3q E3q D3q | E3q F3q G3h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>In this chapter the left hand moves with the melody, sometimes together, sometimes in turns. Keep your eyes on the music: your hands know where the keys are.</p>
          <p>Practice first (it waits for both notes), then Play.</p>`, final: true },
    ],
  },
  18: {
    title: 'Lesson: sharps, flats and naturals',
    cards: [
      { title: 'The black keys', text: `<p>So far every note was a white key. The black keys get their names from their white neighbours:</p>
          <p><b>♯ sharp</b>: the very next key to the <b>right</b> (up). F♯ is the black key just right of F.<br>
          <b>♭ flat</b>: the very next key to the <b>left</b> (down). B♭ is the black key just left of B.</p>
          <p>The sign is written <b>in front of</b> the note, on the same line or space.</p>`,
        staff: { kind: 'treble', notes: [tr('F4', { label: 'F' }), tr('F#4', { label: 'F♯' }), tr('B4', { label: 'B' }), tr('Bb4', { label: 'B♭' })] } },
      { title: 'Find them', text: `<p>Play each pair: the white key, then its sharp or flat.</p>`,
        staff: { kind: 'treble', notes: [] }, hintAll: true,
        task: { type: 'play', seq: [tr('F4'), tr('F#4'), tr('C4'), tr('C#4'), tr('B4'), tr('Bb4')], say: 'F, F♯, C, C♯, B, B♭.' } },
      { title: 'Until the bar line', text: `<p>An accidental lasts <b>until the end of the bar</b>: a second F in the same bar is F♯ too, without a new sign. The <b>♮ natural</b> cancels it: back to the white key.</p>
          <p>A new bar starts fresh: there you need a new ♯ to play F♯ again.</p>`,
        staff: score('F#4q G4q Fn4q E4q | F#4q E4q D4h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Read them', text: `<p>No gold keys. Watch for the signs in front of the notes.</p>`,
        staff: { kind: 'treble', notes: [] },
        task: { type: 'play', seq: ['C4', 'C#4', 'D4', 'F#4', 'G4', 'Bb4', 'A4', 'F4'].map(x => tr(x)), say: 'Read and play.' } },
    ],
  },
  19: {
    title: 'Lesson: G major',
    cards: [
      { title: 'A key signature', text: `<p>The <b>♯ next to the clef</b>, on the F line, is a <b>key signature</b>: <b>every F is F♯</b>, in every bar and every octave, without a sign by each note.</p>
          <p>One sharp means the key of <b>G major</b>: the music feels at home on G and usually ends there.</p>`,
        staff: inKey('G', 'G4q A4q B4q C5q | D5q C5q B4q A4q | B4q A4q F#4q A4q | G4w') },
      { title: 'The G major scale', text: `<p>G A B C D E F♯ G. Right hand: <b>G A B with 1 2 3</b>, thumb under to <b>C</b>, then <b>D E F♯ G with 2 3 4 5</b>.</p>`,
        staff: { kind: 'treble', notes: [], key: 'G' }, hintAll: true,
        task: { type: 'play', seq: [['G4', 1], ['A4', 2], ['B4', 3], ['C5', '1'], ['D5', 2], ['E5', 3], ['F#5', 4], ['G5', 5]].map(([x, f]) => tr(x, { label: String(f) })), say: 'Up the scale: 1 2 3, thumb under, 1 2 3 4 5.' } },
      { title: 'Both hands in G', text: `<p>The left hand plays G and D under the melody. Remember: <b>F means F♯</b>.</p>`,
        staff: inKey('G', 'B4q A4q G4h | A4q F#4q G4h', 'G2w | D3h G2h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Look at the key signature <b>before</b> you start reading. In this chapter both hands play in G major, and every F is F♯.</p>`, final: true },
    ],
  },
  20: {
    title: 'Lesson: F major',
    cards: [
      { title: 'One flat', text: `<p>A <b>♭ on the B line</b> next to the clef: <b>every B is B♭</b>. That's the key of <b>F major</b>: home is F.</p>
          <p>A sharp in the key signature means G major; a flat means F major. Look before you play.</p>`,
        staff: inKey('F', 'F4q G4q A4q Bb4q | C5h A4h | G4q E4q F4h') },
      { title: 'The F major scale', text: `<p>F G A B♭ C D E F. Right hand: <b>F G A B♭ with 1 2 3 4</b>, thumb under to <b>C</b>, then <b>D E F with 2 3 4</b>.</p>`,
        staff: { kind: 'treble', notes: [], key: 'F' }, hintAll: true,
        task: { type: 'play', seq: [['F4', 1], ['G4', 2], ['A4', 3], ['Bb4', 4], ['C5', '1'], ['D5', 2], ['E5', 3], ['F5', 4]].map(([x, f]) => tr(x, { label: String(f) })), say: 'Up the scale: 1 2 3 4, thumb under, 1 2 3 4.' } },
      { title: 'Both hands in F', text: `<p>The left hand plays F and C. Remember: <b>B means B♭</b>.</p>`,
        staff: inKey('F', 'A4q Bb4q C5h | Bb4q G4q F4h', 'F2w | C3h F2h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>In this chapter both hands play in F major, and every B is B♭.</p>`, final: true },
    ],
  },
  21: {
    title: 'Lesson: D major and B♭ major',
    cards: [
      { title: 'Two sharps: D major', text: `<p>Two sharps, <b>F♯ and C♯</b>: every F and every C is played on the black key. That's <b>D major</b>, and home is D.</p>
          <p>Sharps are always added in the same order: F, C, G, D... So two sharps are always F♯ and C♯.</p>`,
        staff: inKey('D', 'D4q E4q F#4q G4q | A4q B4q C#5q D5q | A4q F#4q E4q C#5q | D5w') },
      { title: 'Naming a sharp key', text: `<p>A trick: the <b>last sharp</b> is the note just <b>below home</b>. Go one key up from it and you have the key.</p>
          <p>One sharp, F♯: one up is <b>G major</b>. Two sharps, last C♯: one up is <b>D major</b>.</p>`,
        staff: { kind: 'treble', notes: [], key: 'D' }, hintAll: true,
        task: { type: 'play', seq: [['D4', 1], ['E4', 2], ['F#4', 3], ['G4', '1'], ['A4', 2], ['B4', 3], ['C#5', 4], ['D5', 5]].map(([x, f]) => tr(x, { label: String(f) })), say: 'The D major scale: 1 2 3, thumb under, 1 2 3 4 5.' } },
      { title: 'Two flats: B♭ major', text: `<p>Two flats, <b>B♭ and E♭</b>: every B and every E is a black key. That's <b>B♭ major</b>, and home is B♭.</p>
          <p>Flats come in the order B, E, A, D... The trick for flats: the <b>second-to-last flat</b> names the key. Two flats, B♭ E♭: <b>B♭ major</b>. (One flat is the one to remember: F major.)</p>`,
        staff: inKey('Bb', 'Bb4q C5q D5q C5q | Bb4q A4q G4q F4q | Eb4q F4q G4q A4q | Bb4w') },
      { title: 'Both hands', text: `<p>First D major, then B♭ major. Check the key signature, then play.</p>`,
        staff: inKey('D', 'F#4q E4q D4h | E4q C#5q D5h', 'D3w | A2h D3h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'In B♭', text: `<p>Every B is B♭ and every E is E♭, in both hands.</p>`,
        staff: inKey('Bb', 'D5q C5q Bb4h | Eb4q F4q Bb4h', 'Bb2w | F3h Bb2h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Each piece in this chapter is in <b>D major or B♭ major</b>. Look at the key signature first: two sharps or two flats?</p>`, final: true },
    ],
  },
  22: {
    title: 'Lesson: A minor',
    cards: [
      { title: 'Same notes, another home', text: `<p><b>A minor</b> has no sharps or flats, just like C major. The difference is <b>home</b>: the music circles around A and ends on A. It sounds darker.</p>
          <p>Every major key has a <b>relative minor</b> with the same key signature, a 3rd below its home: C major and A minor.</p>`,
        staff: both('A4q B4q C5q B4q | A4q G4q A4h', 'A2w | E3h A2h') },
      { title: 'The raised 7th: G♯', text: `<p>In minor the 7th note is often raised: in A minor, <b>G becomes G♯</b>, just below A, so it pulls up to home. That's the <b>harmonic minor</b>.</p>
          <p>G♯ is not in the key signature, so it gets its own ♯ in the bar. A G♯ that leads to A is a sure sign of A minor rather than C major.</p>`,
        staff: { kind: 'treble', notes: [], key: 'Am' }, hintAll: true,
        task: { type: 'play', seq: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G#5', 'A5'].map(x => tr(x)), say: 'The A harmonic minor scale: A B C D E F G♯ A.' } },
      { title: 'G or G♯?', text: `<p>A ♯ lasts until the bar line, so a G later in the same bar needs a <b>♮</b> to be G again. A new bar starts fresh. Read every G carefully.</p>`,
        staff: inKey('Am', 'E4q G#4q A4q G4q | F4h E4h | B4q G#4q A4h', 'A2h C3h | D3h E3h | E3h A2h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Both hands in A minor: home is A, and look out for <b>G♯</b>.</p>`, final: true },
    ],
  },
  23: {
    title: 'Lesson: E minor and D minor',
    cards: [
      { title: 'Major or minor?', text: `<p>One sharp is G major <b>or</b> E minor, its relative minor. One flat is F major <b>or</b> D minor. The key signature can't tell you which.</p>
          <p>Look at the notes: where does the music start and end? And is there a raised 7th? In <b>E minor that's D♯</b>, in <b>D minor it's C♯</b>.</p>`,
        staff: inKey('Em', 'E4q F#4q G4q A4q | B4q D#5q E5h', 'E2w | B2h E2h') },
      { title: 'E minor', text: `<p>E F♯ G A B C D♯ E: the F♯ from the key signature, the D♯ written in.</p>`,
        staff: { kind: 'treble', notes: [], key: 'Em' }, hintAll: true,
        task: { type: 'play', seq: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D#5', 'E5'].map(x => tr(x)), say: 'The E harmonic minor scale.' } },
      { title: 'D minor', text: `<p>D E F G A B♭ C♯ D: the B♭ from the key signature, the C♯ written in.</p>`,
        staff: { kind: 'treble', notes: [], key: 'Dm' }, hintAll: true,
        task: { type: 'play', seq: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C#5', 'D5'].map(x => tr(x)), say: 'The D harmonic minor scale.' } },
      { title: 'Both hands in D minor', text: `<p>Every B is B♭; the C♯ has its own sign.</p>`,
        staff: inKey('Dm', 'F4q E4q D4h | A4q C#5q D5h', 'D3w | A2h D3h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Each piece is in <b>E minor or D minor</b>. One sharp or one flat, then watch for the raised 7th.</p>`, final: true },
    ],
  },
  24: {
    title: 'Lesson: two notes at once',
    cards: [
      { title: 'Read the gap', text: `<p>Two notes on <b>one stem</b> are played <b>together</b>. Don't read them as two names: read the <b>gap</b>, like in chapter 15.</p>
          <p><b>3rd</b>: line-line or space-space, touching. <b>5th</b>: one more line or space between. <b>6th</b>: one on a line, one in a space, far apart.</p>`,
        staff: score('[C4 E4]h [E4 G4]h | [C4 G4]h [D4 A4]h | [E4 C5]h [G4 E5]h | [C4 E4]w') },
      { title: 'Your fingers know the shapes', text: `<p>A 3rd is fingers <b>1 and 3</b>, a 5th <b>1 and 5</b>, a 6th <b>1 and 5</b> stretched one key further. Play these 3rds: move the whole hand up.</p>`,
        staff: score('[C4 E4]q [D4 F4]q [E4 G4]q [F4 A4]q | [G4 B4]q [F4 A4]q [E4 G4]h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'In the left hand', text: `<p>The left hand plays 5ths and 3rds: the low note is the <b>name of the chord</b> it belongs to. C and G (a 5th), F and C, G and D.</p>`,
        staff: both('E4h G4h | [C5 A4]h [B4 G4]h | C5w', '[C3 G3]w | [F2 C3]h [G2 D3]h | [C3 G3]w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Both hands play <b>two notes at once</b> now and then. Read each pair as one shape: 3rd, 5th or 6th.</p>`, final: true },
    ],
  },
  25: {
    title: 'Lesson: major and minor triads',
    cards: [
      { title: 'The snowman', text: `<p>Three notes stacked in 3rds make a <b>triad</b>: all on lines or all in spaces, like a snowman. The <b>lowest note</b> is the root and names the chord.</p>
          <p><b>C</b> = C E G, <b>F</b> = F A C, <b>G</b> = G B D: these sound bright, they are <b>major</b>. <b>Am</b> = A C E, <b>Dm</b> = D F A, <b>Em</b> = E G B: these sound darker, they are <b>minor</b>.</p>`,
        staff: { ...both('[C4 E4 G4]w | [A3 C4 E4]w', '[C3 E3 G3]w | [A2 C3 E3]w') } },
      { title: 'Play them', text: `<p>Left hand, fingers <b>5 3 1</b>: every triad is the same shape, the hand just moves to a new root.</p>`,
        staff: both('R | R | R | R', '[C3 E3 G3]w | [F2 A2 C3]w | [G2 B2 D3]w | [C3 E3 G3]w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Major and minor', text: `<p>C and Am share two notes (C and E); F and Dm share F and A. Listen to how the minor chord darkens.</p>`,
        staff: both('E4h G4h | E4h C4h | A4h F4h | G4w', '[C3 E3 G3]w | [A2 C3 E3]w | [D3 F3 A3]w | [G2 B2 D3]w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>The left hand plays triads in root position: find the <b>lowest note</b>, put finger 5 on it, and the shape does the rest. The melody uses the chord's notes.</p>`, final: true },
    ],
  },
  26: {
    title: 'Lesson: inversions and progressions',
    cards: [
      { title: 'The same chord, other shapes', text: `<p>C E G, E G C and G C E are all a C chord: the notes are the same, only the order changes. These are <b>inversions</b>. One pair of notes is a 4th apart, so the snowman gets a gap.</p>
          <p>To name an inverted chord, find the note just <b>above the gap</b>: that's the root.</p>`,
        staff: both('R | R | R', '[C3 E3 G3]w | [E3 G3 C4]w | [G2 C3 E3]w') },
      { title: 'I – IV – V – I', text: `<p>The most common progression in music: <b>C, F, G, C</b>. With inversions the hand stays put: <b>C E G → C F A → B D G → C E G</b>. Only the nearest fingers move.</p>`,
        staff: both('R | R | R | R', '[C3 E3 G3]w | [C3 F3 A3]w | [B2 D3 G3]w | [C3 E3 G3]w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'With a melody', text: `<p>The melody on top, the progression below.</p>`,
        staff: both('E4q G4q C5h | A4q F4q C5h | B4q D5q G4h | C5w', '[C3 E3 G3]w | [C3 F3 A3]w | [B2 D3 G3]w | [C3 E3 G3]w'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>The chords change by the <b>smallest moves</b>. Watch which notes stay and which ones step.</p>`, final: true },
    ],
  },
  27: {
    title: 'Lesson: accompaniment patterns',
    cards: [
      { title: 'Broken chords', text: `<p>A chord played one note at a time is a <b>broken chord</b>. Read the <b>whole chord</b> first (the shape of the group), then let the fingers walk it: low, middle, high, middle.</p>`,
        staff: both('C5w | B4w', 'C3e E3e G3e E3e C3e E3e G3e E3e | B2e D3e G3e D3e B2e D3e G3e D3e'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'The Alberti bass', text: `<p>Low, <b>high</b>, middle, high: the <b>Alberti bass</b>, used by Mozart and Haydn under countless melodies. Thumb on the top note, which keeps coming back.</p>`,
        staff: both('E5h D5h | C5w', 'C3e G3e E3e G3e B2e G3e D3e G3e | C3e G3e E3e G3e C3e G3e E3e G3e'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'The waltz bass', text: `<p>In 3/4: a low root on beat 1 (<b>oom</b>), then the rest of the chord on beats 2 and 3 (<b>pah, pah</b>).</p>`,
        staff: both('E4h. | D4h G4q | C4h.', 'C3q [E3 G3]q [E3 G3]q | G2q [B2 D3]q [B2 D3]q | C3q [E3 G3]q [E3 G3]q', [3, 4]), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Each piece uses one pattern: broken chords or the Alberti bass in 4/4, or the waltz bass in 3/4. Find the chord in each group of notes.</p>`, final: true },
    ],
  },
  28: {
    title: 'Lesson: sixteenths and syncopation',
    cards: [
      { title: 'Four in a beat', text: `<p>A <b>sixteenth note</b> has <b>two beams</b> (or two flags): four of them fill one beat. Count them <b>"1 e and a, 2 e and a"</b>.</p>
          <p>Eighths split the beat in two, sixteenths in four. The beams group them by the beat, so you can see where each beat starts.</p>`,
        staff: score('C4s D4s E4s F4s G4q E4e E4e C4q | G4s F4s E4s D4s C4q G4h') },
      { title: 'Tap them', text: `<p>Keep the sixteenths even, and slow: the click is your beat.</p>`,
        staff: score('C4q C4s C4s C4s C4s C4h | E4e E4e E4s E4s E4s E4s E4h'), task: { type: 'rhythm', bpm: 50, say: RHYTHM_SAY } },
      { title: 'Eighth, two sixteenths', text: `<p>One eighth and two sixteenths in a beat: <b>"1 and a"</b>. The beam shows it: one beam over all three, a second beam only under the two short ones.</p>`,
        staff: score('E4e D4s C4s D4q E4e D4s C4s D4q | E4e F4s G4s E4q D4h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Syncopation', text: `<p><b>Eighth, quarter, eighth</b>: the quarter starts on the <b>"and"</b>, between the beats, and is held across beat 2. That's <b>syncopation</b>: the accent falls off the beat.</p>
          <p>Count "1 and (2) and": play on 1, on the first "and", and on the last "and". Don't play on 2: keep holding.</p>`,
        staff: score('C4e E4q E4e G4h | G4e E4q E4e C4h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>The pieces mix sixteenths and syncopation with what you know. Count the small notes <b>"1 e and a"</b>, and hold the syncopated ones across the beat.</p>`, final: true },
    ],
  },
  29: {
    title: 'Lesson: 2/4, 6/8 and 3/8',
    cards: [
      { title: '2/4: a march', text: `<p><b>2/4</b>: two quarter beats in a bar, <b>"1 2, 1 2"</b>, like marching feet. Bars are short, so bar lines come quickly.</p>`,
        staff: score('C4q E4q | G4q E4q | F4e E4e D4e C4e | D4h', [2, 4]), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: '6/8: two big beats', text: `<p>In <b>6/8</b> there are six eighths in a bar, but you feel <b>two beats</b>, each a dotted quarter: <b>"1 2 3 4 5 6"</b> with the weight on 1 and 4. The beams show the two groups of three.</p>
          <p>A dotted quarter fills one group, a quarter + eighth is a lilting "long-short".</p>`,
        staff: score('C4e D4e E4e F4e G4e A4e | G4q E4e G4q. | E4q C4e D4e E4e F4e | E4h.', [6, 8]) },
      { title: 'Feel the lilt', text: `<p>Each click is one eighth. Long-short, long-short.</p>`,
        staff: score('E4q D4e C4q D4e | E4q E4e E4q. | D4q D4e E4q D4e | C4h.', [6, 8]), task: { type: 'rhythm', pitch: true, bpm: 80, say: RHYTHM_SAY } },
      { title: '3/8', text: `<p><b>3/8</b> is half of 6/8: three eighths in a bar, <b>one</b> beat. It moves fast and light, like a quick waltz.</p>`,
        staff: score('G4e E4e E4e | F4e D4e D4e | C4e D4e E4e | F4e G4e G4e | G4q.', [3, 8]), task: { type: 'rhythm', pitch: true, bpm: 80, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Each piece is in 6/8, 3/8 or 2/4. Read the <b>time signature</b> first: is the beat a quarter or a group of three eighths?</p>`, final: true },
    ],
  },
  30: {
    title: 'Lesson: more keys',
    cards: [
      { title: 'Three and four sharps', text: `<p>The sharps keep their order, <b>F C G D</b>. Three sharps (F♯ C♯ G♯) is <b>A major</b>; four (F♯ C♯ G♯ D♯) is <b>E major</b>.</p>
          <p>The trick still works: the last sharp is just below home. G♯: <b>A</b>. D♯: <b>E</b>.</p>`,
        staff: inKey('A', 'A4q B4q C#5q D5q | E5q C#5q A4h | G#4q B4q E5q G#4q | A4w') },
      { title: 'Three and four flats', text: `<p>Flats in order, <b>B E A D</b>. Three flats (B♭ E♭ A♭) is <b>E♭ major</b>; four (B♭ E♭ A♭ D♭) is <b>A♭ major</b>.</p>
          <p>The second-to-last flat names the key: E♭ in three flats, A♭ in four.</p>`,
        staff: inKey('Eb', 'Eb4q F4q G4q Ab4q | Bb4q G4q Eb4h | D4q F4q Bb4q D4q | Eb4w') },
      { title: 'Their relative minors', text: `<p>Each key signature is also a minor key, <b>3 keys below</b> the major home: A major / <b>F♯ minor</b>, D major / <b>B minor</b>, E♭ major / <b>C minor</b>, B♭ major / <b>G minor</b>.</p>
          <p>Minor gives itself away with its <b>raised 7th</b>: E♯ in F♯ minor, A♯ in B minor, B♮ in C minor, F♯ in G minor.</p>`,
        staff: inKey('Gm', 'G4q A4q Bb4q C5q | D5q F#4q G4h', 'G2w | D3h G2h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'E♯ and B♮', text: `<p>In F♯ minor the raised 7th is <b>E♯</b>: a white key (the one you call F), written as E so the scale keeps one note per letter. In C minor the key signature makes B into B♭, so the raised 7th is a <b>B♮</b>.</p>`,
        staff: inKey('F#m', 'F#4q G#4q A4q B4q | C#5q E#4q F#4h'), task: { type: 'rhythm', pitch: true, bpm: 50, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>Each piece is in one of eight keys. Count the sharps or flats, name the major key, then check the first and last notes (and any raised 7th) to tell major from minor.</p>`, final: true },
    ],
  },
  31: {
    title: 'Lesson: markings',
    cards: [
      { title: 'Soft and loud', text: `<p>Letters under the staff tell you <b>how loud</b>: <b>p</b> (piano) soft, <b>mf</b> (mezzo-forte) medium, <b>f</b> (forte) loud. They last until the next one.</p>
          <p>On a touch-sensitive keyboard, play softer by pressing the keys more gently. The game tells you how it went, but doesn't grade it.</p>`,
        staff: score('!p C4q D4q E4h | !f G4q F4q E4h | !mf D4q E4q C4h'), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'Smooth and short', text: `<p>A curved line over notes is a <b>slur</b>: play them smoothly, each key held until the next one goes down (<b>legato</b>).</p>
          <p>A dot over or under a note is <b>staccato</b>: let go early, so it sounds short and detached.</p>`,
        staff: score('( C4q D4q E4q F4q ) | G4q* G4q* G4h | ( F4q E4q D4q ) C4q* | C4w'), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'Repeat signs', text: `<p>A thick bar line with two dots, <b>:|</b>, means <b>go back</b> to the matching <b>|:</b> (or to the start) and play it again.</p>
          <p>These four bars are played <b>eight</b> bars long.</p>`,
        staff: score('|: C4q E4q G4h | F4q D4q B3h | C4q E4q G4q E4q | D4w :|') },
      { title: '1st and 2nd endings', text: `<p>Brackets over the last bars: play the <b>1st ending</b> the first time, then go back. The second time, <b>skip</b> the 1st ending and play the <b>2nd</b>.</p>`,
        staff: score('C4q E4q G4h | F4q D4q B3h | [1 D4q E4q F4q D4q :| [2 D4q B3q C4h') },
      { title: 'D.C. al Fine', text: `<p><b>D.C. al Fine</b> (from the head to the end): when you reach it, go back to the <b>very beginning</b> and play until the word <b>Fine</b>, where the piece ends.</p>`,
        staff: score('C4q D4q E4q F4q | G4w Fine | A4q G4q F4q E4q | D4w DC') },
      { title: 'On a page', text: `<p>From now on the music <b>stands still</b>, like on paper, two lines at a time. A cursor moves with the beat and <b>jumps back</b> at a repeat. When you reach a line, the other line turns to what comes next: read ahead.</p>`, final: true },
    ],
  },
  32: {
    title: 'Lesson: the real page',
    cards: [
      { title: 'Before you play', text: `<p>A real musician looks before playing. Check, in this order:</p>
          <p>1. The <b>key signature</b>: what key, major or minor?<br>2. The <b>time signature</b>: how do you count?<br>3. The <b>road map</b>: repeats, endings, D.C. al Fine.<br>4. The <b>hard spots</b>: fast notes, leaps, accidentals.</p>`,
        staff: inKey('D', 'D4q F#4q A4q F#4q | G4q E4q C#4h', 'D3w | A2w') },
      { title: 'Keep going', text: `<p>If you miss a note, <b>don't stop</b>. Keep the beat and catch the next one: the music goes on, and so do you. That's what makes it sound like music.</p>`,
        staff: inKey('Bb', '!mf ( D5q C5q Bb4q F4q ) | G4q* A4q* Bb4h', 'Bb2w | F3h Bb2h'), task: { type: 'rhythm', pitch: true, bpm: 60, say: RHYTHM_SAY } },
      { title: 'Ready', text: `<p>The final exam: a piece you have never seen, in any key you know, with markings and repeats, at the marked tempo. Read ahead, keep going, and play it like music.</p>`, final: true },
    ],
  },
};

/**
 * Show a lesson. onDone(choice): 'done' after the last card, or 'quit'.
 * finalButtons: [{id, label}] shown on the last card (default: one "Done" button).
 */
export function runLesson({ root, app, lesson, onDone, finalButtons = [{ id: 'done', label: 'Done' }] }) {
  const { input, audio } = app;
  let idx = 0, view = null, kb = null, unfollow = () => {}, ghosts = null, setHints = null, offTask = () => {}, raf = 0, timers = [];
  const cleanupCard = () => { offTask(); offTask = () => {}; cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; unfollow(); ghosts?.dispose(); };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); end('quit'); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { const b = root.querySelector('#next:not([disabled])'); if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === 'ArrowLeft') { const b = root.querySelector('#prev'); if (b) { e.preventDefault(); b.click(); } }
  };
  window.addEventListener('keydown', onKey);
  const onResize = () => view?.resize();
  window.addEventListener('resize', onResize);

  function end(choice) { cleanupCard(); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); onDone(choice); }

  function show(i) {
    cleanupCard();
    idx = i;
    const card = lesson.cards[i], last = i === lesson.cards.length - 1;
    root.innerHTML = `
      <div class="lesson">
        <div class="lhead"><span>${lesson.title}</span><span>${i + 1} / ${lesson.cards.length}</span><button class="link" id="quit">Close (Esc)</button></div>
        <div class="card"><h2>${card.title}</h2>${card.text}</div>
        ${card.staff ? '<div class="stage lessonstage"><canvas id="cv"></canvas></div>' : ''}
        <p class="status" id="say">${card.task?.say ?? ''}</p>
        <div class="row nav">
          ${i > 0 ? '<button class="secondary" id="prev">← Back</button>' : ''}
          ${card.task ? '<button class="secondary" id="again">Again</button>' : ''}
          ${last ? finalButtons.map((b, k) => `<button id="fb-${b.id}" class="${k ? 'secondary' : ''}">${b.label}</button>`).join('') : `<button id="next" ${card.task ? 'disabled' : ''}>Next →</button>`}
        </div>
        <div id="kb"></div>
      </div>`;
    const $ = id => root.querySelector('#' + id);
    $('quit').onclick = () => end('quit');
    if ($('prev')) $('prev').onclick = () => show(idx - 1);
    if ($('next')) $('next').onclick = () => show(idx + 1);
    if (last) finalButtons.forEach(b => ($('fb-' + b.id).onclick = () => end(b.id)));
    if ($('again')) $('again').onclick = () => show(idx);
    kb = new KeyboardView($('kb'));
    unfollow = kb.follow(input); ghosts = ghostTracker(input); setHints = hintUpdater(kb);
    view = card.staff ? new StaffView($('cv'), card.staff.kind) : null;
    if (view && card.staff.key) { view.fifths = KEYS[card.staff.key] ?? 0; view.metrics(); }
    const ex = card.staff?.score ?? null;
    let beat = 0, fx = [];   // a score card: the music as on a real page, scrolling while you play it
    if (ex) { view.layout(ex); view.playX = view.panel + view.SP * 4.4; }
    const t = card.task;
    const done = msg => { $('say').innerHTML = `✓ ${msg ?? 'Well done!'} ${last ? '' : 'Press <b>Next</b> (or Enter), or <b>Again</b> to repeat.'}`; $('say').classList.add('ok'); if ($('next')) $('next').disabled = false; };

    let notes = card.staff?.notes ?? [], hints = {};
    if (card.hint && notes.length) notes.forEach(x => (hints[x.midi] = 'new'));

    if (t?.type === 'play') {
      let k = 0;
      const seq = t.seq.map(s => ({ ...s, clef: s.clef ?? defaultClef(s.midi) }));
      const target = () => seq[k];
      notes = seq.map(s => ({ ...s }));
      const refresh = () => {
        notes.forEach((x, j) => { x.f = j < k ? { state: 'hit', timing: 'perfect', delta: 0, at: 0 } : null; x.ring = j === k ? 'rgba(0,114,178,0.5)' : null; });
        hints = {};
        if (k < seq.length && (card.hint || t.hintAll || card.hintAll)) hints[target().midi] = 'new';
      };
      refresh();
      offTask = input.on(e => {
        if (e.type !== 'on' || k >= seq.length) return;
        if (e.midi === target().midi) { k++; refresh(); if (k === seq.length) done(); }
        else $('say').textContent = `That was ${noteName(e.midi)}. The ringed note is ${e.midi < target().midi ? 'higher: go further right' : 'lower: go further left'}.`;
      });
    } else if (t?.type === 'explore') {
      const seen = new Set();
      offTask = input.on(e => {
        if (e.type !== 'on') return;
        seen.add(t.distinct ? e.midi : seen.size);
        $('say').textContent = `${noteName(e.midi)}: ${e.midi >= 60 ? 'top staff (treble)' : 'bottom staff (bass)'}${e.midi === 60 ? ', middle C' : ''}`;
        if (seen.size >= t.count) done('Nice. Keep playing as long as you like.');
      });
    } else if (t?.type === 'hold') {
      const beatMs = 750;
      let down = null;
      $('say').innerHTML = `Hold for <b>${t.beats}</b> beat${t.beats > 1 ? 's' : ''}. <span class="counter" id="ctr"></span>`;
      offTask = input.on(e => {
        if (e.type === 'on' && !down) {
          down = { t: performance.now(), midi: e.midi };
          timers.forEach(clearTimeout); timers = [];
          for (let b = 0; b < 6; b++) timers.push(setTimeout(() => { audio.ensure(); audio.click(performance.now() + 20, b === 0); const c = $('ctr'); if (c && down) c.textContent = [...Array(b + 1).keys()].map(x => x + 1).join('  '); }, b * beatMs));
        } else if (e.type === 'off' && down && e.midi === down.midi) {
          timers.forEach(clearTimeout); timers = [];
          const held = (performance.now() - down.t) / beatMs; down = null;
          const ok = held >= t.beats - 0.4 && held <= t.beats + 0.8;
          if (ok) done(`You held it ${held.toFixed(1)} beats.`);
          else $('say').innerHTML = `You held it <b>${held.toFixed(1)}</b> beats: ${held < t.beats ? 'a bit short' : 'too long'}. Try again: ${t.beats} beat${t.beats > 1 ? 's' : ''}. <span class="counter" id="ctr"></span>`;
        }
      });
    }

    if (t?.type === 'rhythm') {
      // tap a rhythm with the clicks: one bar of count-in, then the music scrolls to the blue line
      const beatMs = 60000 / (t.bpm ?? 70), L = ex.beatsPerBar, want = playable(ex);
      const onsets = [...new Set(want.map(p => p.e.beat))];
      let T0 = null, presses = [], timer = 0;
      $('say').textContent = t.say;
      const finish = () => {
        const hit = new Set(), tol = 0.2;
        fx = ex.events.map(() => null);
        let extra = 0;
        const early = [], late = [];
        // with pitch: every note must be played (both notes of a chord); without: one key per onset
        const got = new Set();
        for (const pr of presses) {
          const ob = onsets.findIndex(o => Math.abs(pr.beat - o) <= tol);
          if (ob < 0) { extra++; continue; }
          const at = want.filter(p => Math.abs(p.e.beat - onsets[ob]) < 1e-6);
          const note = t.pitch ? at.find(p => p.e.midi === pr.midi && !got.has(p.i)) : at.find(p => !got.has(p.i)) ?? (hit.has(ob) ? 'again' : null);
          if (note === 'again') continue;   // any-key rhythm: a second key on a chord's beat is fine
          if (!note) { extra++; continue; }
          (t.pitch ? [note] : at).forEach(p => got.add(p.i));
          if (!hit.has(ob)) (pr.beat < onsets[ob] - 0.08 ? early : pr.beat > onsets[ob] + 0.08 ? late : []).push(ob);
          if (at.every(p => got.has(p.i))) hit.add(ob);
          (t.pitch ? [note] : at).forEach(p => (fx[p.i] = { state: 'hit', timing: 'perfect', delta: 0, at: 0 }));
        }
        want.forEach(p => { if (!fx[p.i]) fx[p.i] = { state: 'miss', at: 0 }; });
        T0 = null;
        if (hit.size === onsets.length && !extra) return done(`All ${onsets.length} in time.`);
        const tips = [];
        if (hit.size < onsets.length) tips.push(`${hit.size} of ${onsets.length} notes in time`);
        if (extra) tips.push(`${extra} extra or wrong key${extra > 1 ? 's' : ''}${ex.events.some(e => e.tie) ? ' (a tied note is not played again)' : ''}`);
        if (early.length > late.length + 1) tips.push('you tend to rush: wait for the click');
        else if (late.length > early.length + 1) tips.push('a little late: play right on the click');
        $('say').innerHTML = `${tips.join(' · ')}. Press any key to try again.`;
      };
      offTask = input.on(e => {
        if (e.type !== 'on') return;
        const now = performance.now();
        if (T0 == null) {
          if (timer) return;
          audio.ensure(); fx = [];
          T0 = now + 400 + L * beatMs; presses = [];
          const tick = 4 / (ex.time?.[1] ?? 4);   // quarters, or eighths in x/8 time
          for (let b = -L; b < ex.totalBeats - 1e-6; b += tick) audio.click(T0 + b * beatMs, Math.abs(((b % L) + L) % L) < 1e-6 || Math.abs(((b % L) + L) % L - L) < 1e-6);
          $('say').textContent = 'Listen to one bar of clicks, then play.';
          timer = setTimeout(() => { timer = 0; finish(); }, T0 - now + ex.totalBeats * beatMs + 300);
          timers.push(timer);
          return;
        }
        presses.push({ beat: (now - T0) / beatMs, midi: e.midi });
      });
      beat = () => (T0 == null ? 0 : (performance.now() - T0) / beatMs);
    }

    const loop = () => {
      const now = performance.now();
      if (view && ex) view.frame(typeof beat === 'function' ? beat() : beat, fx, new Set(), now, ghosts.list(now));
      else if (view) view.still(notes, now, ghosts.list(now));
      setHints(hints);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  show(0);
}

