# Workout Pacer V2

Build a new app for my iPhone that runs my gym workouts. It's a web app I add to my home screen. This replaces an app I already have (V1). V1 works, but it's slow and confusing to use. Start from zero on design, navigation and screens.

> **Updated 2026-12-18, after the mockup review.** The chosen design is `mockups/workout-blocks-mockup.html` (the "blocks" mockup). Order of priority: my message of 2026-12-18, then that mockup, then this file. This file has been rewritten to match both.
>
> **Changed 2026-12-22, after testing at the gym.** `workout-list-mockup.html` is now the design: one checklist on cream, not blocks, and rest no longer turns the screen green. Where this file says otherwise (the look, grips, single-tap Done, Start beside Done, gold for "go"), the "Gym fixes" section of `DECISIONS.md` wins.

## Goal

1. Save me time in the gym.
2. Save clean results to Obsidian, so my Personal Terminal app can track progress.

Nothing else is a goal. Charts, analytics and history browsing belong in Personal Terminal, not here.

## Where I lose time

| Problem | What the app must do |
|---|---|
| I get distracted between sets | Rest starts by itself when a set is done, and the app gets my attention when it ends |
| I look up how to do an exercise | My cues are on the workout screen, one tap away at most, and I can edit them there |
| I look up what I did last time | Last session's numbers, and my note to myself about what to change, are already showing |
| I fiddle with the app and edit workouts | Any change takes seconds and never leaves the workout screen |

## The workout screen

This is the app. Everything else is secondary. It follows the blocks mockup closely: its look, layout and behavior. Its code is a throwaway reference, and its grey state menu is not part of the app.

**Layout, top to bottom:**
- A small, quiet line: minutes left and the projected finish time.
- The **clock block**, a rounded block at the top used for both sets and rest: set time, side 1 or 2, over time, rest countdown and what's next. It's hidden when there is nothing to time.
- The **list of exercise blocks**, which scrolls. The rest of the workout stays visible during rest.
- The **dock** at the bottom, which holds only buttons: Done, Start, −15 / Skip / +15, Save set, the next-time arrows and Still going.

**Exercise blocks:**
- Each exercise is its own rounded block. A superset is one block holding its exercises.
- Dragging a block by its grip reorders it. Dropping it on the middle of another block makes a superset. Dragging must work well with a thumb on a real iPhone: no accidental scrolling or text selection, and the list scrolls when the drag nears an edge. Edit also offers a no-drag way to reorder and to pair.
- The current exercise is open: a dark green header with its name, then its sets in a table (weight, reps, time or distance), the current set with − / + and the numbers, last session's numbers, my next-time arrow and note, and Cues and Edit.
- Tapping the current exercise's name minimizes it to one line showing the next set. It stays minimized as the workout advances, until I open it or tap another exercise.
- Upcoming exercises show their name, "each side" if two-sided, and their minutes (or "1 of 3 done").
- Finished exercises show only a checkmark. Tapping one opens it so I can see and fix its sets.
- Warm-ups start expanded and work exactly like normal exercises. Once they're all done, they fold into one "Warm-up" line I can reopen.
- Small labels must be readable at arm's length.

**Typing numbers:** tapping any weight, reps, time or distance opens the iPhone number keypad with the current value selected. Weight allows decimals. The − and + buttons stay. The same goes for set time and rest under Edit. Values like 167.5 must fit without being cut off. The keypad must not cover the number I'm editing. If a timer ends or the screen updates while I'm typing, the keypad stays open and what I typed is kept.

**Tap budgets (treat these as requirements):**

| Action | Taps |
|---|---|
| Log a set that matched the pre-filled numbers | 1 |
| Log a set with one number changed | 3 or fewer |
| See cues | 1 or fewer |
| Switch to any other unfinished exercise | 1 to 2 |
| Pair two exercises as a superset, or split them | 3 or fewer |
| Switch an exercise between one and two sides | 3 or fewer |

Done logs the set. I can correct it afterward by tapping it.

**Pre-filled numbers** come from last session's same set. If I change the weight, the next set carries the new weight; reps still come from last session.

