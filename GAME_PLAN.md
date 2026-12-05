# Sight-Reading Rhythm Game: Complete Plan

Combined from six expert reviews: piano teacher (sight-reading), learning scientist, rhythm game designer, progression designer, UX specialist, tech architect.

**End goal:** pick up the sheet music of an unfamiliar song and play it at the marked tempo with both hands, bass clef included.
Realistic target: easy-to-intermediate printed piano music (about ABRSM Grade 3–4 sight-reading level). At 15–30 min a day, that takes roughly **6–9 months**.

---

## 0. The five laws (every feature must obey them)

1. **Only real notation, and nothing that lets you skip reading.** No letter names, colours per pitch, lanes, falling notes, highlighted keys, or an on-screen keyboard during play. Celebration ("juice") only happens *after* you play a note.
2. **Never-seen material is what counts.** All scored progress comes from freshly generated music or a song's *first* sight-read. Replays never advance you.
3. **Keep going.** Scored runs never stop for mistakes. Real sight-reading means staying on the beat through errors.
4. **Read ahead.** Higher levels deliberately hide notes just before you play them, which forces the eyes ahead of the hands.
5. **Paper has the final say.** Regular tests on a static, printed-looking page, and eventually on actual paper. If in-game scores rise but paper scores don't, the game is teaching the game instead of reading, so the plan changes.

Why these laws exist: Guitar Hero players don't learn guitar, because the game teaches "lane → button". Beat Saber trains reaction and repetition. Sight-reading needs **anticipation and first-attempt reading**. The game keeps the Beat Saber *feeling* (failing, retrying, visible improvement, scores and grades) while making sure the thing that improves is your reading.

---

## 1. What "reading music" is (and the order you learn it)

Weak readers **decode**: count lines ("Every Good Boy…"), find the key, look down, look up. That takes about 2 s a note and never becomes fluent. Real readers read by **landmarks and intervals**. They know where they are, see the *shape* of what comes next, move the hand there by feel, and keep their eyes a beat ahead.

Teaching order:
1. **Pulse and rhythm.** These run alongside everything else, because most broken sight-reading is rhythm, not pitch.
2. **Landmark notes**, recognised instantly: Middle C, treble G (G4), bass F (F3), C5, C3. Later G5 and F2.
3. **Direction and distance:** step (line to space) and skip (line to line), then 4ths and 5ths as shapes.
4. **Hand position by feel:** five-finger positions, without looking down.
5. **Bass clef as its own clef** with its own landmarks, never as "treble minus two".
6. **Grand staff, hands alternating**, then position shifts.
7. **Hands together.**
8. **Key signatures and accidentals.**
9. **Vertical reading:** intervals and triads read as shapes.
10. **Reading ahead at tempo, without stopping.** This is trained at every level.

---

## 2. Curriculum: 33 chapters from zero to the end goal

Rhythm runs through everything: each chapter adds one small new thing. Every chapter has a **lesson**, a **practice** (the music waits) and **play** (with the beat, three tempo steps and a gate). Songs from the song library unlock along the way. The chapter list lives in `src/chapters.js` (`CHAPTERS` for built chapters, `PLANNED` for the rest).

