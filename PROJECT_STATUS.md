# Gym HQ — project status

_Last updated: 2026-12-03 · v1 milestone 1 of 3 (workout tracking) · hosted_

## What works
- **Today**: suggests the routine (Push / Pull / Legs) you haven't trained for the longest; shows "Resume workout" if one is unfinished; tap any routine to switch.
- **Train**: one card per exercise with *last time* (date, weight × reps per set, note) beside each set row, a double-progression target (prefilled), big −/+ steppers, ✓ to log (tap again to undo), ↻ Repeat set, + Set, Remove last, notes, add/skip exercises, Finish or Discard.
- **Load conventions** per exercise: machine/total, dumbbell per hand (`32.5/hand`), bodyweight + added (`BW`, `BW+5`), Smith plates-only (`30+bar`) or bar-counted. Labels only — logged numbers are never converted.
- **Progress**: completed sessions (tap to expand), exercises (tap for full history + settings), Backup tab (export / restore / Lift Log import).
- **Saving**: every tap/keystroke writes to localStorage, so locking the phone, refreshing or reopening resumes the workout.
- **Lift Log history imported** from `reference/lift-log-export-2026-12-03.json`: 173 entries → 32 sessions (12 Oct – 30 Nov), notes kept. Each date is labelled with the routine holding ≥60% of its exercises, else "Mixed" (only 12 Oct). Originals in `reference/` are untouched.

## How to run
- Tests: `node --test tests/`
- On your PC: in this folder run `python -m http.server 8080`, open <http://localhost:8080>.
- **Live app (use this on the iPhone): <https://abilin2003.github.io/gym-hq/>**. Open in Safari → Share → **Add to Home Screen** → open from the icon → import the Lift Log export (or restore a backup). Works offline after the first open.
- Code: <https://github.com/abilin2003/gym-hq> (public; `reference/` and backups are git-ignored, never pushed).
- To publish a change: `git add -A`, `git commit -m "..."`, `git push`. The site updates in ~1 min; the phone picks it up on the second open (offline cache refreshes in the background).
- LAN testing still works: `python -m http.server 8080 --bind 0.0.0.0`, then `http://<PC IPv4>:8080` (separate data store from the live app).

## Where records live
In the browser's localStorage under key `gymhq.v1`, **on that device, for that exact address** (the live app's data is separate from any LAN-test copy; move data with Export → Restore). The Home Screen app and a Safari tab keep separate copies, and a different IP/port is a different (empty) store. Export a backup weekly (Progress → Backup) and keep it in iCloud Drive/Files; restore replaces data (previous data kept once under `gymhq.beforeRestore`).

## Key decisions
- Plain HTML/CSS/JS, no build step, no accounts, no paid services. `core.js` = logic (tested in Node), `app.js` = UI.
- Single-user localStorage + JSON backup instead of a server/database.
- Progression rule copied from Lift Log: 2 sets, 8–12 reps, +2.5 kg once every set hits the top (editable per exercise).
- Smith machine starts as "bar not confirmed" — the app asks you once rather than guessing.

## Known gaps
- Click-tested on the live site at phone size (start, ±weight, log, repeat, reload-resume, finish, Progress, "last time" next session) with throwaway test data.
- Not yet confirmed on the real iPhone (Home Screen install, offline, lock/resume).

## Next milestone
1. Done: hosted free on GitHub Pages with offline caching (`sw.js`).
2. Next: feature 2: Cal AI nutrition data via Apple Health. Feature 3: PT agent.
- When you change app files, bump `?v=N` in index.html and `CACHE` in sw.js so phones get the new version.
