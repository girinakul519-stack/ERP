# RP BOY Employee App — Firebase & Signed Android APK Build Guide

## 1. Shared Firebase Configuration (RP BOY + RP BOY ADMIN)
Both applications connect to the exact same Firebase backend:
- **Project ID**: `primal-appliance-06rpq`
- **Named Firestore Database ID**: `ai-studio-e57b1107-05bb-488c-bc6b-cb10f1887d95`
- **Storage Bucket**: `primal-appliance-06rpq.firebasestorage.app`

### Required Firebase Console Steps
1. **Authentication**: Enable **Email/Password** in Firebase Console -> Authentication -> Sign-in method. Employee IDs map to `{employeeId_lowercase}@rpboy.app`.
2. **Cloud Firestore**: Rules are deployed from `firestore.rules`. Admin (`girinakul519@gmail.com`) can view all employees and routes; employees can strictly access only their own records and cannot modify Admin-controlled fields (`employeeId`, `name`, `mobile`, `assignedArea`, `routeColor`, `accountStatus: 'Suspended'`).
3. **Firebase Storage**: Enable Storage in Firebase Console and deploy `storage.rules` so selfies under `selfies/{uid}/` are readable/writable only by that employee and Admin.
4. **Firebase Cloud Messaging (FCM)**: Generate Web Push VAPID key in Project Settings -> Cloud Messaging and download `google-services.json` for Android builds.

## 2. Building a Signed Android APK (Capacitor + Android Studio)

```bash
# 1. Build production web bundle
npm run build

# 2. Initialize Android Capacitor wrapper
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "RP BOY" "com.airtel.rpboy.employee" --web-dir=dist
npx cap add android
npx cap sync android
```

### Required `android/app/src/main/AndroidManifest.xml` Permissions
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.VIBRATE" />
```

### Android Notification Channels & Battery Restrictions
- Create an `IMPORTANCE_HIGH` NotificationChannel (`rpboy_long_stay_alerts`) with sound & vibration enabled for 5-minute / 100m Long Stay Alarms.
- **Limitations**: Android Do Not Disturb (DND), revoked `POST_NOTIFICATIONS` permission (Android 13+), and OEM battery optimization (Xiaomi/Realme/Vivo/Samsung) can delay background timers or silence alarms. Prompt field employees to set Battery usage for RP BOY to **Unrestricted**.

### Generate Signing Keystore & Release APK
```bash
keytool -genkey -v -keystore rpboy-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias rpboy
```
Configure `signingConfigs.release` in `android/app/build.gradle`, place `google-services.json` in `android/app/`, then run:
```bash
cd android && ./gradlew assembleRelease
# Signed APK output: android/app/build/outputs/apk/release/app-release.apk
```
