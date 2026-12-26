# Rekenen niveau 4

Practice app (in Dutch) for the exam *rekenen mbo niveau 4*. It currently trains the verhoudingstabel with the middle step through 1.

The app is at https://stkonings.github.io/rekenen-niveau-4/. It can be installed from the browser and works offline after the first visit.

## Commands

Requires Node 20. Run `npm install` once.

| Command | Result |
|---|---|
| `npm run dev` | The app at http://localhost:5190, for this computer only |
| `npm run typecheck` | Checks all types, including that the calculation code uses no browser code |
| `npm test` | All tests |
| `npm run build` | `dist/`: the app for a web host, with the offline part (`sw.js`) |
| `npm run build:bestand` | `dist-bestand/rekenen-niveau-4.html`: the whole app in one file that opens from disk |

## Structure

| Folder | Content |
|---|---|
| `src/core` | Exact fractions, reading typed numbers, seeded random numbers, the record format |
| `src/content` | The situations, the question generator and the explanations |
| `src/scoring` | Checks a cell, an arrow or a typed line and names the mistake |
| `src/learning` | The steps of an exercise, the hints, and progress as a replay of all records |
| `src/storage` | Saves in the browser (IndexedDB) |
| `src/ui` | The screens |

`src/core`, `src/content`, `src/scoring` and `src/learning` contain no screen or browser code.

## Progress

Each finished exercise is one record that is never changed. Progress is calculated from all records, so their order and duplicates do not matter. The records stay in the browser on that device: clearing browser data deletes them, and devices do not share them yet.

## Publishing

Every push to `main` runs the tests and the build on GitHub, and publishes `dist/` on GitHub Pages if both pass. A device downloads a new version in the background and shows it the next time the app is opened.