**Changing things mid-workout**, all without leaving this screen:
- Jump to any exercise in any order. Partly finished ones keep their progress and stay in the list.
- Create or split a superset, even if some sets are already done
- Add, skip, swap or reorder exercises, and add or remove sets
- Change how an exercise is tracked, its sides, set time, rest and get-ready countdown

When I finish, ask once whether to save those changes to the template. Never interrupt during the workout to ask.

## Timers

- **Rest** starts when I tap Done. I can skip it or add and remove time.
- **Set time is optional on every exercise**, and editable mid-workout along with rest. Edit also shows the exercise's total time.
- **When set time runs out**, each exercise either waits for me (the default; the clock counts over time) or starts rest by itself. If it starts rest by itself, the set is logged as assumed and the dock shows "Still going" in case I wasn't finished. Assumed sets are easy to fix.
- **Starting a timed exercise:** tapping Start on its first timed set begins a 10-second get-ready countdown. I can skip it, and change its length per exercise. Later sets start by themselves when rest ends.
- **Two-sided timed sets** use a short countdown to switch sides, with no tap needed.
- **Supersets** rest after both exercises by default. I can turn on a rest between them for any superset, and start a rest on the spot mid-superset.
- **Learn my pace.** Use my real set times to suggest better set times. Suggest only; don't change them silently. Assumed sets don't count as real times.
- Store when a timer ends, never a ticking counter, so times are right if the phone was locked or the app was closed.
- Save after every action. Reopening the app resumes exactly where I was.

## Keeping the screen on

A free web app can't alert me while the phone is locked, and I've accepted that. Design around it:

- Keep the screen awake for the whole workout, and turn that back on whenever I return to the app. If the phone refuses (Low Power Mode, for example), tell me clearly.
- **Make rest readable from a few feet away**, with the phone on a bench: a huge countdown in the clock block, and what's next with its weight and reps. The screen turns deep green during rest, and the open block shrinks so the rest of the workout stays in view.
- When rest ends, beep and make a full-screen change I'd notice out of the corner of my eye. Give a short warning at 10 seconds.
- The beep should play over my music without stopping it. iPhones don't let web apps vibrate, and the silent switch can mute the beep, so never rely on sound alone.
- Guard against accidental taps while the screen stays on.
- If I do lock the phone or switch apps, show the right state the moment I come back, including how long ago rest ended. For exercises that start rest by themselves, mark any sets that passed while I was away as assumed.
- Don't add a server or push notifications to work around this.

## Exercises

Not everything is weight x reps. Each exercise has:

- **What it tracks:** any combination of weight, reps, time and distance. Examples: bench press is weight + reps, plank is time, weighted plank is weight + time, suitcase carry is weight + distance.
- **Sides:** both together, or each side separately. When separate, logging one value applies to both sides. Weight is always the same on both sides. Reps, time or distance can differ, and then I enter left and right.
- Cues, rest, optional set time, what happens when set time runs out, get-ready countdown, and alternatives for when a machine is taken
- Units are pounds and yards only. There is no kilogram option anywhere in V2.

These settings live on the exercise, with one compact editor that opens from the workout screen. In V1, "per side" was only in the template editor, so I couldn't fix it mid-workout. Changing an exercise never rewrites past results.

## Next time

After an exercise's last set, the dock offers an optional up or down arrow, and an optional short note. Skipping them takes no taps. Next time I do that exercise, both show prominently in its block. They don't change the filled-in numbers.

## Before and after

- **Before:** opening the app shows today's workout, already chosen from my rotation. One tap starts it. I can pick another, or set a time limit and have it suggest what to cut.
- **After:** a short summary, optional notes, energy (1-5) and pain, then one tap to save to Obsidian. After every three workouts, the finish screen reminds me to make a backup.
- **Templates:** simple to build and reorder. They don't need to be fancy.

## Obsidian export

Keep this part of V1. It works well, and Personal Terminal reads the same files.

- One markdown note per workout, sent with an `obsidian://new` link. Vault `Main`, folder `Health/Fitness/Workout Log`. Both are editable in settings.
- If the save fails or I cancel it, the workout stays in the app and I can send it again.

**The note format is a contract between two apps.** It lives in V1's `src/core/noteFormat.ts`. An identical copy is in Personal Terminal at `src/modules/workouts/core/note.ts`, and it's documented in my vault's `CLAUDE.md` under "Workout notes". Reuse that file instead of reinventing it. Existing notes must keep working.

