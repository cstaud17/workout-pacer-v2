# Decisions

## The sheet design, 2026-12-22

The design message comes first, then `workout-sheet-mockup.html` for look and layout, then the gym fixes below for behavior, then the spec. Where an older entry describes the look, this section replaces it.

**The current exercise**

- **Last time keeps its unit** (`45 × 10 reps`), though the mockup leaves "reps" out, because you asked for units on last time. Today's column is short, as in the mockup.
- **Shrinking the current set lasts for that workout.** The next workout starts with it open. Undo doesn't change it.
- **"Sides differed" sits inside the open set.** It adds a second number for the right side, labeled "left" and "right".
- **A very long name (over 24 letters) is set a little smaller**, so it takes two lines rather than three.
- **With nothing logged before**, the column says "First time" and shows a dash.
- **Resting no longer shrinks the exercise.** The mockup keeps it whole; minimizing is now yours to choose.

**The list**

- **Rows are slightly shorter while the exercise is minimized** (43 px instead of 46), so 13 exercises fit above the buttons with the timer band showing. Names that take two lines need more room. "Add an exercise" and the links are a short scroll below.
- **In the opened Warm-Up row, each exercise can be tapped to fix its sets**, not only seen.
- **A finished superset loses its bracket**; its exercises are then ordinary finished rows.

**The timer band**

- **Get ready is dark green, like a set**, as in the mockup. Only rest is the lighter green.
- **The words are the mockup's:** "Time left", "First side", "Second side", "Then Incline press, 50 × 8".

**Home and finish**

- **The green block starts below the phone's status bar**, not behind it, because iOS writes the clock there in dark text.
- **The home screen's exercises start folded** under "In this workout" (asked for after the redesign). It remembers whether I left them open. Folded, it still says how many a time limit cuts.
- **Home's sections each start with a heavy green line and a large heading**, stronger than the mockup's small grey labels.
- **Warm-ups are one "Warm-Up" row on the home screen**, with their minutes together.
- **A time limit marks its cuts in that same list.** "+" starts at 45 minutes, and going below 20 turns it off, as in the mockup. Any number can be typed.
- **The finish screen lists no sets**, as in the mockup: only the arrows, and the note if I wrote one. Warm-ups are left out unless they were given an arrow or note.
- **The big button says "Save", and Back sits beside it.** The backup reminder comes right after saving, as before.
- **The home screen icon is unchanged.** iOS would only pick up a new one after reinstalling.

**Tests**

- **Long rests in the tests skip their uneventful middle** and play the last 15 seconds in full. The suites run as independent parts side by side.

## Gym fixes, 2026-12-22

These win over anything older below, and over the spec.

**Look and timers**

- **Gold is only the last 10 seconds of rest, everywhere.** The mockup also uses it for Still going, the drag marker and "go"; those are now cream or green. Get ready doesn't turn gold.
- **Rest no longer turns the screen green** (as in the mockup). When a rest ends, the screen flashes pale green four times and beeps, also when the next set starts by itself.
- **"Rest over" counts up in the same green bar** until the set starts.
- **On a two-sided set the bar drains once per side**, so it always matches the time shown.
- **The bar is one animation the phone runs by itself**, set from when the timer ends. The page only changes once a second, exactly when the number does. If the two ever differ by more than a quarter second (screen locked, app away), the bar is set again from the real time.
- **Small "Warm-up" and "Exercises" labels** split the list while the warm-up is open, so it's clear where a drag lands. They go once the warm-up folds.

**Top and bottom of the screen**

- **The padding is measured, not assumed.** From the home screen, iOS can shorten the page and still report the full status bar and home bar (WebKit bugs 301108 and 313800), which counts them twice. The app compares its height with the screen's and pads only what is left. The button ends up level with the top of the home bar's area (34 px), or 12 px up on a phone without one.
- **The header is solid to the very top**, with 12 px extra above its text in case iOS still softens the edge.

**Press and hold**

- **Half a second for Done, Start, Skip (rest and get ready), the last Finish, and Skip / Remove under Edit.** A short tap says "Hold to log". Sliding off cancels.
- **One tap still does:** Start on the home screen (it can be discarded), −15 / +15, Save set, Undo, Still going, Rest now, and Finish on the finish screen. That last one has to be a tap, because iOS may refuse to open Obsidian from a hold.
- **−15 stops at 5 seconds**, so a tap can never end a rest.
- **Tapping another exercise while a set clock or get ready runs asks for a second tap**, since it stops the clock.
- **A logged set shows for 0.9 seconds** on the button and its row before the list moves on. Rest starts counting at once, so no rest is lost.
- **Undo stays 6 seconds** and puts everything back, including a set clock that was running. If that clock has run out meanwhile, the set waits for me instead of logging itself again. Sets the clock logged have Still going instead.

