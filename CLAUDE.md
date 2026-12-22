# Workout Pacer V2

A home-screen web app for running gym workouts on an iPhone. The spec is `WORKOUT_PACER_V2.md`; the chosen design is `workout-sheet-mockup.html` (it replaced `mockups/workout-list-mockup.html` on 2026-12-22; its code is a throwaway reference). Progress and next steps: `PLAN.md`. Judgment calls: `DECISIONS.md`.

- Stack: Vite, Preact, TypeScript, Vitest, Playwright (WebKit) for end-to-end checks. Keep dependencies few.
- `src/core/` is plain TypeScript with tests, and never imports Preact or the database. `src/ui/` holds the screens; `src/db.ts` holds IndexedDB.
- `src/core/noteFormat.ts` is shared byte-for-byte with Personal Terminal (`src/modules/workouts/core/note.ts`). Change both together.
- Units are pounds and yards only.
- Never commit, publish or copy anything from `private/` (the owner's real data). Tests that use it run only where it exists.
- Commands: `npm test`, `npm run build`, `npm run e2e` (builds first; independent parts side by side: WebKit at iPhone size, real touches in Edge, and pictures of the awkward cases).
- Deploys to GitHub Pages at `/workout-pacer-v2/` on every push to `main`.
