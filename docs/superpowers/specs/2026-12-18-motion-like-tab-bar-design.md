# Motion like the tab bar, for tabs, switches and sheets

Approved in chat on 2026-12-18.

## Why
The floating tab bar's liquid pill is the liveliest part of the app; screen tabs, segmented switches and bottom sheets
jump or slide plainly next to it. The app should move as one thing, without slowing down logging during a workout.

## Goals
- Segmented switches (`SegmentedControl`): the selected background glides to the new option with the tab bar's spring
  (`.tab-slide` curve) and stretch (`forge-liquid`, more over a longer way).
- Screen tabs (`Tabs`): the underline glides the same way.
- Tab content (`TabPanel`): the new panel slides in briefly (about 200 ms, 16 px) from the side of the tapped tab.
- Bottom sheets: open with a small settle (a few px past, then back), same feel as the bar. The handle stretches a little
  while the sheet is pulled down. Closing stays quick and plain.
- `prefers-reduced-motion`: none of this moves, as today.

## Non-goals / anti-goals
- No bounce on closing, no slower sheets: logging sets must not wait for an animation.
- Not the radio lists (set type, RPE, role options); only the two shared components and the sheet.
- No layout jump: a gap must never show under a sheet while it overshoots.

## Approaches
1. Measured indicator (chosen): one absolutely placed indicator per control, placed from the selected button's
   offsetLeft/width (switch options differ in width) or from index (tabs are equal), moved with a CSS transition, with
   the stretch keyframe on an inner element keyed by the value. Works with any label width and the existing styles.
2. Per-button backgrounds with a FLIP animation: more code, harder to keep in step with the stretch.
3. View Transitions API: not on every phone browser the app supports (older iOS), so the look would differ.

## Builder notes
- Tab content direction: `Tabs` records the last move (time, direction) in module state; `TabPanel` plays a Web
  Animations slide on mount / id change when a move happened in the last ~400 ms, so a panel that remounts and one that
  is reused both animate, and first page load does not.
- Sheet overshoot: explicit keyframes (100% -> -6px -> 0); a surface-coloured box-shadow below the sheet hides any gap.
