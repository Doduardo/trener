# Sparta

A workout log for a coach and their clients. It runs in the phone's browser, installs to the home screen, and works offline. Data lives on the device (IndexedDB) first. With a server configured (see "Sign-in and sync" below) it also signs in and syncs to Supabase, so a new phone only needs a login. Without a server there is no account. Backups to a file are in Profile, Záloha.

```
npm ci
npm run dev        # development
npm test           # data-layer tests
npx playwright test  # end-to-end tests on the production build (npx playwright install chromium once)
IPHONE_ALL=1 npx playwright test --project=iphone  # the whole set in Safari's engine too; by default the iphone project runs only the tests tagged @safari (npx playwright install webkit once)
npm run build      # production build in dist/
```

## Publishing on GitHub Pages

1. Create an empty repository on github.com (Pages on a free account needs it to be public; the repository holds code only, never anyone's training data).
2. In this folder: `git init -b main`, `git add .`, `git commit -m "First version"`, `git remote add origin <the repository address>`, `git push -u origin main`.
3. In the repository, Settings, Pages, Source: GitHub Actions. The workflow in `.github/workflows/pages.yml` runs the lint, the type check, the unit tests and the end-to-end tests (Chromium), then builds and publishes; a failing step publishes nothing, and the e2e results are attached to the run. The address appears in the workflow run and in Settings, Pages.
4. On the phone open the address, then Share, Add to Home Screen (Android: menu, Install app).

Updating: push to `main`. The installed app downloads the new version in the background and switches to it when that interrupts nothing: right after it opens, or while it is in the background, and never during a workout (`src/lib/update.ts`). Data is not touched.

## Sign-in and sync (Supabase)

The app keeps its real copy of the data in the phone (IndexedDB) and mirrors it to a Supabase project, so it works
without a signal and survives a lost phone. Without a project configured (tests, `npm run dev` with no `.env`) it
runs on the phone alone, with no login.

- `supabase/0001_init.sql` creates the one table (`records`) with row level security. Run it once in the Supabase SQL editor.
- Accounts: the login screen has "Vytvoriť účet" (e-mail and password, and what the account is for). It only works while
  "Allow new users to sign up" is on (Authentication, Sign In / Providers). Switch it off to go back to accounts made by hand
  (Authentication, Users, Add user); the screen then says sign-up is off. With "Confirm e-mail" on, the person is told to check
  their e-mail and the link signs them in (add the app's address to Redirect URLs).
- `.env.production` holds the project address and the **publishable (anon)** key. Both are public by design.
  Never put the `service_role` / secret key anywhere in this repository.
- How it works: every change to a synced store is noted in a local queue (`src/sync/queue.ts`); a round
  (`src/sync/engine.ts`) fetches what is new, then sends the queue. The newer change to a row wins; a delete is
  sent as a marked-deleted record. "Newer" uses a hybrid clock (`src/sync/queue.ts`): the phone's time, but never
  earlier than a change it has already seen, so a phone whose clock is behind still wins with an edit it makes later.
  A deleted workout, routine, plan or client wins over an edit inside it made elsewhere, and takes its rows along. The first sign-in on a device decides how phone and server meet
  (upload, download, or ask which side to keep).
- Tests: `src/sync/sync.test.ts` (two devices against an in-memory server) and `e2e/sync.spec.ts`
  (the signed-in build against a fake server). Not covered by tests: the real server's row level security with a
  second account; check it in the Supabase dashboard (Authentication, Policies) or with a second test user.

### Forgotten password

"Zabudnuté heslo?" on the login screen asks Supabase to e-mail a reset. The person can type the **code** from the e-mail
or open the **link**; either way the app then asks for a new password before it opens. The code is the reliable way on
a phone: an installed home-screen app and the browser do not share storage, so a link opened in the browser cannot finish
a request that was made in the installed app. The default e-mail has only the link, so add the code once:

1. Supabase, Authentication, Emails (or Email Templates), "Reset Password". Put `{{ .Token }}` in the text, for example:
   `<p>Kód na obnovu hesla: <strong>{{ .Token }}</strong></p>` above the existing link.
2. Supabase, Authentication, URL Configuration: the app's address must be in Redirect URLs (it already is for Google).
3. The default e-mail sender is rate limited and meant for testing; for real users set up your own SMTP (Authentication,
   Emails, SMTP Settings).

### What an account is used for

At sign-up (or, for an account made another way, the first time it opens) the person says "Som tréner" or "Trénujem sám".
It is stored as the synced setting `account_role` (`coach` or `self`; no value counts as coach, so older accounts are unchanged)
and can be changed in Nastavenia. An account that only trains on its own has no Klienti tab, no client numbers, no plans,
no payments and no bulk import, and the client addresses go back to the home screen. This is how the app is shown, not a
lock: every account only ever reads its own rows (row level security), so a person cannot see anyone else's data either way.
Linking a client's account to a coach's (the coach sees the client's workouts) is not built.

### Sign in with Google

The login screen has a "Pokračovať cez Google" button. It needs setting up once, by the owner, outside the code:

1. In Google Cloud Console create an OAuth client of type "Web application". As the authorised redirect URI give the
   callback shown in Supabase (Authentication, Sign In / Providers, Google), which looks like
   `https://<project>.supabase.co/auth/v1/callback`.
2. In Supabase switch the Google provider on and paste the Client ID and secret there. The secret lives only in Supabase.
3. In Supabase, Authentication, URL Configuration: set the Site URL to the app's address and add it to Redirect URLs
   (for example `https://doduardo.github.io/trener/`, and `http://localhost:5173/` for development).
4. With "Allow new users to sign up" off, only accounts the owner made can get in: a Google account with the same verified
   e-mail as an existing account signs in to that account and its data, any other Google account is refused with a sentence.
   With it on, any Google account can make a new account and is then asked what it will be used for.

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

### Approving new accounts

By default anyone who signs up gets in. With this step a new account (e-mail or Google) waits until the main admin approves it.

1. Supabase SQL editor: run `supabase/0004_signup_approval.sql`. Every account that exists at that moment stays approved.
   From then on the data tables accept only approved accounts, so the waiting account gets nothing from the server even
   if someone tampers with the app.
2. Make yourself the admin: a separate query, with your own e-mail:
   `insert into public.admins (user_id) select id from auth.users where email = 'tvoj@email.sk';`
3. In the app: Profil, Nastavenia (the gear), Schvaľovanie registrácií. A red dot on the Profil tab shows that someone waits. There you approve,
   decline, take access away again, or switch the whole thing off ("Vyžadovať schválenie nových účtov").
4. Optional, a notification on your phone when someone signs up (needs the rest notification from the section below
   to be turned on in the app's settings and its VAPID secrets):
   - Edge Functions, deploy `new-signup` from `supabase/functions/new-signup/index.ts` with "Verify JWT" **off**.
   - Edge Functions, Secrets: add `WEBHOOK_SECRET` (a long random text you make up) next to the VAPID ones.
   - Database, Webhooks, Create: table `account_status`, event Insert, type Supabase Edge Functions, function `new-signup`,
     and an HTTP header `x-webhook-secret` with the same text.

Until step 1 is done the app behaves as before: nobody waits and the approval page does not show.

### Notification when the rest is over (locked phone)

While the app is open it beeps and vibrates when the rest ends. With the phone locked, only a push notification can reach
it. This is Web Push, sent by a Supabase Edge Function. On iPhone it works only for the app added to the home screen
(iOS 16.4 or newer). Until the steps below are done the setting does not appear in the app.

1. Make a pair of VAPID keys, once: `npx web-push generate-vapid-keys`. The public key is not a secret; keep the private key to yourself.
2. Supabase SQL editor: run `supabase/0003_rest_push.sql` (two private tables: push subscriptions and rest alarms).
3. Supabase, Edge Functions, Secrets: add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:` and an
   address of yours; push services use it to contact you if something is wrong).
4. Deploy the function `rest-push` from `supabase/functions/rest-push/index.ts` (dashboard: Edge Functions, Deploy a new
   function, paste the file; or with the CLI: `npx supabase functions deploy rest-push --project-ref <ref>`). Leave "Verify JWT" on.
5. Put the public key in `app/.env.production` as `VITE_VAPID_PUBLIC_KEY=…` and push.
6. On the phone: Profil, Nastavenia, Upozornenie po prestávke, Zapnúť, then Vyskúšať and lock the phone.

How it works: when a rest starts, the phone writes an alarm (the end time plus 3 s) and calls the function, which waits until
then and sends the notification only if the alarm is still there. Skipping or changing the rest removes or moves the alarm,
and an app that is open at the end of the rest removes it too, so you are not told twice.

### Notification when a workout was left running

A running workout with no set ticked for 90 minutes counts as forgotten: the workout screen and the strip above the tab bar
say so, and finishing it counts its duration only up to the last ticked set. That works without a server. For a notification
with the app closed, the steps above must be done, and then:

1. Supabase, Edge Functions, Secrets: `WEBHOOK_SECRET`, a long random text (skip it if it is there already for `new-signup`).
2. Deploy the function `workout-reminder` from `supabase/functions/workout-reminder/index.ts` with "Verify JWT" **off**.
3. SQL editor: `select vault.create_secret('<the same text as WEBHOOK_SECRET>', 'webhook_secret');`
4. SQL editor: run `supabase/0005_workout_reminder.sql`. It checks every 5 minutes (pg_cron) and reports each forgotten workout once.

It goes to the phones where the rest notification is turned on. The workout must have reached the server, so one started and
left without a connection is not reported. To stop it: `select cron.unschedule('workout-reminder');`

## Exercise pictures

The starter exercises have two pictures each (start and end of the movement) in `public/exercises/`, 79 exercises, about 1.5 MB scaled down. They come from the free [free-exercise-db](https://github.com/yuhonas/free-exercise-db), which declares itself public domain (Unlicense); we rely on that declaration and did not check where the original photos came from. Exercises are matched by the starter name in `src/data/exerciseImages.ts`, so custom or renamed exercises show the muscle figure. The pictures are fetched when first shown and kept for offline use (runtime cache in `vite.config.ts`).

## Import of workouts from CSV

Profile, Nastavenia, Import: one CSV file (the export of the Hevy app) belongs to one client. The screen shows a preview
(workouts, sets, new exercises, what is already there) before anything is stored. Exercises are matched by name,
missing ones are added as custom exercises with a guessed muscle group. Imported workouts are free (they do not use
up credit) and have stable ids, so importing the same file twice adds nothing. Code: `src/data/workoutImport.ts`,
`src/ui/WorkoutImport.tsx`; tests `src/data/workoutImport.test.ts`, `e2e/import.spec.ts`.
