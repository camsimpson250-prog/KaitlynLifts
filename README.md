# Kaitlyn's Lifts

Kaitlyn's lifting app. It runs in the phone's browser and can be added to the home screen like a normal app, the same way as her budget app.

- **Today:** opens on today's workout from her split (Tue and Thu are rest days, "Upper" is the alternate upper body day). Log weight and reps per set; last time's numbers show in each box. Checking a set starts the rest timer.
- **Progress:** workouts this week and month, weeks in a row, a chart per exercise (estimated 1-rep max or heaviest set, reps for bodyweight moves), best set ever and recent PRs.
- **History:** every workout, with delete.
- **Settings:** rest timer length, backup and restore.
- **Private by design:** all data is saved only on the device (browser storage). Use Settings → "Save a backup" now and then.
- **No build step:** plain HTML, CSS and JavaScript. Run `python3 -m http.server` in this folder and visit http://localhost:8000.
- **Hosting:** GitHub Pages serves the `main` branch.

## Files
- `split.js`: her workout split. Edit this when the split changes. The same exercise id on different days shares history.
- `app.js`: screens, logging, PRs, progress charts, backups
- `styles.css`: look and feel (light and dark mode)
- `sw.js`: lets the app open offline. Bump `VERSION` when files change.
- `manifest.webmanifest`, `icons/`: home-screen name and icon