**Known bug to fix.** V1 drops the weight when a set has weight + distance or weight + time. A 50 lb, 40 yd carry is saved as just `40yd`. The format gets these additions (approved 2026-12-18):

| Case | Cell |
|---|---|
| Weight + distance | `50 x 40yd` |
| Weight + time | `25 x 45s` |
| Sides that match | Written once: `40 x 10` |
| Left and right differ (reps, time or distance; weight is shared) | `40 x L10 / R8`, `L30s / R25s`, `50 x L40yd / R30yd` |
| Next time | In the existing Notes column: `next: up; slower on the way down`. There is no `try:` part. |

Old notes must still read correctly. Today's parser doesn't understand the new cell shapes, so both copies change together. **Approved edits outside the V2 folder, and nothing else outside it:**

- In `C:\dev\personal-terminal`: update `src/modules/workouts/core/note.ts` and its tests to match the new format, and commit that. Don't rebuild Personal Terminal; its workout tracking isn't built yet.
- In my vault at `C:\Users\cstau\Vaults\Main`: update only the "Workout notes" section of `CLAUDE.md`. Never edit existing workout notes.

Do this last, once V2 works. In both places, first check for uncommitted changes. If there are any in a file you need, leave that file alone, and put the change in a patch file in the V2 folder instead. Otherwise make one separate local commit in each, and don't push. Run Personal Terminal's tests before and after. Cover old and new formats with tests.

## V1: what to use and what to ignore

V1 is at `C:\dev\workout_pacer`. Treat it as **read-only**.

**You may read and reuse:**
- `src/core/noteFormat.ts`, `src/core/workoutNote.ts`, their tests, and `src/core/__fixtures__/`
- `src/core/backup.ts` and `src/core/types.ts`, so V2 can import a V1 backup
- `src/core/runner.ts` and its tests, only as a list of edge cases
- `src/components/sound.ts` and `src/components/useWakeLock.ts`, for what V1 learned about iPhone sound and keeping the screen on

**Do not read** `src/features/`, anything else in `src/components/`, `SPEC.md` or `CLAUDE.md`. I don't want V1's screens or plan to shape this one.

**Import my data.** V2 must import V1's JSON backup: exercises, cues, templates, rotation and completed past workouts (mainly so "last time" works from day one; old history needs little effort). Abandoned workouts are not imported. Move "per side" from template items to the exercise. Show a summary of what came in and what didn't. My real backup will be in `private/` in the V2 folder. Test the import with it.

**My data stays private.** Add `private/` to `.gitignore` before the first commit. Never commit, publish or copy my real data into tests, mockups or the hosted site.

## Platform

- A home-screen web app (PWA), free to run, with no paid accounts or services. Host it on GitHub Pages like V1.
- It's only for me. No accounts, backend or tracking.
- It must work fully offline, since gym signal is bad.
- TypeScript. Choose the rest of the stack yourself, and keep dependencies few. Put workout logic in plain TypeScript with tests, separate from the screens.
- New project folder: `C:\dev\workout_pacer_v2`. Use its own repository, web address path and database name. V1 and V2 may share a github.io domain, and V2 must never touch V1's data or offline cache.
- Data lives only in the phone's browser, so ask iOS for persistent storage, offer a one-tap backup file, and remind me if it's been a while.

## Design

**It must not look AI-made.** This matters as much as the features. It should look like one person with taste designed it for one purpose.

**Chosen direction: the blocks mockup.** Cream blocks (`#fbf7e7`) on a sage ground (`#d9e0c3`), deep trail-sign green (`#1d4a32`) for the open block's header, the clock and the dock, and gold (`#f4b52e`) for "go" and rest over. Rest turns the ground deep green. The typeface is Overpass (drawn from US highway signs), bundled for offline use, with numerals that line up. **The rounded blocks are intentional**, even though the list below says to avoid rounded cards.

