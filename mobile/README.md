# TuneBridge mobile apps

The App Store and Google Play apps are a [Capacitor](https://capacitorjs.com) shell around the same page as the
website (`../public`). The apps call the public TuneBridge server, so users never sign in, and the apps add:

- **Android:** TuneBridge in the system Share sheet (any shared text or link) and `tunebridge://share?url=…`.
- **iOS:** a native Share Extension (“TuneBridge” in the Share sheet finds the song and sends or copies the link right
  there), a “Create TuneBridge Link” action for Shortcuts and Siri, `https://tunebridgeapp.com/s?url=…` links that open
  in the app, and the `tunebridge://share?url=…` scheme.
- **Both:** the system share sheet, clipboard and haptics through Capacitor plugins.

Bundle id / application id: `com.tunebridgeapp.app` — it cannot change after the first store release.

## Build

```sh
cd mobile
npm install
npm run sync                     # copies ../public into www/ and updates both native projects
```

`TUNEBRIDGE_URL` picks the server the app talks to (default in `build-www.mjs`). If the site moves, also change
`TuneBridgeURL` in `ios/ShareExtension/Info.plist`, `ios/App/App/App.entitlements` and `CreateLinkIntent.swift`.

### Android

Needs JDK 21 and the Android SDK (platform 36).

```sh
npm run android:debug            # android/app/build/outputs/apk/debug/app-debug.apk, installable for testing
```

Release (Google Play wants an `.aab` signed with your upload key):

1. Create the upload key once and keep it and its passwords safe (a lost key needs a Play support reset):
   `keytool -genkeypair -v -keystore ~/tunebridge-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Create `android/keystore.properties` (ignored by git):
   ```
   storeFile=/absolute/path/tunebridge-upload.jks
   storePassword=…
   keyAlias=upload
   keyPassword=…
   ```
3. Raise `versionCode` (and `versionName`) in `android/app/build.gradle` for every upload.
4. `npm run android:bundle` → `android/app/build/outputs/bundle/release/app-release.aab`.

### iOS

Needs a Mac with Xcode 26+ (App Store Connect requires the iOS 26 SDK) and an Apple Developer Program membership.

```sh
npm run sync && npx cap open ios
```

1. The project already contains the Share Extension. Under **Signing & Capabilities** choose your team for both the
   *App* and *ShareExtension* targets.
2. Set `APPLE_TEAM_ID` (10 characters, from developer.apple.com → Membership) in the website's Vercel environment
   variables and redeploy. This publishes `/.well-known/apple-app-site-association`, which lets TuneBridge links open
   in the app. Without it they open in Safari.
3. Run on a phone, open Apple Music → Share → More → TuneBridge.

CI builds the app and extension on every pull request, without signing, and saves a simulator screenshot.

Release: set `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` on the *project* (Build Settings), so the app and extension
stay equal, then **Product → Archive → Distribute App →
App Store Connect**. Test it through TestFlight before submitting for review.

Without a Mac: a macOS GitHub Actions runner or a cloud build service such as Codemagic or Ionic Appflow
can archive and upload it using an App Store Connect API key stored as a CI secret.

## Store listings

| | App Store | Google Play |
|---|---|---|
| Account | Apple Developer Program, $99/year | Play Console, $25 once |
| Privacy policy | `https://<site>/privacy.html` | same |
| Data collection | See *App privacy* in [`store/app-store.md`](store/app-store.md) | Data safety: same question; data is encrypted in transit |
| Age rating | 4+ | Everyone (IARC questionnaire) |
| Category | Music | Music & Audio |
| Screenshots | 6.9″ iPhone (1320×2868) and 13″ iPad if iPad is supported | Phone, at least 2 |
| Also needed | Support URL: `https://<site>/support.html` | Contact email, 512×512 icon, 1024×500 feature graphic |
| Testing rule | — | New personal accounts: a closed test with 12 testers for 14 days before production |

The App Store text in both languages, form answers and reviewer notes are in [`store/app-store.md`](store/app-store.md);
screenshots are in `store/screenshots` (`node tools/store-screenshots.mjs` redraws them). Icons and splash screens
come from `public/icons/app.svg` through `node tools/build-icons.mjs`.
