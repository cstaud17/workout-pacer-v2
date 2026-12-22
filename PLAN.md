# Plan

Keep this current so a new session can continue from it. Spec: `WORKOUT_PACER_V2.md`. Design: `workout-sheet-mockup.html`.

## Steps

1. [x] Spec updated to the blocks mockup and the 2026-12-18 answers
2. [x] Workout logic and data, with tests (`src/core/`: types, workout engine, plan, note export, V1 import, backup)
3. [x] Workout screen: blocks, clock block, dock, drag to reorder and pair, minimize, fixing sets, typing numbers
4. [x] Timers, wake lock, sound, rest-over alert, catching up after the phone was locked
5. [x] Edit sheet: tracks, sides, sets, set time, when time runs out, get-ready, rest, totals, pace, order, pair, swap, skip, remove, cues
6. [x] Storage (IndexedDB), save after every action, resume
7. [x] Home, finish, templates, rotation, time limit, settings, import, backup, Obsidian
8. [x] Offline (service worker), install icons, GitHub Pages deploy
9. [x] End-to-end checks in WebKit at iPhone size; tap budgets; two screenshot review rounds
10. [x] Personal Terminal `note.ts` and tests; vault CLAUDE.md "Workout notes"
11. [x] Final review against the spec; hand-over message
12. [x] Gym fixes of 2026-12-22: checklist redesign, timer bar, press and hold, undo, hold to drag, discard, delete, warm-up setting, units, safe areas
13. [x] The sheet design of 2026-12-22: the current exercise as a sheet, last time beside today, folding the exercise and the set, the timer band, home and finish, Sofia Sans

## Notes for the next session

- The real V1 backup is `private/workout-pacer-2026-12-18.json` (git-ignored). `src/core/data.test.ts` imports it when present.
- GitHub repository `cstaud17/workout-pacer-v2` exists and Pages is set to GitHub Actions.

## Checks

- `npm test`: core tests (the real V1 backup test runs only where `private/` exists).
- `npm run e2e`: builds, then runs independent parts side by side, then times the bar's smoothness alone; screenshots in `e2e/out/`.
  - `run.mjs log` and `run.mjs change`: two whole workouts in WebKit.
  - `gym.mjs`: the gym fixes and the sheet, with home-bar insets (`node e2e/gym.mjs buttons sheet` runs only those parts).
  - `touch.mjs`: real swipes and holds, in Edge (skipped where it isn't installed).
  - `review.mjs sheet` and `review.mjs after`: pictures of the awkward cases (long names, 167.5, 14 exercises, a superset, the keypad), and a check that nothing is cut off. Contact sheets: `review-all-*.png`.
- `node e2e/compare.mjs` after it: reads the exported note with Personal Terminal's parser and compares every value.

## Not verifiable here (needs the iPhone)

Keeping the screen on, the beep over music, the home-screen install, opening Obsidian, the keypad's room, dragging with a thumb, the status bar without its blur, and the space under the bottom button.
