# Architecture — Skalironauten Sync Helper

Daily standup web app: React 19 + Vite 8 + Tailwind v4 + lucide-react. No backend,
no API, no environment variables at runtime — the build is a static bundle and all
state lives in the browser.

New to the code? Read `README.md` first for what the app does and how to run it.
This file is about boundaries and contracts.

---

## 1. Subsystem layout

Five isolated subsystems under `src/modules/`. Dependencies run one way only:
`ui` → `daily` / `calendar` / `mood` → `data`. The data layer knows nothing about
React.

```
src/
├── main.tsx         # awaits initMoodLibrary(), then renders
└── modules/
    ├── data/        # aktionstage index, holiday/workday rules, storage contracts
    ├── mood/        # image library (built-in + uploads), draw logic, gallery, upload
    ├── daily/       # Heute view: Aktionstag card, mood card, Mood Check dialog
    ├── calendar/    # month grids, filters, region picker, day detail
    └── ui/          # app shell, header/tabs, Sheet dialog, shared class tokens
```

### `data/` — pure logic

Reads `aktionstage.json` (3,353 items, pre-normalized across 220 regions) without
mutating it and builds an in-memory index keyed by month/day plus a lowercase search
string (`dataLoader.ts`). `normalizeRegion.ts` cleans up scraped Wikipedia flag
alt-text artifacts. `dateUtils.ts` owns the calendar rules (using cached singleton
`Intl.DateTimeFormat` instances): a workday is Mon–Fri minus the bundesweite
Feiertage (Easter computed via the anonymous Gregorian algorithm), and
first-workday-of-week / -month derive from that. `storage.ts` is the only place
storage keys are created. `urlUtils.ts` validates external `http(s)` links.

### `mood/` — images and their history

- `moodManifest.ts` — pairs `mood-scales/*.webp` (discovered with
  `import.meta.glob`; Vite serves them in dev and copies them hashed into
  `dist/assets`) with `mood-scales.json`, which carries title, category,
  dimensions and the pre-rename `originalFile` per image. The json **id**
  (= filename without extension) is the stable identity that gets persisted.
- `moodLibrary.ts` — merges the built-in images with uploaded ones into a single
  alphabetical list, and derives usage from the saved `mood:*` entries.
  `initMoodLibrary()` runs once before the first render: it migrates stored ids
  that still use pre-rename filenames (via `originalFile`), short-circuits without
  opening IndexedDB when no custom uploads exist, and otherwise hydrates uploaded
  blobs into object URLs in a single cursor transaction while dropping orphans, so
  `getMoodImageUrl(id)` stays synchronous everywhere else. `removeMoodImage(id)`
  deletes a user-uploaded image, its IndexedDB blob, and pending draw/pick references.
- `moodBlobs.ts` — a ~30-line IndexedDB wrapper (`sync-helper` / `moodBlobs`).
  Uploaded images are far too large for `localStorage`; only their blobs go here.
- `moodManager.ts` — draws an image per dialog open, preferring never-used ones and
  always avoiding the last five (`moodRecent`); keeps the draw for the day so the
  card thumbnail and the dialog show the same picture. A gallery pick
  (`moodPick:{date}`) overrides the draw; `rerollDraw()` (the dialog's
  `Zufällig wählen`) clears the pick and replaces the day's draw.
- `MoodsView.tsx` / `MoodDetailSheet.tsx` / `MoodUploadSheet.tsx` — the gallery, the
  detail sheet with the usage list and re-use warning, and the upload form.

### `daily/` — the primary view

Date row with badges, the Aktionstag hero card with its stepper (desktop: all
entries of the day as a list) and the mood card (**never** auto-opens the dialog).
`MoodCheckModal` shows one image at a time — changing the number never changes the
picture, and selecting a number never saves. `Zufällig wählen` re-rolls the
suggestion; `Herunterladen` and `Bild kopieren` hand the image to the Teams chat
(clipboard PNG, with a download fallback).

### `calendar/` — dates at a glance

Mobile: one month per screen with a month/year jump. Desktop: twelve months for
the current or next year. Search, category chips and a searchable region picker; both per-cell counts and the
day detail sheet respect active filters (with a one-click toggle to reveal unfiltered
entries of that day). The day detail sheet hands a date plus the original unfiltered
entry index back to the daily view.

### `ui/` — shell and design tokens

