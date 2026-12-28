# HabitFlow — Offline Habit Tracker & Challenges

HabitFlow is an offline-first habit tracker packaged as both a web app/PWA and a native Android app. Android reminders use Capacitor Local Notifications: reminders are scheduled on the phone, not sent by a server. No login, Firebase, cloud sync, or paid notification service is used.

## Features
- Exactly two main sections: Tracking and Challenges.
- A 31-day horizontal date strip with today first and previous days scrollable.
- Per-habit completed days, missed days, completion percentage, and current streak, shown in both main sections.
- Overall daily productivity graphs showing completed / total activities for each day.
- Daily productivity graph (completed activities / total scheduled activities).
- Edit habits and challenge routines at any time. Deleted habits/challenge routines are archived, preserving their historical check-ins in statistics.
- Individual daily reminders for habits and challenge routines. In challenge creation, add a reminder using `Routine name @ 07:30`; omit `@ time` for no reminder.
- Android notification actions: Done and Snooze; snooze uses the routine's configured snooze interval.
- Reminder time, vibration preference, and snooze interval for regular habits. Challenge routine reminder times can be edited from the challenge detail screen.
- Previous-day check-in confirmation, light/dark themes, local data storage, JSON import/export, PWA support.

## Build the Android APK with GitHub (no Android Studio required)
1. Download and extract the ZIP.
2. Create a GitHub account if you do not already have one, then create a **new public or private repository**.
3. Upload the *contents* of this extracted folder to the repository root. Make sure `package.json`, `index.html`, `app.js`, and `.github/workflows/android-apk.yml` are at the top level / correct folder.
4. Open the repository's **Actions** tab. If GitHub asks, choose **I understand my workflows, go ahead and enable them**.
5. Select **Build HabitFlow Android APK** on the left, click **Run workflow**, and run it on your main branch. A push to `main` or `master` also triggers a build.
6. Wait for the workflow to show a green check mark. Open that workflow run, scroll to **Artifacts**, and download `HabitFlow-Android-APK`.
7. Extract the downloaded artifact ZIP. It contains `app-debug.apk`. Transfer it to your Android phone and tap it to install. Android may ask you to allow installation from that source; enable it for your browser/file manager, then install.
8. Open HabitFlow → Settings → Notifications → **Enable notifications**. Allow notification permission. If Android opens **Alarms & reminders**, allow HabitFlow to schedule exact alarms.
9. Add a habit, set its reminder time, enable **Daily reminder**, and save. For challenge routines, enter `Routine @ HH:MM` when creating a challenge, or edit a routine's reminder from the challenge details.

## How reminders work
- The Android app schedules local notifications on your phone. They do not need internet and do not use a paid server.
- The app queues the next 21 days of one-time reminders and refreshes the queue when you open or return to the app. Open the app at least once every few weeks so it can keep the schedule rolling.
- Exact alarms require the Android **Alarms & reminders** permission on supported Android versions. Android battery optimisation, Do Not Disturb, manufacturer power management, disabled notification channels, force-stop, and reboot/device restrictions can still affect delivery. No app can guarantee delivery when the operating system blocks it.
- If reminders are not arriving, open Android Settings → Apps → HabitFlow → Notifications and enable them. Also check **Alarms & reminders** and set battery usage to unrestricted/allow background activity if your phone offers that option.
- The vibration preference selects a separate Android notification channel. Android remembers channel settings; if you manually change a channel's vibration setting, that device setting may take precedence.
- Snooze from the notification schedules a one-time local reminder.

## Free hosting / web version
The web version can be hosted on GitHub Pages. In repository Settings → Pages, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save. Use the HTTPS URL. Web/PWA reminders are browser-limited; use the Android APK for scheduled reminders while the app is closed.

## Data and privacy
All habit data is stored locally on the device/browser. Export a JSON backup regularly. Import replaces the current local data after confirmation. There is no account, server, cloud sync, analytics, or remote notification service.

## Developer build (optional)
Requires Node.js 22 and Java 21. Run:
```bash
npm install
npm run build
npx cap add android
npx cap sync android
# Add SCHEDULE_EXACT_ALARM to android/app/src/main/AndroidManifest.xml if you want exact alarms.
cd android
./gradlew assembleDebug
```
The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.
