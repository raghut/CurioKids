# The Android app

The store app is a Capacitor wrapper around the same kid screens as the website. The screens
ship inside the app; facts and stories come from the live server.

| | |
|---|---|
| Name | CurioKids |
| App ID | `com.curiokids.app` (permanent once published) |
| Left out of the app | `/admin`, `/create`, all server code (`scripts/build-app.mjs`) |
| Server address | `VITE_API_BASE`, default `https://curio-kids-alpha.vercel.app` |

New facts and stories reach the app without an update. **A new animated scene needs an app
update**, because scenes are code. Until people update, a fact using it shows its words only.

## Build

Needs JDK 21 and the Android SDK (platform 36). Android Studio installs both.

```bash
npm run app:seed    # refresh the bundled starter facts from the live server (published only)
npm run app:sync    # build the kid screens and copy them into android/
cd android && ./gradlew assembleDebug
```

The test app is `android/app/build/outputs/apk/debug/app-debug.apk`.

## Offline

iPhone apps cannot use the website's service worker, so the app keeps content in IndexedDB
(`src/lib/app/`) and falls back to the bundled starter set (`content/app-seed.json`). Screens
show what is already on the phone at once and update when the server has something newer. Unpublished items are removed from the
phone the next time that list loads online.

The starter set holds published facts and published animated-scene stories only. Generated
stories are never bundled, because their text can contain a real child's name.

## Old phones

The app runs inside the phone's **Android System WebView**, which can be years behind if the
phone does not get updates. The website targets browsers from 2023 on, so its build shows a
blank page there. `build-app.mjs` therefore compiles the app for **Chrome 80 (2020)**: older
JavaScript syntax, rewritten CSS (`app-css.mjs`) and one missing function (`app-polyfill.js`).
Anything older sees `app-too-old.html`, which asks for a WebView update.

A new browser feature used in a kid screen can break this without failing any test, so try the
app on an old WebView before a release.

## Before the first store release

- Final icon (the current one is a placeholder) and store screenshots.
- A public privacy policy page.
- An upload key, created and kept by the owner. **Never commit it.** Losing it blocks updates
  until Google resets it.
- Raise `versionCode` in `android/app/build.gradle` for every upload.