**Dragging**

- **The lifted row rides above the finger** and says what a drop would do ("Superset with Plank", "Joins the warm-up").
- **Templates drag the same way**, so there is one way to reorder.

**Warm-up**

- **A superset is warm-up or not as a whole.** An exercise paired with a warm-up joins the warm-up, and the other way round.
- **Dropping at the edge of the group** goes by the row it lands against: under the last warm-up joins, above the first exercise doesn't.
- **Up / Down at the edge of the group changes the setting** instead of the position.
- **Last time follows an exercise in and out of the warm-up**, unless today has it in both (a warm-up squat never shows the heavy sets).
- **Older templates get their warm-ups gathered at the top** when the app opens.
- **Like any template change, a changed warm-up setting asks once at the end** whether to save it to the template.

**Discard and delete**

- **Discard sits at the end of the list** by Home and Finish early, and on the finish and home screens.
- **Changes to an exercise itself** (rest, cues, sides) made during a discarded workout stay, as they always save at once.
- **Deleting steps the rotation back only when that workout was the last to move it**, and not if I've since picked what's next myself. It also comes off the backup reminder's count if no backup has it.
- **Delete is inside the workout under Recent** (tap it), which also shows what I did. Recent still lists the last six.
- **Workouts from V1 never offer to send.** They say "In Obsidian". Importing the V1 backup again would bring deleted ones back.

**Units**

- **Last time ends with what was tracked:** `185 × 5, 5, 4 reps`, `6 reps`, `50 × 40 yd`. Times are seconds under a minute (`45 sec`) and `1:00` from there. A number before × is always pounds, so it has no "lb".
- **Old sets show what they tracked then**, even if the exercise tracks something else now.

Choices made where the spec, the blocks mockup and the 2026-12-18 message left room. Each one serves "save me time in the gym".

## Workout screen and timers

- **Exercises that track time (plank) count down their own time.** The countdown is the time filled in from last session, not a separate set time, as in the mockup. Their set time setting is hidden.
- **When a plank's countdown ends, it logs the set and starts rest by default** ("starts rest by itself"), marked assumed with Still going, as in the mockup. Other exercises wait for me by default. Either can be changed in Edit.
- **Still going gives 15 more seconds.** For a held exercise, its logged time is what the clock had plus the seconds since, plus however long I keep going.
- **The 10-second get-ready runs only before the first timed set of an exercise.** Later sets start by themselves when rest ends. After switching to an exercise mid-way, its next timed set also starts from Start (it has no rest leading into it).
- **The switch between sides of a timed two-sided set is 5 seconds.**
- **Done logs a set even while its clock runs.** Before the clock starts there is only Start.
- **A tap within 0.7 seconds of the buttons changing is ignored**, as a guard against taps meant for what was there before.
- **Mid-superset rest on the spot uses the rest of the exercise just done.**
- **Pace:** the time a set took runs from when it could begin (rest over, Start, or switching to it) to Done. The median of the last 12 measured sets (5 s to 10 min) is my pace. It's suggested in Edit only for exercises with a set time, when it differs by 5 s or more, rounded to 5 s. Time estimates use it for untimed exercises; otherwise 40 s a set.
- **Minutes on upcoming exercises** count sets plus rests; a superset counts half its rest per set, since it rests once a round.

- **A superset alternates in list order**, also when made halfway (no catching up one exercise first). It rests once the round wraps back to the top. Pair under Edit keeps the current exercise first. Dropping one block on another puts the dragged one second.
- **While a number is being typed**, the dock steps aside (the keypad covers that space anyway), and a set the clock would log waits until the keypad closes. Rest still ends on time; the number stays as typed.
- **Numbers are typed in plain units:** seconds for time, set time and rest (Edit shows 1:30 when not typing), yards, pounds with one decimal.
- **Timed exercises that track time (plank) show only Start**, as in the mockup: the clock logs the time held. Done during the set logs what was held so far.
- **The next-time strip lasts for the rest after an exercise's last set.** The finish screen offers the same arrows for every exercise, so nothing is lost by skipping it.
- **Up / Down under Edit skips finished exercises**, since those are only a checkmark.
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
- **A workout counts as sent once Save to Obsidian is tapped.** The app can't see whether Obsidian saved it, so tapping a finished workout under Recent offers Send again (not for ones from V1).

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
