# Motion like the tab bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Segmented switches, screen tabs, tab content and bottom sheets move with the tab bar's spring and stretch.

**Architecture:** One measured indicator per control (`SegmentedControl`, `Tabs`) moved by a CSS transform transition with the existing `.tab-slide` curve, and an inner element keyed by the value running `forge-liquid`. `TabPanel` plays a Web Animations slide when `Tabs` moved in the last 400 ms. The sheet gets new open keyframes with a 6 px settle and a surface-coloured shadow under it.

**Tech Stack:** React 19, Tailwind 4, CSS in `src/styles/tokens.css`, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-18-motion-like-tab-bar-design.md`

## Global Constraints
- `prefers-reduced-motion: reduce`: no transition, no keyframe, no Web Animation for anything added here.
- Sheet closing keeps `--dur-sheet-out` (220 ms) and `forge-sheet-out`; no bounce on close.
- Accessibility roles and names of `Tabs`, `SegmentedControl`, `BottomSheet` stay exactly as they are (existing e2e use them).
- Indicators are `aria-hidden` and `pointer-events: none`.

## Review Focus
- Switch on a screen that is hidden on first render or changes width (desktop layout, rotation): the indicator must sit under the selected option, not at 0 width. Test: indicator box matches the checked radio's box after a viewport resize.
- First render: indicator already under the selected option with no slide from the left. Test: its transform has no running transition on first paint (check `getAnimations()` empty / box matches at once).
- Reduced motion: `TabPanel` plays no animation. Test: with `reducedMotion: 'reduce'`, after a tab switch `panel.getAnimations().length === 0`.
- Sheet overshoot never shows the page under it: covered by the shadow; checked by screenshot during open (manual).
- Tab switch with keyboard arrows still focuses the new tab (existing behaviour) and animates the same.

---

### Task 1: Gliding indicator in SegmentedControl and Tabs

**Files:**
- Modify: `app/src/ui/Inputs.tsx` (`SegmentedControl`), `app/src/ui/Tabs.tsx` (`Tabs`), `app/src/styles/tokens.css`
- Test: `app/e2e/motion.spec.ts`

**Interfaces:**
- Produces: `.seg-pill` (switch indicator), `.tab-line` (tabs underline), both carrying `data-indicator`; inner span keyed by value with class `tab-liquid` after a move.

- [ ] Step 1: failing e2e tests in `motion.spec.ts`: `switch: the selected background glides under the chosen option` (Profile → Nastavenia theme switch: after clicking "Svetlá", `[data-indicator]` box x/width equal the checked radio's within 1 px once settled, and right after the click the indicator has a running transition/animation); `tabs: the underline glides to the chosen tab` (client detail, click Platby: underline box equals the selected tab's box after settling); `switch indicator follows a resize` (set viewport 1440 wide then back, box still matches).
- [ ] Step 2: run `npx playwright test e2e/motion.spec.ts` → the new tests fail (no `[data-indicator]`).
- [ ] Step 3: implement. Switch: container `relative`; measure checked button `offsetLeft/offsetWidth` in `useLayoutEffect` on value and on `ResizeObserver` of the container; indicator `absolute top-1 bottom-1 rounded-sm bg-surface shadow-card` with `transform: translateX(left)` and `width`; class `tab-slide` (and width transition, same curve) only after the first measure. Buttons lose their own `bg-surface shadow-card`, sit above (`relative z-[1]`). Tabs: underline `absolute bottom-0 h-0.5 bg-accent` width `100%/n`, `translateX(index*100%)`, `tab-slide`; buttons lose `border-accent`. Inner span keyed by value gets `tab-liquid` when the hop count > 0, `--stretch` = `1 + min(hops,3)*0.18` like `TabBar`.
- [ ] Step 4: tests pass; `npx playwright test e2e/screens.spec.ts e2e/theme.spec.ts` still pass.
- [ ] Step 5: commit.

### Task 2: Tab content slides in from the tapped side

**Files:**
- Modify: `app/src/ui/Tabs.tsx`
- Test: `app/e2e/motion.spec.ts`

**Interfaces:**
- Consumes: `Tabs` onChange path from Task 1.
- Produces: module state `lastMove: { at: number; dir: 1 | -1 }` set in `Tabs` before `onChange`; `TabPanel` reads it.

- [ ] Step 1: failing tests: `tab content slides in after a tab change` (client detail, click Platby: `[role=tabpanel]` has 1 running animation); `no slide on first load and with reduced motion` (fresh page: 0 animations; under `reducedMotion: 'reduce'` after a switch: 0).
- [ ] Step 2: run → fail.
- [ ] Step 3: `TabPanel` `useLayoutEffect([id])`: if `performance.now() - lastMove.at < 400` and not reduced motion, `el.animate([{ opacity: 0, transform: translateX(dir*16px) }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' })`.
- [ ] Step 4: pass.
- [ ] Step 5: commit.

### Task 3: Sheet opens with a settle; handle stretches on pull

**Files:**
- Modify: `app/src/styles/tokens.css`, `app/src/ui/Chrome.tsx` (`BottomSheet`)
- Test: `app/e2e/motion.spec.ts`

- [ ] Step 1: failing test `a sheet opens with the settle animation` (open "Pridať" on Clients: the dialog's running animation name is `forge-sheet-settle`).
- [ ] Step 2: run → fail.
- [ ] Step 3: `@keyframes forge-sheet-settle { 0% translateY(100%) ; 72% translateY(-6px); 100% none }`, 380 ms `cubic-bezier(0.3, 0.9, 0.4, 1)` on `.sheet[open]`; `.sheet` box-shadow adds `0 24px 0 var(--surface)`. In `pull(dy)` set `--pull` = `min(dy,120)/120` on the dialog; handle bar width `calc(2.5rem + var(--pull, 0) * 1.5rem)`; reset to 0 on release. Add the new keyframe class to the reduced-motion list.
- [ ] Step 4: whole suite: `npx tsc -b`, `npm run lint`, `npx vitest run`, `npm run build`, `npx playwright test` all pass.
- [ ] Step 5: commit.
