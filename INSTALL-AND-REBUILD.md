# The Daily Edge — private Android app

A personal, offline habit tracker. Your existing HTML/CSS/JS app, wrapped with Capacitor.
No account, no server, no internet use. Data lives on your phone.

> **Status of this package:** the complete Android Studio project is included, but the APK file itself
> has **not** been built yet — the environment this was prepared in cannot download the Android SDK/Gradle.
> Building it takes ~10 minutes on your PC (Part 1). Nothing else is needed.

---

## Part 1 — Build the debug APK (one time, on your PC)

### 1. Install Android Studio
Download from <https://developer.android.com/studio> and install with the default options.
On first launch let it download the Android SDK when asked (needs internet **once**).

### 2. Open the project
1. Unzip `daily-edge-android.zip`.
2. Android Studio → **Open** → choose the **`android`** folder inside (not the top folder).
3. Wait for **Gradle sync** to finish (bottom bar). First time it downloads Gradle + libraries — a few minutes, internet required.
   - If it asks to install an Android SDK platform / accept licences, click the links and accept.
   - If you see *"invalid source release: 21"*: **File → Settings → Build Tools → Gradle → Gradle JDK** → pick **jbr-21** (the one bundled with Android Studio).

### 3. Build
**Build → Build Bundle(s) / APK(s) → Build APK(s)**.
When the popup says *APK(s) generated successfully*, click **locate**. The file is:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

Command-line alternative (Windows, from the `android` folder):
```
set JAVA_HOME=C:\Program Files\Android\Android Studio\jbr
gradlew.bat assembleDebug
```
(Mac/Linux: `./gradlew assembleDebug`.)

---

## Part 2 — Install on your phone

**Option A — copy the file (easiest)**
1. Send `app-debug.apk` to the phone (USB cable → Downloads, or Google Drive / WhatsApp-to-self / email).
2. On the phone open it from **Files** (or the app you received it in).
3. Android asks to allow *Install unknown apps* for that app → **Allow** (Settings → toggle on for that app only).
4. Tap **Install**. If Play Protect says *"App not scanned / unsafe"*, tap **Install anyway** — it is your own app, signed with your own debug key.
5. Open **The Daily Edge** from the launcher.

**Option B — USB with adb**
Phone: Settings → About phone → tap *Build number* 7× → Developer options → enable **USB debugging**. Then on the PC:
```
adb install -r app-debug.apk
```

---

## Part 3 — Move your existing data into the app

The app **cannot read** the browser storage of your old HTML file (browsers and apps are sandboxed from each other), so the move is a one-time export/import using the Export button your HTML app already has:

1. Open your old `habit-tracker.html` → scroll to the bottom → **Export JSON** (a `.json` file downloads).
2. Get that file onto the phone (Drive / WhatsApp-to-self / USB).
3. In the app: **⚙ (top right) → Restore backup** → pick the file.
4. A preview shows what's in the file vs. what's on the phone. Choose **Replace my data** (normal) or **Merge into my data**.

First launch of a fresh install shows a welcome sheet with **Restore a backup / Start with sample habits / Start empty** — you can restore right there.

Nothing is ever replaced silently: every restore, reset and habit deletion first saves a **safety copy** (Settings → Safety copies), and one automatic copy is made per day.

---

## Keeping your data safe

* Data is stored in **two places on the phone** (app storage + WebView storage) and kept in sync; if one is wiped the app repairs it from the other.
* **Uninstalling the app deletes its data.** Before uninstalling or switching phones: **⚙ → Export backup** and save the file somewhere (Drive, email to yourself…). The app reminds you if you haven't backed up for 14 days.
* If the app ever finds data it cannot read, it **pauses saving** and shows a red banner instead of overwriting anything.
* Backups are plain JSON (`the-daily-edge-backup-YYYY-MM-DD.json`). "Copy as text / Paste backup text" is an alternative if the file picker misbehaves.

## Permissions

