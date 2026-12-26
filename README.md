# The Daily Edge

A personal, **100% offline** Android habit tracker built with HTML/CSS/JS and wrapped with [Capacitor](https://capacitorjs.com/). No account, no server, no analytics, and no internet requests — all data stays on your device.

## Download APK

A ready-to-install debug APK is included in this repository:
- [`releases/TheDailyEdge.apk`](releases/TheDailyEdge.apk)

To install on Android:
1. Download or copy `TheDailyEdge.apk` to your phone.
2. Open it from **Files** and allow **Install unknown apps** if prompted.
3. Tap **Install** (if Play Protect warns *"App not scanned"*, choose **More details → Install anyway** — it is signed with a personal debug key).

## Screenshots

| Track (Week) | Track (All Month) | Calendar |
| :---: | :---: | :---: |
| ![Track Week](screenshots/01-track-week.png) | ![Track Month](screenshots/02-track-month.png) | ![Calendar](screenshots/03-calendar.png) |

| Stats | Track Month (Dark) | Stats (Dark) |
| :---: | :---: | :---: |
| ![Stats](screenshots/04-stats.png) | ![Track Dark](screenshots/05-track-dark.png) | ![Stats Dark](screenshots/06-stats-dark.png) |

## Features

- Weekly chip views (`W1`–`W5`) and full-month grid overview
- Interactive monthly calendar heatmap with daily notes indicator
- Stats dashboard with 8-week trend chart (bundled Chart.js) and all-time ranking
- Daily journal view and full habit management (add, edit, reorder, delete)
- Light and dark themes with bundled fonts (`Inter` & `Inter Tight`)
- Local backup/restore (JSON export, Replace/Merge import, paste text, CSV export, automatic safety copies)
- Dual-storage persistence (Capacitor Preferences + WebView storage)
- Local-timezone date calculations for streaks and daily tracking

## Project Structure

- `www/` — Web app source (`index.html`, `css/`, `js/`, `fonts/`, vendored Chart.js & Capacitor)
- `android/` — Android Studio / Gradle project (Capacitor 9 / AGP 9.4.1 / Gradle 9.6.0)
- `assets/` — App icon and splash screen source images
- `tests/` — Automated functional and smoke test scripts
- `screenshots/` — Mobile UI screenshots (sample data)
- `releases/` — Built debug APK (`TheDailyEdge.apk`)
- `INSTALL-AND-REBUILD.md` — Detailed setup, data migration, and rebuild guide

## Rebuild from Source

Requirements: **Node.js LTS**, **JDK 21**, and **Android SDK** (platform 36 + build-tools).

```powershell
npm install
npx cap sync android
cd android
$env:JAVA_HOME="C:\Path\To\JDK-21"
.\gradlew.bat assembleDebug
```

The built APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
