# Séria

A workout log for a coach and their clients. It runs in the phone's browser, installs to the home screen, works offline, and keeps all data on the device (IndexedDB). There is no server and no account. Back up from Profile, Záloha.

```
npm ci
npm run dev        # development
npm test           # data-layer tests
npx playwright test  # end-to-end tests on the production build (npx playwright install chromium once)
npm run build      # production build in dist/
```

## Publishing on GitHub Pages

1. Create an empty repository on github.com (Pages on a free account needs it to be public; the repository holds code only, never anyone's training data).
2. In this folder: `git init -b main`, `git add .`, `git commit -m "First version"`, `git remote add origin <the repository address>`, `git push -u origin main`.
3. In the repository, Settings, Pages, Source: GitHub Actions. The workflow in `.github/workflows/pages.yml` runs the tests, builds and publishes. The address appears in the workflow run and in Settings, Pages.
4. On the phone open the address, then Share, Add to Home Screen (Android: menu, Install app).

Updating: push to `main`. The installed app picks up the new version the next time it opens. Data is not touched.

## Sign-in and sync (Supabase)

The app keeps its real copy of the data in the phone (IndexedDB) and mirrors it to a Supabase project, so it works
without a signal and survives a lost phone. Without a project configured (tests, `npm run dev` with no `.env`) it
runs on the phone alone, with no login.

- `supabase/0001_init.sql` creates the one table (`records`) with row level security. Run it once in the Supabase SQL editor.
- Accounts are made by the owner in the Supabase dashboard (Authentication, Users, Add user). Sign-up is switched off.
- `.env.production` holds the project address and the **publishable (anon)** key. Both are public by design.
  Never put the `service_role` / secret key anywhere in this repository.
- How it works: every change to a synced store is noted in a local queue (`src/sync/queue.ts`); a round
  (`src/sync/engine.ts`) sends the queue, then fetches what is new. The newer change to a row wins; a delete is
  sent as a marked-deleted record. The first sign-in on a device decides how phone and server meet
  (upload, download, or ask which side to keep).
- Tests: `src/sync/sync.test.ts` (two devices against an in-memory server) and `e2e/sync.spec.ts`
  (the signed-in build against a fake server). Not covered by tests: the real server's row level security with a
  second account; check it in the Supabase dashboard (Authentication, Policies) or with a second test user.

### Sign in with Google

The login screen has a "Pokračovať cez Google" button. It needs setting up once, by the owner, outside the code:

1. In Google Cloud Console create an OAuth client of type "Web application". As the authorised redirect URI give the
   callback shown in Supabase (Authentication, Sign In / Providers, Google), which looks like
   `https://<project>.supabase.co/auth/v1/callback`.
2. In Supabase switch the Google provider on and paste the Client ID and secret there. The secret lives only in Supabase.
3. In Supabase, Authentication, URL Configuration: set the Site URL to the app's address and add it to Redirect URLs
   (for example `https://doduardo.github.io/trener/`, and `http://localhost:5173/` for development).
4. Keep sign-ups switched off (Authentication, Sign In / Providers, "Allow new users to sign up"), so only accounts the owner
   made can get in. A Google account with the same verified e-mail as an existing account signs in to that account and its data.
   Any other Google account is refused with a sentence on the login screen.

The app asks Supabase for the PKCE flow: Google sends the person back to the app's address with `?code=…` before the `#`,
the app exchanges it for a session and removes it from the address.

### Exercises shared between accounts

The starter list is part of the app, so every account has it. A custom exercise can also be shared: when it is made, the
form offers "Zdieľať s ostatnými účtami" (on by default on a phone with an account). Only the exercise's name, muscle,
equipment and type go to the shared list; clients, workouts and payments never do. Every account copies new shared
exercises into its own list the next time it syncs, unless a name is already there. Only the account that made an exercise
can change it.

One-time setup: run `supabase/0002_shared_exercises.sql` in the Supabase SQL editor. Until then the app works as before and
the shared list is simply empty. Because sign-ups are off, the people who can see and add to the shared list are the
accounts the owner made.

## Import of workouts from CSV

Profile, section Import: one CSV file (the export of the Hevy app) belongs to one client. The screen shows a preview
(workouts, sets, new exercises, what is already there) before anything is stored. Exercises are matched by name,
missing ones are added as custom exercises with a guessed muscle group. Imported workouts are free (they do not use
up credit) and have stable ids, so importing the same file twice adds nothing. Code: `src/data/workoutImport.ts`,
`src/ui/WorkoutImport.tsx`; tests `src/data/workoutImport.test.ts`, `e2e/import.spec.ts`.
