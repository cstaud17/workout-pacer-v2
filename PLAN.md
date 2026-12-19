# Plan

Keep this current so a new session can continue from it. Spec: `WORKOUT_PACER_V2.md`. Design: `mockups/workout-blocks-mockup.html`.

## Steps

1. [x] Spec updated to the blocks mockup and the 2026-12-18 answers
2. [x] Workout logic and data, with tests (`src/core/`: types, workout engine, plan, note export, V1 import, backup)
3. [ ] Workout screen: blocks, clock block, dock, drag to reorder and pair, minimize, fixing sets, typing numbers
4. [ ] Timers, wake lock, sound, rest-over alert, catching up after the phone was locked
5. [ ] Edit sheet: tracks, sides, sets, set time, when time runs out, get-ready, rest, totals, pace, order, pair, swap, skip, remove, cues
6. [ ] Storage (IndexedDB), save after every action, resume
7. [ ] Home, finish, templates, rotation, time limit, settings, import, backup, Obsidian
8. [ ] Offline (service worker), install icons, GitHub Pages deploy
9. [ ] End-to-end checks in WebKit at iPhone size; tap budgets; two screenshot review rounds
10. [ ] Personal Terminal `note.ts` and tests; vault CLAUDE.md "Workout notes"
11. [ ] Final review against the spec; hand-over message

## Notes for the next session

- The real V1 backup is `private/workout-pacer-2026-12-18.json` (git-ignored). `src/core/data.test.ts` imports it when present.
- GitHub repository `cstaud17/workout-pacer-v2` exists and Pages is set to GitHub Actions.
