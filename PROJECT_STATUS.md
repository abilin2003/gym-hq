# Gym HQ — project status

_Last updated: 2026-12-03 · v1 milestones 1–2 of 3 done (workouts, food) · hosted_

## What works
- **Today**: suggests the routine (Push / Pull / Legs) you haven't trained for the longest; shows "Resume workout" if one is unfinished; tap any routine to switch.
- **Train**: one card per exercise with *last time* (date, weight × reps per set, note) beside each set row, a double-progression target (prefilled), big −/+ steppers, ✓ to log (tap again to undo), ↻ Repeat set, + Set, Remove last, notes, add/skip exercises, Finish or Discard.
- **Load conventions** per exercise: machine/total, dumbbell per hand (`32.5/hand`), bodyweight + added (`BW`, `BW+5`), Smith plates-only (`30+bar`) or bar-counted. Labels only — logged numbers are never converted.
- **Progress**: completed sessions (tap to expand), exercises (tap for full history + settings), Backup tab (export / restore / Lift Log import).
- **Food (milestone 2)**: the "Gym HQ Food" iPhone Shortcut ([SHORTCUT.md](SHORTCUT.md)) copies Apple Health food samples (Dietary Energy, Protein, Carbohydrates, Total Fat) for the last 8 days. On Today, **Paste from Shortcut** → preview → Save. Totals are per local day and per source. Re-import replaces that source's last 7 full days (edits update, deletions clear). Unlogged days and missing macros stay unknown, never 0. Today shows kcal, protein and the last import time. Progress has a 7-day view with the workout for each day, ✓ complete marks, and an average over complete days with data (count shown).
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
In the browser's localStorage under key `gymhq.v1` (workouts and `nutrition`: per-day totals, ✓ marks, last import), **on that device, for that exact address** (the live app's data is separate from any LAN-test copy; move data with Export → Restore). The Home Screen app and a Safari tab keep separate copies, and a different IP/port is a different (empty) store. Export a backup weekly (Progress → Backup) and keep it in iCloud Drive/Files; restore replaces data (previous data kept once under `gymhq.beforeRestore`).

## Key decisions
- Plain HTML/CSS/JS, no build step, no accounts, no paid services. `core.js` = logic (tested in Node), `app.js` = UI.
- Single-user localStorage + JSON backup instead of a server/database.
- Progression rule copied from Lift Log: 2 sets, 8–12 reps, +2.5 kg once every set hits the top (editable per exercise).
- Smith machine starts as "bar not confirmed" — the app asks you once rather than guessing.
- Food arrives by **Shortcut → clipboard → paste** because no web app can read HealthKit, and a link from the Shortcut would open Safari, whose storage is separate from the Home Screen app. The Shortcut sends raw samples and Gym HQ does the adding up, which keeps the source name and an honest "unknown". There's no backend or subscription.
- Raw health files stay out of git (`.gitignore`). Tests use synthetic fixtures in `tests/fixtures/`.

## Known gaps
- Food on the iPhone still needs checking: whether Cal AI writes protein, carbs and fat, and how its edits and deletions show up (see SHORTCUT.md).
- Click-tested on the live site at phone size (start, ±weight, log, repeat, reload-resume, finish, Progress, "last time" next session) with throwaway test data.
- Not yet confirmed on the real iPhone (Home Screen install, offline, lock/resume).

## Next milestone
1. Done: hosted free on GitHub Pages with offline caching (`sw.js`).
2. Done: feature 2, Cal AI food via Apple Health.
3. Next: feature 3, the PT agent.
- When you change app files, bump `?v=N` in index.html and `CACHE` in sw.js so phones get the new version.
