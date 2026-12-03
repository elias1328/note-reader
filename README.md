# Note Reader

A rhythm game that teaches you to **read sheet music**, not to memorise songs. See [GAME_PLAN.md](GAME_PLAN.md) for the full design.

**Phase 1 (this version):**
- MIDI keyboard input, with the computer keyboard as a fallback
- First-run tutorial
- Chapters 0–2:
  - Pulse
  - Landmarks
  - Middle C Steps
- Freshly generated music every run, on a scrolling staff with real notation
- Timing judgement, grades, flow streak, Nerve and failing
- Note drills
- Results with trouble notes and misreads
- Per-note statistics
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
