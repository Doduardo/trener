# Sparta design system

*ΜΟΛΩΝ ΛΑΒΕ*, "come and take them": what Leonidas answered at Thermopylae. Classical sculpture, marble and bronze on near-black. Live sample of every part: open the app at `#/design`.

## Tokens

They live in `app/src/styles/tokens.css`; `tailwind-theme.css` turns them into utilities. Components never use raw colours.

| Role | Dark | Token |
|---|---|---|
| Background | `#151412` | `--bg` |
| Side column | `#1D1B18` | `--sidebar` |
| Surface | `#26231F` | `--surface` |
| Text | `#F1ECE3` | `--text` |
| Secondary text | `#B1A89D` | `--text-muted` |
| Accent | `#AD4031` | `--accent` |
| Bronze | `#B99A65` | `--pr` |
| Border | `#39352F` | `--border` |

- **Red** fills the main action, progress and the open item. As text or a thin line on the dark ground it is below AA, so use `--accent-text` and `--accent-line`. Destructive actions are outlined (`--danger`), never filled red.
- **Bronze** is for records and medals only.
- `--border` separates; the edge of a field is `--border-input`, which reaches 3:1.
- **Spacing** is in steps of 4 px, **radius** 4, 6 or 8 px. States: `--state-hover`, `--state-selected`, `--state-disabled`, `--focus-ring`.

## Type

Cinzel for the logo, screen titles, section titles (`.meta.slash`) and workout names (`.item-title`). Cormorant Garamond for brand lines (`.editorial`) and large figures (`.figure`). Inter for everything one works with, `.tnum` for figures that must line up. No capitals on running text.

## Layout

- **Phone:** one column, tab bar at the bottom, secondary actions in a bottom sheet. Touch targets are at least 44 px.
- **From 1024 px:** side column (232 px), tables for History and Clients, sheets become dialogs in the middle.
- **From 1280 px:** `ui/Page` shows a context panel. Its content belongs to that screen only; a screen with nothing to add (Overview, Profile) has none. Never repeat one summary on every page.
- **Overview and Profile:** the overview is the day and the clients; your own week, latest workouts, calendar and numbers are on the profile (without clients the overview shows the week too). Everything one sets is behind the gear on the profile.
- One column of text or fields stays within 760 px; tables, grids and the overview use the room up to 1600 px.
- `scrollbar-gutter: stable` keeps the page from jumping when the scrollbar comes and goes.

## Parts

- Lists are ledgers (`.ledger`), not boxes; `.data-table` is the compact table. No cards inside cards.
- State is said in words (`ui/Reasons`), colour only backs it. Avoid new badges.
- **Active workout:** set rows 44 px with 36 px fields (the tap area is the whole row height), weight and reps 20 px, rest timer 34 px. Finishing is possible at the top and after the last set. No sculptures here.
- **Sculptures:** `SculpturePanel` and `SculptureCrop` pick the figure from the workout's name or its muscles (`src/lib/sculpture.ts`). All are cut out and graded to one light from the upper right; they stand on `.obsidian`, dark in both themes. Replace a file in `app/src/assets/sculptures/` to swap one.
- **Exercises as statues:** listed in `STATUES` (`src/data/exerciseImages.ts`), so far the barbell squat and the bench press. Files are `public/exercises/statue-<id>-0`, `-1` (600 × 800, same statue, camera and base) and `-thumb` (square). Have a coach check the technique before adding one.
- **Long lists** are grouped (history by month, routines by client on a phone): `.group-head` stays at the top with the number of its rows. The two latest days read “Dnes” and “Včera” (`pastLabel`).
- **Glass** (`.glass`, `.glass-top`) only where something floats over the scrolling page: the tab bar, the strip of a running workout, the rest timer and sticky heads. Lists, cards, tables, set entry and sheets stay solid. With reduced transparency or higher contrast it turns solid.
- **Lines** stand only between the rows of a list: none above the first row, none below the last. A group of figures keeps its two. A sentence such as “nothing planned” stands without them, and icon buttons beside a section title have no frame.
- **Workout and routine names** in lists: `.workout-name` (Cinzel 20 px, accent text) comes first, then whose and when, then the figures, both muted (`ui/WorkoutLines`). Names wrap to two lines; a long client name is cut before the date is.
- **Start of the app:** `ui/Splash` raises a worn bronze shield with the red lambda (`shield.webp`, generated for the app, cut to a circle so it works on both grounds), then the name and the motto.
- **Empty screens:** `ui/Niche` puts one marble statue in a dark arch (`niche-*.webp`, 400 px high, kept offline).
- **Drawn statues:** the moving athlete (`src/ui/sketch`), the muscle map (`src/ui/muscleMap.ts`) and the small pictures share `--marble*`, `--bronze` and `--niche`, the same in both themes. Untrained muscles are marble, trained ones turn terracotta. Exercises stand in the dark niche (`bg-niche`), like the statue photos.
- **Icons:** the main sections use our own set in `src/ui/icons.tsx` (temple, dumbbell, scroll, crested Spartan helmets); tools stay Lucide. `.lucide` gives both straight ends and sharp corners.
- **Logo:** `app/brand/` has the mark (the Spartan lambda, on its own, no ring) and the wordmark (both A are a lambda, SPΛRTΛ; plain text says Sparta) as SVG for dark and light grounds and in one colour, drawn from the Cinzel outlines (SIL Open Font License). The motto is drawn too (`Motto` in `ui/Logo`), because the fonts kept offline have no Greek. App icons come from `app/public/icon.svg` with `npx pwa-assets-generator`.

## Words

One term per thing and no mixing of languages: Slovak keys in `t()`, English in `src/i18n/en`. Slovak says superséria, klesajúca séria, rekord, výkaz; English superset, drop set, PR, report. Stored values (`drop`, `warm_up`) never change with the wording.

Kept on purpose, although they carry older names: the storage keys `seria-*` and `forge-access-*`, the database and the routes. Renaming them would lose people's settings or data. The manifest's `start_url`, `scope` and icon file names stay too, so installed apps update in place.

## Phone tab bar

The one floating element: a pill of icons without visible labels (each button keeps its name for screen readers), with a red-tinted pill gliding to the open tab. This is a decision by the owner; do not turn it into a full-width bar with labels. Everything fixed above it is placed with `--tabbar-h` + `--safe-bottom`.