**Avoid the usual AI look:**
- Pill-shaped everything, soft shadows, gradients, glows or frosted glass (the rounded blocks of the chosen mockup are the exception)
- The default "tasteful cream" look: an elegant serif headline, a terracotta accent and lots of empty space
- Fake texture: paper grain, torn edges, leaves, trees or handwriting fonts
- Emoji, decorative icons, tiny all-caps labels above every section, a colored stripe down the side of boxes
- Default component-library or Tailwind styling, and Inter or system fonts used without a reason
- Cheerful or motivational copy. Use plain words, like "Rest" and "Set 2 of 3".

**Do this instead:**
- Build hierarchy from type size, weight, alignment and spacing. Use thin rules or plain space to separate things, not boxes.
- Choose one typeface with excellent numerals that line up in columns, and bundle it so it works offline. The numbers are the main visual.
- Use a small palette where every color has a job. Keep strong contrast under bright gym lights.
- Make it dense but calm, like a good printed form. One memorable idea is enough.
- Keep motion to what explains a change. No animation for show.

It also has to work for someone tired, sweaty and at arm's length: large tap targets, and the current set obvious within a second. If an element doesn't help me finish the workout faster, remove it.

## How to work

I'll review the mockups. After that, build the whole app without me. **Quality matters more than speed or finishing in one session.**

### Part 1: setup check and mockups (done 2026-12-18)

1. **Get everything you'll need from me now.** Check that you can read the V1 folder, reach Personal Terminal and the vault, build and test, and publish to GitHub Pages from this computer. Check that `private/` holds my V1 backup. Trigger any permission or sign-in prompts now, not halfway through the build.
2. **Make 3 clickable HTML mockups** of the workout screen that I can open on my phone, and tell me exactly how to open them.
   - Give them different layouts and ways of working, not just different colors. At least two should explore the cream and green direction. One can go somewhere else if you have a better idea.
   - Use a realistic workout: a barbell lift, a two-sided exercise, a plank, a suitcase carry and a superset.
   - Show the set, rest, rest over, jump-to-another-exercise, make-a-superset and edit-exercise states.
   - Before showing me, look at screenshots at iPhone size and critique each against the Design section. Redo anything that looks generic.
3. **Stop once.** Give me the mockups, your recommendation, and every question you have for the whole build in one list, each with the answer you'd choose.

### Part 2: build it all, without stopping

After I pick, write `PLAN.md` and a short `CLAUDE.md`, then build everything in this file. Don't stop between steps to report or ask.

1. Workout logic and data, with tests
2. The workout screen, then timers, supersets, jumping around and editing
3. V1 import, Obsidian export and backups
4. Before and after screens, templates, rotation, time limit and pace suggestions
5. Publish it, then make the Personal Terminal and vault changes

**While you work:**
- Commit after each working piece, and keep `PLAN.md` current, so a new session can continue from it if this one ends.
- When something is unclear, choose what best serves "save me time in the gym". Write it in `DECISIONS.md` and keep going.
- If something is blocked, work around it or finish everything else first. Stop early only if continuing could lose my data, cost money, or touch something I haven't approved.
- Creating the V2 GitHub repository and publishing its code and site are approved. The repository may be public, because it holds no personal data.

**Check your own work like a picky user:**
- Run full workouts in a real browser at iPhone size, using WebKit if you can. Include jumping around, making a superset halfway through, an unfinished auto-advance set, closing and reopening the app, and going offline.
- Count the taps for every row in the tap budget table.
- Look at screenshots of every screen and state. Compare them with the mockup I chose and the Design section, then fix what falls short. Do at least two full rounds of this.
- Export a workout, then read it back with the updated Personal Terminal parser and compare every value.
- Finish with a fresh review of the whole app against this file, and fix what you find.

### Part 3: hand it over

Some things can only be checked on my iPhone: keeping the screen on, sound over music, the home-screen install, and opening Obsidian. Build those defensively, with a visible fallback for each, and don't claim they work.

Finish with one short message containing the link, how to install it and import my data, a phone checklist that takes under 5 minutes, anything that isn't done, and the decisions I'm most likely to disagree with.

## Done means

- I can run a full workout with the phone on a bench and never miss the end of a rest
- I can do any mid-workout change without leaving the workout screen
- Every tap budget above is met
- A weighted suitcase carry, done on two sides, reaches Personal Terminal with nothing lost
- My V1 exercises, cues, templates and history are in V2
