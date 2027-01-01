# LifeCity for iPhone

A native shell ([Capacitor 8](https://capacitorjs.com/docs/v8)) around the live site, https://www.lifecity.app. Pages come from
the site, so a normal website deploy updates the app too; only changes in this folder need a new App Store version.

What the app adds (`src/lib/native.ts` on the website side): daily reminders scheduled on the phone, haptics, a screen that stays
on during focus sessions, a launch screen and an offline page.

## Open it on a Mac

Needs Node 22+ and Xcode 26+.

```bash
cd mobile
npm install
npx cap sync ios
npx cap open ios
```

In Xcode: pick the **App** target → Signing & Capabilities → choose your team, pick your iPhone at the top, press Run.

## Good to know

- Bundle id: `app.lifecity`. It can't change after the first upload to App Store Connect.
- The version is `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in the Xcode project. Every upload needs a higher build number.
- The website recognizes the app by `LifeCityApp/` in the user agent (`capacitor.config.json`, `src/lib/native-ua.ts`). Keep them the same.
- `www/` holds the offline page. `www/city` must exist: Capacitor won't start unless the start path is also a local file.
- No coins for turning on notifications in the app: App Review Guideline 5.1.2(i) doesn't allow it.
- App icon and launch picture: `ios/App/App/Assets.xcassets`.
- GitHub Actions (`.github/workflows/ios.yml`) builds the app and takes a simulator picture on every pull request that touches this folder.
