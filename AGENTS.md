# AGENTS.md — Contributor & AI Guide

German daily-standup companion web app (`React 19` + `Vite 8` + `Tailwind v4` + `lucide-react`).
Static client-only bundle (`base: './'`), zero backend, zero third-party network requests, German UI (`lang="de"`).

## Commands (Node >= 26)

```bash
npm run dev        # Vite dev server on http://localhost:3000 (includes top DEV toolbar)
npm test           # Vitest unit & data-integrity suite
npm run typecheck  # tsc --noEmit (covers src/ and vite.config.ts)
npm run build      # tsc && vite build -> dist/ (splits app chunk + data chunk, injects CSP)
```

Data refresh pipeline (run in order when refreshing `aktionstage.json`):
`npm run data:export && npm run data:compare && npm run data:update`

## Module Boundaries (Strict One-Way DAG)

`ui` → `daily` / `calendar` / `mood` → `data` (never import React or UI modules into `data/`).

- `src/modules/data/` — Pure logic: `dataLoader.ts` (3,353 action days indexed by `month-day` + lowercase search index), `dateUtils.ts` (singleton `Intl.DateTimeFormat`, bundesweite Feiertage via Easter), `normalizeRegion.ts` (220 regions), `storage.ts` (**only** place `localStorage` keys are constructed), `urlUtils.ts` (`safeHttpUrl`).
- `src/modules/mood/` — 273 built-in WebP grids (`mood-scales/` + `mood-scales.json`) + user raster uploads (`IndexedDB` `sync-helper/moodBlobs` via `moodBlobs.ts`, metadata in `localStorage`). `initMoodLibrary()` skips IndexedDB on cold boot when no custom uploads exist.
- `src/modules/daily/` — Primary `Heute` view (`DailyView`, `AktionstagCard`, `MoodCheckModal`).
- `src/modules/calendar/` — 1-month mobile / 12-month desktop calendar (`CalendarView`, `MonthGrid`, `RegionPicker`, `DayDetailModal`).
- `src/modules/ui/` — `AppShell`, `Header`/`BottomTabs`, native `<dialog>` `Sheet`, `Lightbox`, `ErrorBoundary`, shared Tailwind tokens in `cls.ts`.
- `scripts/` — Monthly scraper/merge pipeline sharing `scripts/lib/{html,http,match}.mjs`.

## Non-Negotiable Product & Design Invariants

1. **Mood Check UX:** Never auto-open `MoodCheckModal`. Selecting a number (1–9) **never** auto-saves (user must click `Stimmung N speichern`) and **never** changes the displayed image.
2. **Design System (v4 Bahn-Komposition):** ~60% `slate-100` background, ~30% borderless white surfaces, `slate-900` text (lightest allowed text: `slate-600`, minimum font size `14px` / `text-sm`), and **<3% red** (white app bar with `slate-200` hairline — never a red header; at most one filled `BTN_PRIMARY` per screen). Reuse tokens from `src/modules/ui/cls.ts`.
3. **Accessibility & Motion:** Touch targets >= 44x44 px on mobile; visible `FOCUS` ring on every interactive element; native `<dialog>` via `Sheet.tsx`; no infinite animations; `prefers-reduced-motion` zeroes durations.
4. **Security & CSP:** Production builds inject a strict `<meta http-equiv="Content-Security-Policy">` (`default-src 'self'`; `img-src` and `connect-src` allow `blob:` for uploaded images). Self-host all fonts/assets; validate external links with `safeHttpUrl()`; never call `localStorage` directly outside `storage.ts`.
5. **Docs Sync:** Keep `README.md`, `ARCHITECTURE.md`, and `docs/index.html` aligned whenever storage keys, counts, or workflows change.
