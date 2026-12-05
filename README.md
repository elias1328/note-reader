# Note Reader

A rhythm game that teaches you to **read sheet music**, not to memorise songs. See [GAME_PLAN.md](GAME_PLAN.md) for the full design.

**This version:**
- MIDI keyboard input, with the computer keyboard as a fallback
- A tutorial you can replay any time, and Free play (everything you play is written on the staff with its name)
- Chapters 0–32 in six parts (First notes, Rhythm and range, Two hands, Keys and scales, Harmony and chords, The real page), in small steps: Pulse → Middle C → C D E → C to G → up to high C → bass clef C D E → bass C to G → both staves → landmarks → eighth notes → three-four time → dots and ties → high treble → low bass → the middle ledger lines → intervals as shapes → hands together (long notes) → hands together (both moving) → sharps, flats and naturals → G major → F major → D and B♭ major → A minor → E and D minor (each piece in one key: read the key signature first; the raised 7th of a minor key leads home) → two notes at once → major and minor triads → inversions and progressions → accompaniment patterns (broken chords, Alberti bass, waltz bass). From chapter 24 the music is written from a chord progression: the left hand plays the chords and the melody fits them. Then: sixteenths and syncopation → 2/4, 6/8 and 3/8 → more keys (up to four sharps or flats) → markings (dynamics, slurs, staccato, repeats, 1st and 2nd endings, D.C. al Fine) → the real page (the final exam). From chapter 31 the music stands still on a page, two lines at a time, with a cursor that follows the beat, jumps back at repeats and turns the page half a page at a time; the results say how your staccato and dynamics went
- Moving on: 88% at a tempo step takes you to the next one; at the top step, 5 gate passes (95% correct notes, 90% on time) finish the chapter. They add up: a weaker run never takes one away. After a few runs without progress, the results say what is holding you back (wrong notes, a steady delay, uneven timing) and offer Practice, a slower warm-up or the tempo step below
- Play any chapter at your own tempo: at or above the stretch tempo it counts as a stretch run, below it as comfortable
- Rhythm lessons with real notation: tap the rhythm with the clicks while the music scrolls, and get told what was early, late or missing
- Each chapter: **1. Lesson** (explains what is new, then you try it) → **2. Practice** (the music waits for every note) → **3. Play** (with the beat)
- An on-screen keyboard that always shows what you play; the starting key and brand-new notes glow gold and fade as you learn them (can be turned off in Settings)
- Endless Note drill: pick any notes you have been taught (they unlock with the lessons), no clock, stop whenever you like
- Endless Practice: flowing music that never ends, from a chapter or from notes you pick, with a live pace (notes per minute) so you can read faster and faster
- Songs: 34 public-domain pieces (Hot Cross Buns to Old MacDonald, Amazing Grace, Greensleeves, Minuet in G, Canon in D, Bach's Prelude in C and Für Elise), each rated Beginner to Very hard from the music itself (speed, both hands, chords, leaps, accidentals; imported MIDI files too), sortable by chapter or difficulty, most chapters ending with one that uses only what has been taught so far, each tagged with the chapter that teaches what it needs. Finishing a chapter earns its song: the chapter page and the map show it, and the results screen offers it the moment you complete the chapter; practise them (the music waits) or play them slow, medium, full or at any tempo you choose (20–240 BPM), with both hands or one
- MIDI import: load any .mid file, choose which tracks are the right and left hand, which bars and what tempo; it becomes sheet music you practise and play like a song. The file stays in your browser (IndexedDB) and is never uploaded
- Real notation: eighths and sixteenths with beams, dots, ties, chords, ♯ ♭ ♮ (lasting to the bar line), key and time signatures (3/4, 3/8 ...), pickups
- The full road: 33 chapters from the first note to reading a real page (see GAME_PLAN.md); on the map they are grouped into parts, and a finished part folds away
- Freshly generated music every run, on a scrolling staff with real notation
- Timing judgement, grades, flow streak, Nerve and failing
- Note drills
- Results with trouble notes and misreads
- **Levels and XP** (from reading correctly, never from time spent), 34 achievements, and a "road to sight-reading" that shows how far along the whole plan you are
- **Stats dashboard:** a practice calendar, reading map (every note on the grand staff, coloured by mastery), the last 30 days, reading speed per note, an early/late timing histogram, a misread grid, your runs with grade bands, reading speed per week, fastest tempo per chapter, a keyboard heatmap, a practice clock, personal records and a table of every note. Hover any chart for details.
- Backup and restore

## Play it on this computer
It needs a small local web server, because browsers block JavaScript modules opened directly from a file. In this folder, run:

```powershell
python -m http.server 8780
```

Then open <http://localhost:8780> in **Chrome or Edge** (Safari has no MIDI support). Plug in the keyboard by USB before you click Connect.

Without a keyboard, choose "computer keys":
- **A S D F G H J K** = C D E F G A B C
- **W E T Y U** = the black keys
- **Z / X** = octave down / up

## Instruments
In **Settings → Sound** you can choose an instrument:
- **Built-in:** soft piano, electric piano, organ, or pure tone.
- **Your own samples:** choose **Load a sample folder…** and pick a folder with one audio file per note. The game reads wav, ogg, mp3 and flac, and also FL Studio's Ogg-in-WAV files.
  - Each file's note is taken from its name (for example `C4.wav`). For numbered files, the game listens to the files to work out the notes.
  - Samples are stored in your browser only and are never uploaded.
  - FL Studio example: `C:\Program Files\Image-Line\FL Studio 2025\Data\Patches\Packs\Instruments\Keyboard\Close Grand`.
  - Sample packs are usually licensed for your own use only, so don't commit them to this repository.

## Put it on GitHub Pages
1. Create a GitHub repository and push this folder to it.
2. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
3. The game appears at `https://<your-name>.github.io/<repo>/`.

Progress is stored in that browser only. Use **Settings → Download backup** to keep a copy.

## Tests
```powershell
node --test tests/core.test.js
```
The tests cover the music generator (1000 seeds per chapter), the timing judge, scoring, progression and note mastery.

`prototype/` holds the earlier microphone pitch detector and its accuracy test. They are kept for the iPad microphone mode in Phase 5.
