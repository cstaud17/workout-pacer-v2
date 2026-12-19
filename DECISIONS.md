# Decisions

Choices made where the spec, the blocks mockup and the 2026-12-18 message left room. Each one serves "save me time in the gym".

## Workout screen and timers

- **Exercises that track time (plank) count down their own time.** The countdown is the time filled in from last session, not a separate set time, as in the mockup. Their set time setting is hidden.
- **When a plank's countdown ends, it logs the set and starts rest by default** ("starts rest by itself"), marked assumed with Still going, as in the mockup. Other exercises wait for me by default. Either can be changed in Edit.
- **Still going gives 15 more seconds.** For a held exercise, its logged time is what the clock had plus the seconds since, plus however long I keep going.
- **The 10-second get-ready runs only before the first timed set of an exercise.** Later sets start by themselves when rest ends. After switching to an exercise mid-way, its next timed set also starts from Start (it has no rest leading into it).
- **The switch between sides of a timed two-sided set is 5 seconds.**
- **Done always logs, even while a clock runs.** Start sits beside Done on timed exercises (as in the mockup), so a set can be logged without its clock.
- **A Done tap within 0.7 seconds of the screen changing is ignored**, as a guard against double taps and taps meant for what was there before.
- **Mid-superset rest on the spot uses the rest of the exercise just done.**
- **Pace:** the time a set took runs from when it could begin (rest over, Start, or switching to it) to Done. The median of the last 12 measured sets (5 s to 10 min) is my pace. It's suggested in Edit only for exercises with a set time, when it differs by 5 s or more, rounded to 5 s. Time estimates use it for untimed exercises; otherwise 40 s a set.
- **Minutes on upcoming blocks** count sets plus rests; a superset counts half its rest per set, since it rests once a round.

- **A superset alternates in list order**, also when made halfway (no catching up one exercise first). It rests once the round wraps back to the top. Pair under Edit keeps the current exercise first. Dropping one block on another puts the dragged one second.
- **While a number is being typed**, the dock steps aside (the keypad covers that space anyway), and a set the clock would log waits until the keypad closes. Rest still ends on time; the number stays as typed.
- **Numbers are typed in plain units:** seconds for time, set time and rest (Edit shows 1:30 when not typing), yards, pounds with one decimal.
- **Timed exercises that track time (plank) show only Start**, as in the mockup: the clock logs the time held. Done during the set logs what was held so far.
- **The next-time strip lasts for the rest after an exercise's last set.** The finish screen offers the same arrows for every exercise, so nothing is lost by skipping it.
- **Move up / Move down under Edit skips finished exercises**, since those are only a checkmark.
- **Sides that differed** are entered with "Sides differed" under the current set, which adds a Right row (weight shared).
- **Two-sided timed sets beep at the switch and when side 2 starts**, as well as at the end.
- **If the phone won't keep the screen on**, the quiet line says "Screen may lock" and, tapped, how to set Auto-Lock. No hidden-video trick.

## Data and import

- **Units are pounds and yards.** Any kilogram sets in a V1 backup become pounds (rounded to 0.5 lb), and the import report says so.
- **V1 import:** rest and set time move from template items to the exercise, using the value its items use most. "Per side" on any item makes the exercise two-sided. Archived exercises and templates, and unfinished workouts, are left out. V1's notes on single sets move into that workout's notes, since V2 has no per-set notes. "Same" next-time hints are dropped (V2 has only up and down). Importing the same backup again replaces rather than duplicates.
- **Weights of 0 are written as bodyweight** (`BW x 12`), or left out for carries and holds.

## Obsidian

- **The Target column says how many sets** (`3 sets`, `2 sets per side`), because V2 has no rep targets.
- **The Notes cell puts `next:` first** (`next: up; slower on the way down`), as in the message. The parser reads either order, so old notes still read.
- **A workout counts as sent once Save to Obsidian is tapped.** The app can't see whether Obsidian saved it, so every finished workout keeps a Send again button on the home screen's list of recent workouts.

- **Saving changes to the template is off unless chosen** on the finish screen ("Save to template" / "Keep template"), so the one-tap save to Obsidian never changes a template by surprise.

## Before and after

- **A time limit cuts whole exercises from the end** (a superset as a whole, warm-ups never), and I can put any back before starting.
- **Saving changes to the template** covers order, sets, supersets, rest within supersets, and exercises added, removed or swapped. Exercises skipped today, or cut for time, stay in the template.
- **Exercise settings (sides, rest, set time, cues, what it tracks) are saved on the exercise at once**, since they live on the exercise. Only template structure waits for the question at the end.
- **The backup reminder** shows on the finish screen after every third finished workout since the last backup.
- **Set times from V1** come from that exercise's template items or the exercise's own default. V1's app-wide default work time is not given to every exercise, so untimed exercises stay a single Done tap.
- **Backups** open the iPhone share sheet (Files, AirDrop, Mail) when it can take a file, and download otherwise. Cancelling doesn't count as a backup.
- **Offline:** the page comes from the network when it answers within 3 seconds, so updates arrive, and from the kept copy otherwise.
- **Finishing early** sends only the exercises with sets to Obsidian. Unfinished ones stay in the template.
