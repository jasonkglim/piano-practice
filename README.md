# Piano Practice

A single-page, dependency-free HTML app for daily piano practice.

- **Today** – practice timer, streak, weekly chart and a suggested daily plan.
- **Warm-up** – a new set of exercises each day (five-finger patterns, scale of the day, arpeggio, chord progression, technique drill) with on-screen keyboard, audio playback and a checklist.
- **Repertoire** – songs with status (learning / polishing / mastered / wishlist), notes, YouTube links, and uploaded PDFs / audio / images. Includes a *Find new music* page that searches IMSLP, MuseScore, Mutopia, 8notes, YouTube and Musopen in one click and lets you add finds to a wishlist.
- **Theory** – interactive lessons: note reading (treble/bass), intervals (by eye and ear), key signatures & scale degrees, building triads on the keyboard, chord quality by ear.
- **Metronome** (header) with tap tempo, and **backup/restore** (footer).

## Cloud sync (optional, free) — no more manual export/import

Sync keeps your log, songs, notes, theory progress and uploaded files identical on your computer and phone using a free [Supabase](https://supabase.com) project. Without it, the app still works and stores everything locally.

1. Create a free account and a new project at supabase.com (any name/region; save the database password).
2. Open **SQL Editor → New query**, paste the contents of [supabase-setup.sql](supabase-setup.sql) and click **Run**. This creates your private data table and file bucket (each user can only access their own rows/files).
3. (Recommended for personal use) **Authentication → Providers → Email → turn off “Confirm email”**, so you can sign in right after creating an account.
4. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable key** into [js/config.js](js/config.js). (The anon key is meant to be public; the row-level security rules from step 2 protect your data.)
5. Commit and push (see below). On each device open the app, tap **☁ Sign in to sync** in the footer, and **Create account** the first time; sign in with the same email and password on your other devices.

After that it syncs automatically on open, after every change, and every minute. Edits made offline sync when you're back online. If you edit the same song on two devices, the most recent edit wins; practice-log entries, warm-up check-offs and deletions merge. Restoring an old backup merges with the cloud copy rather than replacing it.

## Run locally

```
python -m http.server 8000
```

then open <http://localhost:8000>.

## Host it (no Python needed) and use it on your iPhone

The app is a static site and an installable PWA, so GitHub Pages hosts it for free:

1. Push this repo to GitHub (`git add . && git commit -m "Piano practice app" && git push -u origin main`).
2. In the repo: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save**.
3. After a minute the app is live at `https://<your-username>.github.io/piano-practice/`.
4. On the iPhone, open that URL in **Safari** → **Share → Add to Home Screen**. It then launches full-screen like an app and works offline.

Notes:
- Data is stored per device and, if you set up cloud sync (above), synced automatically. Without sync, use **Export backup** / **Import backup** to move it.
- iPhone: turn the silent switch off (or raise the volume) to hear the exercise playback and metronome.
- After updating the app, bump `VERSION` in `sw.js` so installed copies refresh.

Data lives in your browser (localStorage + IndexedDB for uploaded files). Use **Export backup** in the footer to save it.