The only permission declared is `INTERNET`, which Capacitor adds by default. The app makes **no network requests** (Chart.js and fonts are bundled; a Content-Security-Policy blocks outside connections). If you want it removed anyway: delete the `<uses-permission android:name="android.permission.INTERNET" />` line from `android/app/src/main/AndroidManifest.xml`, rebuild, and check the app still opens — that variant could not be tested in the preparation environment.

---

## Part 4 — Rebuild after you change the app

All app code is in **`www/`**: `index.html`, `css/app.css`, `js/app.js` (UI), `js/storage.js` (saving/backup).

One-time setup for editing: install **Node.js LTS** (<https://nodejs.org>), then in the top folder:
```
npm install
```

After each change:
```
npx cap sync android
```
then in Android Studio **Build → Build APK(s)** again (or `gradlew assembleDebug`) and reinstall the APK.

**Installing an update over the old version keeps your data** as long as it is built on the **same PC** (same debug signing key, `~/.android/debug.keystore`).
If you build on a different PC/account, Android refuses with *"App not installed / signature conflict"*: **export a backup first**, uninstall the old app, install the new one, then restore the backup.

To change the version shown/used by Android edit `versionCode` / `versionName` in `android/app/build.gradle`.
To change the icon: replace the files in `assets/` (1024×1024) and run `npx capacitor-assets generate --android`.

Quick preview without a phone: `npx serve www` (or any static server) and open it in Chrome — it runs in "browser mode" using localStorage only.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Gradle sync fails: *Included build … node_modules/@capacitor/android/capacitor does not exist* | Run `npm install` in the top folder (the zip ships only the small native parts of `node_modules`). |
| *invalid source release: 21* | Gradle JDK → jbr-21 (see Part 1 step 2). |
| Sync can't download anything | Internet is needed for the first sync/build only; check proxy/VPN. |
| White screen on phone | Update **Android System WebView** and **Chrome** in Play Store; then reopen. To debug: USB debugging on, Chrome on PC → `chrome://inspect`. |
| "Restore backup" file picker greys out the file | Use **Paste backup text** instead (open the .json in any text app, copy all). |
| Top/bottom bars overlap the app | Update System WebView (very old versions mis-report safe areas). |

---

## What was tested (and what was not)

Tested in a phone-sized Chromium (320, 360, 412 px and landscape) with all external network blocked, using a faithful mock of the Capacitor Preferences / Filesystem / Share / App plugins — 79 automated checks, all passing (`tests/functional.py`):
persistence across restarts; recovery when either storage copy is wiped; migration from the old localStorage keys (old keys are left untouched); every feature (tick/untick, week + whole-month views, calendar, notes, journal, stats + charts, add/edit/reorder/delete habits, themes); JSON export, Replace/Merge restore, invalid-file rejection, old-HTML-export import, paste flow, CSV, safety copies; Android back-button behaviour; unreadable-data protection; no horizontal scroll and ≥36 px touch targets; correct day at 2 AM India time.

**Not tested here** (no Android SDK/device available): the real Gradle build, the real Android share sheet / file picker, the splash screen and launcher icon on a device, and real-WebView safe-area padding. These use standard Capacitor behaviour, but treat the first install as the first real test and report anything odd.

## Differences from the original HTML app (deliberate fixes)

* **Dates are now computed in local time.** The old code used UTC for "today", streaks and the 30-day window, which is off by one day for India time (between midnight and 5:30 AM, and for streaks/trend weeks at any time).
* **Streaks** count through yesterday while today is still unticked (so a 4-day streak doesn't show 0 in the morning).
* **All-time ranking %** now divides by days since tracking began (or the habit was created), not by "days you happened to log".
* **Habit editing** (rename, icon, colour, goal) was added — the original could only create/delete/reorder.
* Icons accept any emoji (the old 2-character limit cut off emoji like 🏋️).
* Reorder/delete buttons are always visible (the old ones only appeared on mouse-hover, which phones don't have).
* Notes are saved automatically when you close a day's sheet.
* The old Week/Month tabs became: **Week** chips (W1–W5, big tap circles) + **All month** overview; the Analyze content is its own **Stats** tab; Settings holds backup/restore/reset.
