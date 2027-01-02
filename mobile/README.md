# LifeCity for iPhone

A native shell ([Capacitor 8](https://capacitorjs.com/docs/v8)) around the live site, https://www.lifecity.app. Pages come from
the site, so a normal website deploy updates the app too; only changes in this folder need a new App Store version.

What the app adds (`src/lib/native.ts` on the website side): daily reminders scheduled on the phone, haptics, a screen that stays
on during focus sessions, a launch screen and an offline page.

## Home screen widgets

Four widgets (iOS 17 or later), each small and medium: **Tasks due today** (check off in place), **Focus timer** (opens the app with the
length set), **My city** (a picture from the last time the City page was open) and **Today at a glance**. In `ios/App/Widgets`:

- `WidgetStore.swift`: shared by the app and the widgets. What they keep in their common folder (App Group `group.app.lifecity`) and how
  widgets reach the website.
- `WidgetViews.swift`: what they look like. `LifeCityWidgets.swift`: when they refresh (every half hour, after midnight, after a check-off
  and whenever the app changes something).
- `Assets.xcassets`: the task icons, made by `node mobile/scripts/widget-icons.mjs`. Run it after adding icons to `src/lib/task-icons.ts`.

The signed-in website gives the widgets a key (`src/lib/native-widgets.ts`) that can only read what they show and check off tasks, through
`/api/widget`. Signing out drops it. `WidgetTests` draws every widget to a picture.

Both targets (App and Widgets) need the same team under Signing & Capabilities, with the App Group switched on.

## Open it on a Mac

Needs Node 22+ and Xcode 26+.

```bash
cd mobile
npm install
npx cap sync ios
npx cap open ios
```

In Xcode: pick the **App** target → Signing & Capabilities → choose your team (do the same for **Widgets**), pick your iPhone at the top, press Run.

## Good to know

- Bundle id: `app.lifecity`. It can't change after the first upload to App Store Connect.
- The version is `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in the Xcode project. Every upload needs a higher build number.
- The website recognizes the app by `LifeCityApp/` in the user agent (`capacitor.config.json`, `src/lib/native-ua.ts`). Keep them the same.
- `www/` holds the offline page. `www/city`, `www/tasks` and `www/focus` must exist: Capacitor won't start unless the start path is also a local file.
- No coins for turning on notifications in the app: App Review Guideline 5.1.2(i) doesn't allow it.
- App icon and launch picture: `ios/App/App/Assets.xcassets`.
- GitHub Actions (`.github/workflows/ios.yml`) builds the app and takes a simulator picture on every pull request that touches this folder.
