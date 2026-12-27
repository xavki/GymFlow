# GymFlow Panel

Web dashboard with your training statistics: weekly volume, calendar, sets per muscle group,
strength progress per exercise (estimated 1RM, records), body weight and the detail of each
workout.

It reads the JSON exported by the app (**Profile → Export data → JSON**). Everything is processed
in the browser; the file is not uploaded anywhere. The last file you opened is remembered in that
browser.

Available in English and Spanish: it follows the browser language and has a switch.

## Usage

```bash
npm install
npm run dev          # http://localhost:5173
```

- `http://localhost:5173/?demo` opens the dashboard with sample data.
- `?tab=overview|workouts|routines|exercises|body|nutrition` opens that view directly; `?theme=dark|light` forces the theme; `?lang=en|es` forces the language.

To build the static version (`dist/` folder, can be served from anywhere):

```bash
npm run build
```

## Structure

| File | What it does |
|---|---|
| `src/types.ts` | Export format (`schemaVersion` 1), same as the app's `DataExporter.kt` |
| `src/data.ts` | Read/validate the JSON, remember it in the browser, and the sample data |
| `src/stats.ts` | Calculations: volume, working sets, 1RM (Brzycki ≤ 12 reps), records, streaks |
| `src/charts/` | Own SVG charts (lines, columns, bars, calendar) with tooltip and keyboard support |
| `src/views/` | Views: Summary, Workouts, Routines, Exercises and Body (Statistics), Nutrition |
| `src/ui.tsx` | Shared components: cards, figures, badges, empty states, loading skeletons, progress ring |
| `src/icons.tsx` | Own SVG icons (no dependencies) |
| `src/i18n.ts` | English/Spanish texts and locale |
| `src/theme.ts`, `public/theme-init.js` | Light/dark theme |
| `src/navigation.ts` | Sections, tabs and `?tab=` parsing |
| `tests/` | Dependency-free tests (`npm test`, Node test runner): theme and navigation |

Calculation rules (the same as the app): warm-up sets do not count towards volume, sets or
records; the estimated 1RM only uses sets of 1 to 12 repetitions.

When the backend exists, it is enough to add a function in `src/data.ts` that returns the same
`GymExport` from the API: the rest of the dashboard does not change.

## Nutrition

**Nutrition** tab (only when the dashboard is linked to your server): daily goals, quick logging
of the plan's meals (D1–D3, C1–C4, M1–M3, Cn1–Cn4), serving adjustment, history of the last
30 days and goal editing. Unlike the rest of the dashboard, this tab **writes** to the server
(`/api/nutrition/*`): PostgreSQL is the source of truth and the browser stores nothing. Each entry
carries a UUID generated here, so a retry does not create duplicates. `?tab=nutrition` opens this
tab directly.

## Design

- **Navigation:** sidebar on computers (≥ 860 px) and bottom bar on phones with the five
  sections: Summary, Workouts, Routines, Statistics (Exercises and Body) and Nutrition.
  Older `?tab=` links still work.
- **Themes:** light by default; dark is chosen with the sun/moon button and remembered in this
  browser (`localStorage`, key `gymflow-panel:theme`). The system theme is not followed.
  `public/theme-init.js` applies the theme before painting to avoid flashes; it is a separate file
  because the server's CSP (`script-src 'self'`) does not allow inline scripts.
- **Colours** (variables in `src/index.css`): blue `#3978E8` and teal `#19A7A0` as accents;
  protein in blue, carbs in teal and fat in amber in every nutrition view.
- **Routines:** shows the routines already included in the export (`routines`); read-only.
