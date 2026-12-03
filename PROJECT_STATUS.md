# Gym HQ — project status

_Last updated: 2026-12-03 · v1 milestone 1 of 3 (workout tracking)_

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
- On your iPhone (same Wi-Fi): run `python -m http.server 8080 --bind 0.0.0.0`, allow Python through the Windows firewall, find the PC's IPv4 with `ipconfig`, open `http://<that-IP>:8080` in Safari → Share → **Add to Home Screen** → open from the icon → Import Lift Log export (AirDrop/iCloud the .json to the phone first).

## Where records live
In the browser's localStorage under key `gymhq.v1`, **on that device, for that exact address**. The Home Screen app and a Safari tab keep separate copies, and a different IP/port is a different (empty) store. Export a backup weekly (Progress → Backup) and keep it in iCloud Drive/Files; restore replaces data (previous data kept once under `gymhq.beforeRestore`).

## Key decisions
- Plain HTML/CSS/JS, no build step, no accounts, no paid services. `core.js` = logic (tested in Node), `app.js` = UI.
- Single-user localStorage + JSON backup instead of a server/database.
- Progression rule copied from Lift Log: 2 sets, 8–12 reps, +2.5 kg once every set hits the top (editable per exercise).
- Smith machine starts as "bar not confirmed" — the app asks you once rather than guessing.

## Known gaps
- The UI hasn't been clicked through in a real browser yet. Logic tests pass and a Node smoke test renders every screen.
- No offline mode yet (would need HTTPS hosting + service worker).
- The LAN address is only for testing: if your PC's IP changes, the phone sees an empty store (export first).

## Next milestone
1. Host the app files (not `reference/`) on a free HTTPS static host (e.g. GitHub Pages) so the phone has one stable address, and add offline caching.
2. Then feature 2: Cal AI nutrition data via Apple Health. Feature 3: PT agent.
