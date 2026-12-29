# Client report in the gym's printed style

Approved in chat on 2026-12-29, after a clickable preview.

## Why
The coach gives clients a printed progress report. The good-looking ones were made by hand outside the app; the app's own
report looked different, was not split by workout and had no room for a personal note. The coach should make the same
report alone, in a few minutes, for any client.

## Goals
- A4 pages: one per workout name (Fullbody A, Fullbody B...), then a page with the total and the coach's note.
- A card per exercise with at least three workouts with a weight: start, now, heaviest, change in %, a small chart.
  The start is the first workout with a weight above zero. Warm-ups and unticked sets do not count.
- The number of workouts is shown once, for everything together, and is always counted from the records.
- Total weight compared to elephants, planes and cars.
- The coach's note with an optional heading, kept with the client (backed up and synced). Empty: not printed.
- The gym's logo is uploaded in settings. It is never part of the repository, which is public.
- Whole history is the default period.

## Non-goals
- No typed-in number of workouts: a missing workout is added to the history instead.
- The old attendance figures, bar charts and per-workout tables go away.

## Approaches
1. Replace the report, print from the browser (chosen): same way to a PDF as before, one report to keep up.
2. Keep both with a switch: two layouts to maintain, and a choice the coach does not need.
3. Build the PDF in code: a large library, and text layout to redo by hand.

## Builder notes
- `clientReport()` stays: the week picture uses it. The new numbers are in `src/data/progressReport.ts`.
- Logo: setting `report_logo`, a data URL made small in the browser first. Note: `report_title`, `report_note` on the client.
- Pages are laid out at 794 px and scaled down on the screen, so the preview is the print.
