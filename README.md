# Skalironauten Sync Helper

Daily-standup companion for a small German dev team. It does one job, in under a
minute at 09:00: read today's **Aktionstag** (German commemorative day), do the
**Mood Check** (a 3×3 meme grid and a number from 1 to 9), drop the image into
the team chat.

React 19 + Vite 8 + Tailwind v4, **no backend** — everything lives in the
browser's own storage. No accounts, no server, no sync between devices, and no
third-party requests: the font is self-hosted and production builds ship a strict
Content-Security-Policy.

- **Live:** https://mgummich.github.io/skalironauten-sync-helper/
- **Docs:** https://mgummich.github.io/skalironauten-sync-helper/docs/ — a German
  handbook covering how to use the app, the architecture, the storage contracts
  and the design system.

---

## Using the app

Three tabs, and the middle of the screen tells you where you are.

### Heute

The morning routine, top to bottom:

1. **Date row** — arrows step one day; the badges say whether it is a workday and
   whether it is the first workday of the week or month. `Zu heute` appears only
   when you have navigated away from today.
2. **Aktionstag card** — name, category, region, description and a link to the source.
   Days with several entries get a stepper (`1 / 3`); on desktop all of them are
   listed on the right.
3. **Mood card** — `Mood Check starten` opens a random meme grid. Tap a field 1–9,
   then `Stimmung N speichern`. **Tapping a number never saves**, and the dialog
   never opens on its own. `Zufällig wählen` draws a different image; `Ändern`
   re-opens a saved check.
4. **`Herunterladen` / `Bild kopieren`** — the image goes into the Teams chat:
   copy puts it on the clipboard as PNG (falling back to a download where the
   clipboard API is unavailable), download saves the original file.

### Kalender

One month per screen on mobile, all twelve on desktop, switchable between the current
and the next year. Each cell shows how many Aktionstage fall on that day, plus an amber dot for
the first workday of the week. Search, category chips and a type-ahead region
picker (220 regions) filter both the cell counts and the day detail modal. Tapping a day opens its list, and
`Im Standup anzeigen` jumps back to Heute with that entry active.

### Moods

The image library, sorted alphabetically, filtered by *Alle / Ungenutzt / Genutzt /
Eigene* with counts. Opening an image shows it large along with every day it was
picked; if it has been used before, an amber note says so — using it again is still
allowed. `Für heute wählen` sets it as today's Mood Check image and opens the check.
`Hochladen` adds your own raster image (PNG/JPG/WebP/GIF up to 15 MB; title required,
source link optional); it stays on this device and can be deleted anytime from its
detail sheet.

### Keyboard and accessibility

`Tab` reaches every control with a visible focus ring, arrow keys move within the
1–9 selector, `Esc` closes any dialog and focus returns to the button that opened
it. Reduced-motion settings switch every transition off.

> **Where does my data live?** Only in this browser, on this device, in
> `localStorage` and IndexedDB. It survives a restart and is gone when you clear
> the site data.

---

## Development

Requires **Node 26** — the version CI and the Pages deployment build with.

```bash
npm install
npm run dev      # http://localhost:3000
```

```bash
npm test         # vitest, unit tests for the date and region logic
npm run build    # tsc + vite build -> dist/
npm run preview  # serve the built dist/
```

Dev builds show a thin **DEV** bar at the top: jump to any date, or wipe the local
store — handy for reproducing the first workday of a week or an empty state.

Tests live next to the code they cover (`*.test.ts` / `*.test.mjs`), covering the
data layer (`dateUtils.ts`, `normalizeRegion.ts`, `storage.ts`, `dataLoader.ts`),
mood library/draw logic (`moodLibrary.ts`, `moodManager.ts`), and scraper parsing
(`scripts/kuriose.mjs`). There are no component tests.

### Where things are

```
src/modules/
├── data/      # aktionstage.json index, holiday/workday rules, storage contracts
├── mood/      # image library (built-in + uploads), draw logic, gallery, upload
├── daily/     # the Heute view: Aktionstag card, mood card, Mood Check dialog
├── calendar/  # month grids, filters, region picker, day detail
└── ui/        # app shell, header/tabs, Sheet dialog, shared class tokens
```

`ARCHITECTURE.md` has the module boundaries and the full storage key table.

---

## Data and assets

- `aktionstage.json` — 3,353 action days with pre-normalized regions (220 unique values),
  imported directly by `src/modules/data/dataLoader.ts` and split into a dedicated
  `data` chunk at build time.
- `scripts/` — three-stage monthly action-day refresh pipeline (triggered on the 1st
  of each month via `.github/workflows/update-action-days.yml` or locally via
  `npm run data:export`, `npm run data:compare`, `npm run data:update`), producing
  the three `aktionstage_*_pruefung.md` / `*_abgleich.md` review files before updating
  `aktionstage.json`.
- `mood-scales/` — 273 mood scale images named `mood-001.webp` … `mood-273.webp`,
  described by `mood-scales.json`: one entry per image with `id`, `file`, `title`,
  `category` (Tiere, Cartoon & Animation, Film & Serie, Promis & Musik,
  Meme-Klassiker, Sport, Sonstiges), `width`, `height` and `originalFile` (the
  pre-rename filename, used once to migrate stored ids). The `id` is the stable
  identity that gets persisted. All WebP, capped at 1200px wide. To add one,
  convert it, name it the next free `mood-NNN.webp`, and append a JSON entry:

  ```bash
  magick input.jpg -resize '1200>' -strip -quality 78 mood-scales/mood-274.webp
  ```

- Uploaded images are **not** part of the repository: the blob goes into IndexedDB
  and the metadata into the normal store, both per device.
- `design_handoff_sync_helper/` — the design source. **v4 (Bahn-Komposition)** is
  binding; v3, v2 and the dark v1 are reference only. The README there describes
  every screen, state and string.

## Storage

`src/modules/data/storage.ts` is the single backing store for everything persisted:
`localStorage`, everywhere. Uploaded image files live in IndexedDB. Image usage
counts are never stored — they are derived from the saved `mood:*` entries, so a
second counter cannot drift. Key layout is in `ARCHITECTURE.md`.

## Deployment

Pushing to `main` runs `.github/workflows/pages.yml`: it builds the static bundle,
copies `docs/` into the output, and publishes to GitHub Pages. Enable Pages
with source "GitHub Actions" in the repository settings once, then it is automatic.
`.github/workflows/ci.yml` runs the tests and the build on every pull request, and
Dependabot keeps npm packages and pinned GitHub Actions current with one grouped
weekly PR.

Production builds inject a `Content-Security-Policy` meta tag
(`default-src 'self'`, images additionally from `blob:` for uploads) via a small
plugin in `vite.config.ts`; the dev server skips it because HMR needs inline
scripts.
