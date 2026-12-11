# Tréningový denník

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