| Part | Ch | Name | What's new |
|---|---|---|---|
| **1. First notes** (built) | 0 | Pulse | whole, half, quarter notes and rests; steady beat |
| | 1–4 | Middle C → up to high C | treble C4–C5, steps then skips, right hand |
| | 5–6 | Bass clef C D E → C to G | bass C3–G3, left hand |
| | 7 | Both staves | hands alternate on the grand staff |
| | 8 | Landmarks | C3, F3, C4, G4, C5 recognised instantly |
| **2. Rhythm and range** | 9 | Eighth notes | beamed pairs, "1 and" |
| | 10 | Three-four time | 3/4, dotted half |
| | 11 | Dots and ties | dotted quarter + eighth, ties |
| | 12 | High treble | to A5; landmark G5 |
| | 13 | Low bass | F2–C4; landmark F2 |
| | 14 | The middle ledger lines | A3/B3 in treble, D4/E4 in bass |
| | 15 | Intervals as shapes | 2nds–5ths, position shifts |
| **3. Two hands** | 16 | Hands together: long notes | LH whole/half notes under RH melody |
| | 17 | Hands together: both moving | quarters in both hands, parallel and contrary motion |
| **4. Keys and scales** | 18 | Sharps, flats and naturals | accidentals, they last the bar |
| | 19 | G major | first key signature (F♯), scale |
| | 20 | F major | B♭, scale |
| | 21 | D major and B♭ major | two sharps / two flats, naming a key |
| | 22 | A minor | relative minor, harmonic minor (G♯) |
| | 23 | E minor and D minor | raised 7ths, major vs minor |
| **5. Harmony and chords** | 24 | Two notes at once | harmonic 3rds, 5ths, 6ths |
| | 25 | Major and minor triads | C F G Am Dm Em as shapes |
| | 26 | Inversions and progressions | I–IV–V–I, close movement |
| | 27 | Accompaniment patterns | broken chords, Alberti bass, waltz bass |
| **6. The real page** | 28 | Sixteenths and syncopation | sixteenths, pickups, ties over the beat |
| | 29 | 2/4, 6/8, 3/8 | compound time |
| | 30 | More keys | up to 4 sharps/flats, major and minor |
| | 31 | Markings | dynamics, slurs, staccato, repeats, endings |
| | 32 | The real page | whole pieces, page turns, final paper exam |

- **Chapters 0–17 work with one note at a time per hand** (microphone mode on iPad can cover them); **from chapter 24 on, a MIDI keyboard is needed** (chords).
- Each chapter has **three tempo steps**; the gate is passed at the top step. **Testing out** is always possible.
- **Songs** (public-domain melodies in easy arrangements) are tagged with the chapter they need. They are for enjoyment and transfer: replays never advance chapters (law 2).
- **Song difficulty levels (planned).** Every built-in song gets four arrangements, each tagged with the chapter it needs:
  - **Easy:** the melody in the right hand, simple rhythm (quarters and halves), in C position where possible.
  - **Medium:** the real rhythm of the melody (eighths, dots, ties) plus a left hand of long notes (roots, whole and half notes).
  - **Hard:** a moving left hand (root and 5th, broken chords or a waltz bass), the melody with its real range and accidentals.
  - **Expert:** a full piano arrangement for both hands, written to sound good: chords under the melody, Alberti or stride bass, octaves, fills and runs, and the original key. This is the end goal: reading a real-sounding piece at tempo.
  - Each level is its own entry with its own best score; the song page shows all four and which ones you are ready for. Imported MIDI files have one level (what the file contains).

---|---|---|---|---|---|---|---|
| 0 | **Pulse** | Rhythm only: any key counts | none | whole, half, quarter, quarter rest, 4/4 | either | 60 → 90 | mic or MIDI |
| 1 | **Landmarks** | 5 landmark notes, flash-recognised | C3, F3, C4, G4, C5 | quarters | either | 50 → 70 | mic or MIDI |
| 2 | **Middle C Steps** | Steps from C | C4–G4 | + rests | RH | 60 → 80 | mic or MIDI |
| 3 | **Treble Skips** | 3rds, G position, 2 notes per exercise outside the hand position | C4–D5 | + dotted half, 3/4 | RH | 60 → 90 | mic or MIDI |
| 4 | **Bass Country** | Bass clef, own landmarks | C3–G3, then F2–C3 | same | LH | 60 → 80 | mic or MIDI |
| 5 | **Grand Staff** | Hands alternating, melody passed between hands | F2–G5 | + eighth pairs | alternating | 70 → 90 | mic or MIDI |
| 6 | **Shifts and Leaps** | 4ths and 5ths, position shifts (during rests or long notes), 1 ledger line | C2–C6 | + dotted quarter + eighth, ties | alternating | 80 → 100 | mic or MIDI |
| 7 | **Two Hands** | Hands together: LH whole/half notes under RH quarters | same | same | both | 60 → 80 | **MIDI** |
| 8 | **Keys** | G and F major, then D and B♭; accidentals | same | + 2/4, 6/8 | both | 70 → 90 | **MIDI** |
| 9 | **Harmony** | LH 5ths and 3rds, triads, RH dyads | same | + syncopation, upbeats | both | 70 → 90 | **MIDI** |
| 10 | **The Real Page** | Up to 3♯/3♭, 2 ledger lines, sixteenths, dynamics, repeats, page turns | full | all common | both | the marked tempo | **MIDI** |

