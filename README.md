# Rekenen niveau 4

Practice app (in Dutch) for the exam *rekenen mbo niveau 4*. It currently trains the verhoudingstabel with the middle step through 1, in four levels: watch an example, fill in one cell, fill in the whole table, and take the table from a text and type the calculation.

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
| `src/scoring` | Checks a cell, an arrow, a typed line or a whole typed calculation by any route, and names the mistake |
| `src/learning` | The steps of an exercise, the hints, and progress as a replay of all records |
| `src/storage` | Saves in the browser (IndexedDB), and exchanges encrypted progress between devices |
| `src/ui` | The screens |

`src/core`, `src/content`, `src/scoring` and `src/learning` contain no screen or browser code.

## Progress

Each finished exercise is one record that is never changed. Progress is calculated from all records, so their order and duplicates do not matter. `src/core/saved-v1.json` holds progress as the first version saved it; the tests check that every later version can still read it. The records are saved in the browser on that device.

Devices can share their progress. Each device then writes one encrypted file to a private repository and reads the files of the others, after every exercise and when the app opens. A device needs the *koppelcode* for this: an access key for that one repository, and the key that encrypts the files. A linked device can show the code as a QR code with a link; the other device scans it with its camera and asks before it links. The code stands after the `#` of that link, so it is not sent to the web server. It is stored in the browser and is never part of this repository. An unfinished exercise is not shared, and the single HTML file cannot share.

## Publishing

Every push to `main` runs the tests and the build on GitHub, and publishes `dist/` on GitHub Pages if both pass. A device downloads a new version in the background and shows it the next time the app is opened.
