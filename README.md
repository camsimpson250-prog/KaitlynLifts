# Kaitlyn's Lifts

Kaitlyn's lifting app. It runs in the phone's browser and can be added to the home screen like a normal app, the same way as her budget app.

- **Today:** opens on today's workout from her split (Tue and Thu are rest days, "Upper" is the alternate upper body day). Log weight and reps per set; last time's numbers show in each box. Checking a set starts the rest timer.
- **Progress:** workouts this week and month, weeks in a row, a chart per exercise (estimated 1-rep max or heaviest set, reps for bodyweight moves), best set ever and recent PRs.
- **History:** every workout, with delete.
- **Settings:** rest timer length, backup and restore.
- **Sync (optional):** Settings → "Sign in with Google" saves every workout to Firestore in the ProgOVLD Firebase project, under `users/{uid}/kaitlynLifts/{date}_{day}`. ProgOVLD's `firestore.rules` already limit each person to their own `users/{uid}` data. Without signing in, data stays on the device (browser storage) and Settings → "Save a backup" is the safety net.
- **No build step:** plain HTML, CSS and JavaScript. Run `python3 -m http.server` in this folder and visit http://localhost:8000.
- **Hosting:** Vercel, like ProgOVLD. `vercel.json` sends `/__/auth` to Firebase so Google sign-in runs on this app's own domain, which iOS needs for the home-screen app. The domain must be listed in Firebase Authentication → Authorized domains, and `https://<domain>/__/auth/handler` in the Google OAuth client's redirect URIs.

## Files
- `split.js`: her workout split. Edit this when the split changes. The same exercise id on different days shares history.
- `app.js`: screens, logging, PRs, progress charts, backups
- `sync.js`: Google sign-in and Firestore sync
- `vendor/firebase.js`: Firebase SDK 13.4.0 (app, auth, firestore) bundled into one file with esbuild, so there's still no build step
- `vercel.json`: sign-in rewrites
- `styles.css`: look and feel (light and dark mode)
- `sw.js`: lets the app open offline. Bump `VERSION` when files change.
- `manifest.webmanifest`, `icons/`: home-screen name and icon