- **Chapters 0–6 work on iPad with the microphone**, which hears one note at a time. **Chapters 7–10 need the MIDI keyboard.**
- Each chapter has **three tempo steps**. You must pass the gate at the top step.
- **Starting finger** is shown on the first note of an exercise only, the way method books do it.
- **Testing out:** any Gate Exam can be attempted early, so you don't waste time on what you already know.

---

## 3. Game modes

| Mode | Purpose | Counts for progress? |
|---|---|---|
| **Note Drills** | Learn new notes and intervals. Untimed at first, then timed. Spaced repetition per note. | Yes: updates mastery per note |
| **Sight-Reading Run** *(core mode)* | 60–120 s of freshly generated music using only your unlocked material. Scored, can fail. | Yes |
| **Daily Read** | One unseen passage tuned to your level. One ranked attempt, then free practice. | Yes, first attempt only |
| **Recitals** (real songs) | Public-domain pieces per chapter (folk tunes, hymns, Bach's Anna Magdalena notebook, Czerny…). The first attempt is recorded permanently as your *sight-read grade*. | First attempt only. Replays are "Performance" scores and can be randomly transposed so muscle memory doesn't carry over. |
| **Gate Exams** | Boss levels that prove the skill (§6). | Unlocks the next chapter |
| **Practice Room** | Loop bars, slow tempo, **wait mode**, free play. | Never |
| **Paper Mode** | Static page, no cursor, count-in only. Looks like a printed PDF. Used for exams and transfer tests. | Yes (tests) |

---

## 4. Gameplay

### 4.1 How the music looks (it changes with your level)
Notes are always real engraving: the Bravura music font, clefs, bar lines, stems and beams, and noteheads, stems and rests drawn by engraving rules. **Spacing is proportional while scrolling** (each beat takes the same width): see the decision table.

| Chapters | View |
|---|---|
| 0–3 | **Scrolling grand staff** with a fixed playhead 25–30% from the left. About 4–6 notes visible ahead. Large staff. This is the "rhythm-game" feel. |
| 4–6 | **Page mode:** two still systems with a thin cursor moving across them. The next system fades in when you reach the last bar. |
| 7–8 | Page mode plus the **Eyes Ahead shutter**: each bar greys out about 1 beat before you play it, so you must already have read it. |
| 9 | Page mode with no cursor. The next bar appears only half a bar early (look-ahead window). |
| 10 | **Paper Mode:** static page, page turns on the beat clock, nothing else. |

- Staff size shrinks across the chapters toward printed size, so what you read on screen carries over to paper.
- Layout varies each time (bars per line, register, starting key), so a note's position on screen never becomes a cue.

### 4.2 Timing windows (± ms, MIDI)
| Chapters | Perfect | Great | Good | Miss |
|---|---|---|---|---|
| 0–3 | 60 | 110 | 180 | > 180 |
| 4–7 | 45 | 85 | 140 | > 140 |
| 8–10 | 30 | 65 | 110 | > 110 |

- **Microphone:** the measured latency (about 55 ms) is subtracted, plus 15 ms of extra tolerance on every window.
- **Chords:** all notes within 50 ms of each other (35 ms in Chapters 8–10). A wider spread is "Rolled" and capped at Good. Partial credit per note.
- **Holding:** for half notes and longer, you must hold at least 80% of the written length. The sustain pedal counts.

### 4.3 Judgements
- **Miss:** nothing played in the window.
- **Wrong:** the wrong key in the window. **This costs more than a Miss**, because guessing must be worse than hesitating.
- **Stray:** a key outside any window. Small penalty.
- **Correction:** pressing the right key right after a wrong one still counts as an error, so hunting for the note doesn't pay off.
- Every Wrong goes into a **confusion log** ("you read bass A as treble C, 9×"), which drives your drills.

### 4.4 Score, grades, health, fail
- **Accuracy %** = 70% pitch + 30% timing (Perfect 1.0, Great 0.8, Good 0.5).
- **Grades:** S ≥ 97, A ≥ 92, B ≥ 85, C ≥ 75, D below.
- **Flow streak** (the combo): counts notes played correct *and* on the beat. It rewards keeping going. A Wrong breaks it; a Miss only pauses it. Multiplier ×2 at 16, ×3 at 32, ×4 at 64.
- **Nerve (health):** 100 points.

| Event | Nerve |
|---|---|
| Wrong | −8 |
| Miss | −5 |
| Stray | −2 |
| Perfect or Great | +1 |
| Clean bar | +3 |

At 0 you fail. **Chapters 0–2 have no fail**; the bar is shown for information only.

### 4.5 Fail and retry loop (the Beat Saber part)
- Restart takes **under 1 second**, with one key press.
- The fail screen shows the bar you reached ("Failed at bar 14/32"), a **best-bar marker** so you can see progress even while failing, and your top misread ("bass G ↔ B"). It offers three choices:
  - a **60-second Flash Drill** on exactly those notes,
  - **Loop bars 12–15**,
  - **Retry with new music**.

### 4.6 Wait mode: used only to introduce new notes
Wait mode stops the music until you play the right note. It trains the "stop and fix" habit that ruins sight-reading, so:
- It is used only for **brand-new notes** in drills and in the Practice Room. It never appears in scored runs.
- You leave it per note once your median response is ≤ 1.5 s.
- On an error, the correct note is ringed on the staff after 2 s, and you must play it. There is no hunting around.

---

## 5. Help and scaffolds, and how they fade

Every help fades **per note**, not globally. **No help is ever on during exams or mastery checks.** A visible *help dependence %* shows the share of correct notes that had help active; it should trend to 0.

| Help | Rule |
|---|---|
| Note name *before* playing | Never shown automatically. A "hint" button is available only for notes you have seen fewer than 10 times, it costs score, and it disappears at 90% mastery. |
| Note name *after* playing | Shown for 400 ms under the notehead after a hit, while the note is still being learned. This reinforces symbol → name without letting you skip reading. |
| Slow tempo | Starts where you hold 90%. +5% after a passage at ≥ 92%, −10% after one below 75%. |
| Hands separate | Hands together only once each hand alone is ≥ 90% at the target tempo. |
| Keyboard diagram | Appears once, during onboarding, to show where Middle C is. Never again. |

---

## 6. Progression and unlocking

**Your level is a measurement, not a reward.** No XP for time played, no currency, no loot.

**Mastery model:** every *item* has its own record.
- Item types: note × clef × register, interval × direction, rhythm cell, key signature, chord shape, hand-coordination type.
- Stored per item: accuracy, median response time, response-time consistency, a spaced-repetition interval, and the last date seen.
- **Fluent** means ≥ 95% correct, median response ≤ 0.8 s, and consistent speed, across at least 3 different days.

**Gate Exam** (to unlock the next chapter):
- **5 consecutive never-seen exercises**, each on the first attempt, at the chapter's top tempo, with:
  - ≥ 95% correct pitches,
  - ≥ 90% of notes on time (±100 ms, tightening to ±60 ms from Chapter 6),
  - no stops longer than 1 beat.
- No help active, and a 30 s silent preview allowed (as in real sight-reading exams).
- A failed Gate costs only a **1-day cooldown**, which encourages the rest that learning needs.

**Adaptive difficulty:** keeps runs at about **85% accuracy**, where learning is fastest. It adjusts tempo first, then note density, then range. You can pick **Comfortable / Stretch (recommended) / Push me** on every run, and the game says why it chose what it did ("Tempo 72 because bass F and A are still slow").
- **Stuck** (3 sessions below 75%, or a Gate failed twice): the game diagnoses the 2–3 notes or rhythms at fault and offers a 5-minute targeted drill at a lower tempo.
- **Bored** (above 97% and fast): it offers a test-out or an early preview of the next concept.

---

## 7. Anti-cheat: ways to "win without reading" and the fix for each

| Exploit | Fix |
|---|---|
| Memorising songs | ~80% of scored material is generated and never repeats. Songs count on the first attempt only. Replays can be transposed. |
| Learning the generator's habits | Varied starting notes, keys and leaps. 10–15% "surprise" notes (an unexpected leap or accidental). If accuracy on surprises drops below normal, you are predicting, not reading. |
| Screen position or lane memory | No lanes, ever. Layout varies every time. |
| Playing by ear | The melody is never played before you. The backing track contains no melody. |
| Fixing notes by ear | Only the first key press counts. A correction is still an error. |
| Mashing keys | Extra keys are errors. A *hunting index* (wrong presses per note) above 0.3 lowers the tempo or level automatically. |
| Looking at your hands | "Eyes-up" drills where notes vanish 300 ms after they appear. |
| Note-by-note reacting | The Eyes Ahead shutter, plus measuring your **read-ahead span**. |

**Memorisation alarm:** if repeat scores are far above first-attempt scores, the game flags it and gives you more fresh material.

---

## 8. Proving it really works (the transfer test)

Every 2 weeks, and at Chapters 5, 7 and 10:
1. **Paper Mode test** on a held-out pool of real pieces you have never seen in the game.
2. **Real paper:** the app generates a **printable PDF**. You put it on the music stand and play while the app listens through MIDI. Your paper score must be within 5 points of your screen score.
3. **Transposition and clef check:** the same melodic shape in another key or clef. If your score collapses, you learned a pattern, not the notes.

**Decision rule:** if game scores rise and paper scores don't, new content is frozen and more Paper Mode reading is mixed in.

---

## 9. Practice session (15–30 min a day)

| Phase | Length | Content |
|---|---|---|
| Warm-up | 3–5 min | Spaced-repetition review of fading and weak notes |
| New | 3–5 min | At most 2–3 new items, introduced only when fewer than 20% of active items are below criterion |
| Main | 6–12 min | 3–6 Sight-Reading Runs, mixed and adaptive, or the Daily Read |
| Song or Gate | 3–5 min | One first-time Recital sight-read or a Gate attempt |
| Cool-down | 1–2 min | Free play, then a summary: what changed on your Reading Map, plus one tip for tomorrow |

The game suggests stopping at about 30 minutes, because short daily sessions beat marathons. Spaced reviews return at 1, 3, 7, 16 and 35 days. A miss halves the interval. Bass clef is weighted 1.5× until it is as fast as treble.

---

## 10. Stats and motivation (honest only)

- **Reading Map** (the centrepiece): a grand staff where every note is coloured by mastery: grey = not yet, outline = learning, filled = fluent, dimmed = fading.
- **Reading speed:** notes per minute read correctly on unseen music, charted weekly.
- **Comfortable tempo** per chapter: the BPM at which you hold 90% on unseen music.
- **Read-ahead span:** how many beats ahead you can read. Beginners manage about 1; good readers 3–4.
- **Then vs now:** every 4 weeks, replay a passage at week-1 difficulty and compare.
- **Practice calendar** without guilt: no streak counter that punishes missed days.
- **Excluded:** leaderboards on fixed songs, points for replays, cosmetics for time played.

---

## 11. UX

### Screens
- **Home:** a large "Continue" card and an input status chip ("Roland FP-10 connected").
- **Level Map:** chapter nodes show tiny staff snippets.
- **Gameplay.**
- **Results.**
- **Stats / Reading Map.**
- **Library:** sorted by reading level.
- **Settings.**
- **Setup wizard.**

Everything is at most two steps from Home.

### Gameplay screen
- The **staff fills the middle 70%**. A thin top bar shows the level and tempo, and a thin progress line sits at the bottom. No numbers near the staff.
- The staff looks like paper: off-white `#F7F3EA` with ink `#141414`. Dark mode changes only the surrounding interface.
- **Feedback appears on the staff itself** and is colour-blind safe. Every colour is paired with a shape:
  - **Correct:** blue `#0072B2` fill and a small tick, then the note dims to grey.
  - **Wrong:** a vermilion `#D55E00` **X-notehead at the pitch you actually played**, plus a ring around the written note. You see the mistake as a distance on the staff ("a 3rd too high"), which is reading practice in itself.
  - **Early or late:** a small amber `#E69F00` tick to the left or right of the note.
  - **Missed:** a hollow notehead with a dashed ring.
  - **Flow streak:** a soft glow at the screen edge, in peripheral vision only.

### Juice (only after a note is played)
- The notehead flashes gold (Perfect) or white (Great) with a small upward burst.
- A fully Perfect bar turns gold and stays gold, so the page ends up looking gilded.
- A backing layer is added after 3 clean bars.
- On a miss, the backing track dips briefly, then the correct pitch sounds quietly about 300 ms *after* the window closes. This is switched off in exams.
- The results screen stamps your grade and shows a heatmap of the piece.
- With "reduced motion" on, particles are dropped.

### Results screen
Shows only what changes what you practise next:
- one sentence such as "92% correct, tending 40 ms late",
- your grade,
- **trouble notes** on a grand staff,
- your **slowest reads**,
- **confusions** ("F played when A was written, 5×"),
- **one recommended next drill** as a button.

### Setup
- **MIDI:** "press any key", and the device is detected by name. If nothing arrives in 10 s, a troubleshooting checklist appears. An unsupported browser gets a clear message plus a "use the microphone instead" button.
- **Keyboard range:** press your lowest and highest key; 25/49/61/88-key boards are detected. Music is generated only within that range and is never moved to another octave.
- **Microphone (iPad):** an explainer before the system permission prompt, a 3 s quiet check, then "play Middle C".
- **Latency calibration** (about 20 s): play along with 16 clicks. The app uses the median and allows a manual ±5 ms nudge.

### First run (about 6 minutes, zero knowledge)
You advance each step by playing:
1. Lines and spaces.
2. Higher on the staff = further right on the keyboard.
3. Treble clef, and Middle C (the only keyboard picture in the whole app).
4. Steps vs skips.
5. Play D and E by reading alone.

Then comes your first slow run. You finish having *read real music*.

### Hands stay on the keys
Menus can be controlled from the MIDI keyboard:

| Key | Action |
|---|---|
| Middle C | OK |
| D | Next |
| B | Previous |
| Lowest key | Back |
| Sustain pedal | Start / pause |

Optional **"read the menu" mode:** each option shows a notehead, and you play that note to choose it. The computer keyboard also works: Space, Enter, Esc, arrow keys, R for retry, M for metronome.

---

## 12. Technical plan

- **Stack:** plain JavaScript modules, **no framework and no build step**, hosted on GitHub Pages. Tests run with Node's built-in runner.
- **Input layer:** one interface for MIDI, microphone (the existing tested YIN detector) and the computer keyboard (for debugging). Every event carries an audio-clock timestamp.
- **Clock:** `AudioContext.currentTime` is the single source of truth. MIDI timestamps are converted to it, and latency offsets come from calibration.
- **Judge:** pure functions with no screen code, fully tested with fake MIDI streams.
- **Notation:** **VexFlow** (MIT licence, Bravura font). Each bar is engraved once, cached, and moved. The existing hand-drawn staff is fine for the MVP.
- **Content format:** JSON with explicit note spelling (F♯ vs G♭ matters for reading).
  - Importers for **MusicXML** (main) and **ABC** (thousands of folk tunes). MIDI files are handled only by an offline script.
- **Song sources (legal):** OpenScore (CC0), Mutopia, the PDMX dataset (public-domain and CC MuseScore files), and ABC folk collections. You can also import your own MusicXML files.
  - An offline script grades difficulty and simplifies songs: melody in the right hand, and the left hand reduced to root, then root + 5th, then full.
- **Generator:** seeded, rule-based, and musical:
  - 4- or 8-bar phrases built on a chord progression.
  - Rhythm cells for the level.
  - A mostly stepwise melody with chord tones on strong beats, and a step back after every leap.
  - Biased toward your weak notes, plus 10–15% surprise notes.
- **Storage:** IndexedDB for progress, plus a backup export/import JSON file. Installable as a web app (PWA) and works offline, including on the iPad home screen with the microphone.

---

## 13. Build order

| Phase | What you get | Size |
|---|---|---|
| **1. MVP** | MIDI input, onboarding, Chapters 0–2, scrolling treble staff (existing renderer), generated runs, judge, scoring and fail, per-note stats | ~1.5k lines |
| **2. Rhythm and feel** | VexFlow engraving, metronome, count-in, calibration, timing windows, juice, results screen, Chapters 3–4 (bass clef) | ~1.5k lines |
| **3. Two staves** | Grand staff, page mode, shutter, Chapters 5–7, spaced repetition, Gate Exams, Reading Map | ~1.5k lines |
| **4. Real music** | MusicXML/ABC importers, song library and Recitals, Chapters 8–10, Paper Mode, printable PDF transfer test | ~1.5k lines + scripts |
| **5. Polish** | iPad microphone mode, PWA/offline, backup, adaptive difficulty tuning | ~800 lines |

Every phase is playable and useful on its own. **Phase 1 alone already teaches you the first notes.**

**Biggest risks:**
- Keeping input, audio and visuals in sync. Calibrate early and test with fake MIDI.
- The quality of automatically simplified real songs. Lean on naturally simple sources.

---

## 14. Where the experts disagreed, and the decision made

| Topic | Disagreement | Decision |
|---|---|---|
| Wait mode | The UX specialist wanted it as the beginner default. The teacher said never as a main mode, because it builds the stop-and-fix habit. | Only for introducing new notes, never in scored runs. |
| Note names | UX: letters inside noteheads for 3 levels. Teacher: never. | Never *before* you play. Shown briefly *after* a hit while a note is new. Paid hint only for very new notes. |
| Scrolling vs a still page | The game designer wanted scrolling for feel. The teacher wanted still lines like paper. | Scrolling only in Chapters 0–3, then page mode, then Paper Mode. |
| Proportional spacing | The game designer wanted it early. The teacher and the learning scientist were against it. | First built with engraved spacing. **Changed after play-testing:** a scrolling staff with engraved spacing speeds up and slows down (whole notes moved at ~60% speed) and notes reached the line up to 65 ms off the beat. Scrolling now uses equal width per beat; rhythm is still read from the note shapes. A non-scrolling page view with engraved spacing is planned for the "real songs" phase. |
| Juice, grades, combo | The game designer wanted plenty. UX wanted almost none. | Juice only after the hit, colour-blind safe, with a reduced-motion option. Grades kept for generated runs. Combo rewards *keeping the beat*, not perfection. |
| Streaks | The learning scientist said streaks help. The progression designer said they cause guilt. | A practice calendar without a streak penalty. |
| Hearing the correct note after a miss | | Yes, quietly and only *after* the window. Off in exams. |
| Unlock rule | Everyone agreed: unlocks come from proven skill on unseen music, never from time played or replaying songs. | Gate Exams as described in §6. |