Layout in the v4 Bahn-Komposition look (see `design_handoff_sync_helper/README.md`):
white app bar with a red brand mark, desktop tabs with a red underline, mobile bottom
tabs with a red top indicator. `Sheet.tsx` is a native `<dialog>` — bottom sheet on
mobile, centered dialog on desktop — which gives focus trapping, `Esc` and focus
return for free. `cls.ts` holds the shared class fragments (pill buttons, filled
inputs, cards, focus ring) as string constants so Tailwind picks them up.
`DevToolbar.tsx` renders in dev builds only.

---

## 2. State persistence

`storage.ts` exports the single `store` every reader and writer uses:
`localStorage`, in every build including the public GitHub Pages deployment.

| Key | Type | Description | Default |
|-----|------|-------------|---------|
| `mood:{YYYY-MM-DD}` | `{ value 1-9, imageId, savedAt }` | Saved Mood Check for that day. | — |
| `moodDraw:{YYYY-MM-DD}` | `string` | Image drawn for a pending (unsaved) check, so thumbnail and dialog match. Cleared on save. | drawn on demand |
| `moodPick:{YYYY-MM-DD}` | `string` | Image chosen from the gallery for that day; overrides the draw. Cleared on save. | — |
| `moodRecent` | `string[]` | Last 5 drawn image ids; new draws avoid them. | `[]` |
| `moodImages` | `{ id, title, sourceUrl?, builtIn, width, height, addedAt }[]` | Metadata of uploaded images. The pixels live as blobs in IndexedDB, linked by `id`. | `[]` |
| `ui` | `{ lastRoute, calendarMonth, filters:{q,category,region} }` | Last tab (`daily` / `calendar` / `moods`), calendar month, filters. | defaults |

**Derived, never stored:** `isWorkday`, `isFirstWorkdayOfWeek`,
`isFirstWorkdayOfMonth`, `entriesForDate(date, filters)`, and image usage
(how often an image was picked and when) — the last one is read back out of the
`mood:*` entries so a second counter cannot drift out of sync.

---

## 3. Budgets and polish

- **Initial load** under 100 ms; the action-day index is built once at import time.
- **60 fps** on dialog opens, stepper changes and selection.
- **No infinite animations.** 150 ms for stepper and selection, 200 ms for dialogs
  and the copy success state, 2 s hold; `motion-reduce` drops every duration to 0.
- **Console stays clean** — zero unhandled warnings or errors through a full flow.
- Gallery images are `loading="lazy"`; the list is not virtualized (273 cards).

---

## 4. Assets

- `aktionstage.json` and `mood-scales/` stay at the repository root.
  `moodManifest.ts` discovers them with `import.meta.glob`; Vite hashes them into
  `dist/assets` on build, while the filename remains the persisted identity.
- Uploaded images never enter the repository: blob in IndexedDB, metadata in the
  store, both per device.
- `Source Sans 3` is self-hosted from `public/fonts/` (OFL license alongside), so
  the app makes no third-party requests.
- `vite.config.ts` sets `base: './'` so the build works both under
  `user.github.io/repo/` and on a custom domain, and injects a
  `Content-Security-Policy` meta tag into production builds
  (`default-src 'self'`; `img-src` and `connect-src` additionally allow `blob:` so
  uploaded images can be displayed, copied as PNG, and downloaded). Static JSON
  datasets (`aktionstage.json`, `mood-scales.json`) split into a separate `data`
  chunk so app-code updates don't invalidate cached datasets. The dev server skips
  the CSP — HMR and Fast Refresh need inline scripts.

---

## 5. Monthly data refresh pipeline (`scripts/`)

`.github/workflows/update-action-days.yml` runs on the 1st of each month using a
two-job split-privilege model (`import` runs untrusted npm/scraper code with
`contents: read` and uploads an artifact; `publish` runs no npm code, unpacks outside
the workspace, validates regular files, commits, and triggers `pages.yml` on `main`):

1. `scripts/export-welcher-tag-md.mjs` (`npm run data:export`) — crawls
   `welcher-tag-ist-heute.org` into `aktionstage_welcher_tag_pruefung.md`.
2. `scripts/compare-kuriose-feiertage.mjs` (`npm run data:compare`) — cross-checks
   against `kuriose-feiertage.de` into `aktionstage_kuriose_feiertage_abgleich.md`
   and `aktionstage_gesamt_pruefung.md`.
3. `scripts/update-aktionstage-from-review.mjs` (`npm run data:update`) — merges new
   entries into `aktionstage.json` while preserving curated entries and filtering out
   footer/site-page URLs.

Shared hardened utilities live in `scripts/lib/{html,http,match}.mjs`.
