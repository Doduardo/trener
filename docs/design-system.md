# ARETE design system

Concept: *The Gallery of Strength*. Live sample of every part: open the app at `#/design`.

- **Tokens** live in `app/src/styles/tokens.css`; `tailwind-theme.css` turns them into utilities. Components never use raw colours.
- **Red** (`--accent`) fills the main action, progress and the open item. As text or a thin line on obsidian it is too dark for AA, so use `--accent-text` and `--accent-line`. Destructive actions are outlined in crimson (`--danger`), never filled red.
- **Bronze** (`--pr`, `--pr-text`) is for records and medals only.
- **Fonts:** Cinzel for screen titles, section labels (`.meta.slash`) and workout names (`.item-title`); Cormorant Garamond for large figures (`.figure`) and brand lines (`.editorial`); Inter for everything one works with, with `.tnum` for aligned figures.
- **Shape:** buttons and fields 6 px, cards 8 px, sheets 12 px. Lists are ledgers (`.ledger`), not boxes.
- **Sculptures:** `SculpturePanel` picks the figure from the workout's name or its muscles (`src/lib/sculpture.ts`). The panel stays dark in both themes (`.obsidian`). None on the active workout or in dense coach screens.
- **Logo:** `app/brand/` has the mark and the wordmark as SVG for dark and light grounds and in one colour. The wordmark is drawn from the Cinzel outlines (SIL Open Font License). App icons are generated from `app/public/icon.svg` with `npx pwa-assets-generator`.
- **Artwork:** cut from the ARETE concept image and enlarged. Replace a file in `app/src/assets/sculptures/` to swap a figure.

Kept on purpose, although they carry older names: the storage keys `seria-*` and `forge-access-*`, the database and the routes. Renaming them would lose people's settings or data.

## Phone tab bar

The one floating, translucent element: a pill of icons without visible labels (each button keeps its name for screen readers), with a red-tinted pill gliding to the open tab. This is a decision by the owner; do not turn it into a full-width bar with labels. Everything fixed above it is placed with `--tabbar-h` + `--safe-bottom`.
