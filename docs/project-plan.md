# MediScan AI — Phased Development Plan & Checklist

## Overview
**CareShield AI** (formerly MediScan AI) is a production-oriented Android mobile application built with **Expo (SDK 58)**, **React Native**, **TypeScript**, **Expo Router**, **Kotlin native Android services**, and **Supabase**. It combines two modules inside one app:
1. **CareShield AI** — Prescription Scanner, OCR/AI Medicine Extraction & Document Manager (primary visible app; current icon is a temporary placeholder until final icon is provided)
2. **Hidden SOS** — Discreet Personal Safety & Emergency Alert System (accessible only via user-configured secret trigger + password)

> **Google Gemini API Status (Implemented Code — Pending Deployment & API Key)**: The client integration (`src/ai/gemini-prescription.ts`), scanner UI review fields, and Supabase Edge Function (`supabase/functions/extract-prescription/index.ts`) are written. However, a **real Gemini API request has NOT been executed yet** because `GEMINI_API_KEY` and Supabase project credentials (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) have not been configured and deployed. Until deployed, the scanner falls back transparently to local OCR text parsing (`src/ai/ocr-service.ts`). Never embed `GEMINI_API_KEY` in the Android app or frontend.

---

## Phase 0 — Project Planning and Setup (Current)
- [x] Inspect workspace and verify Node/Java/Android SDK environment
- [x] Initialize Expo SDK 58 TypeScript + Expo Router project
- [x] Configure `app.json` (`MediScan AI`, `com.mediscan.ai`, splash & adaptive icon colors)
- [x] Create design system (`src/theme/colors.ts`, `typography.ts`, `spacing.ts`, `useAppTheme`)
- [x] Create modular folder structure (`src/*`, `supabase/*`, `docs/*`)
- [x] Create core domain TypeScript types (`src/types/index.ts`)
- [x] Set up root Stack + 5-tab Bottom Navigation (`Home`, `Library`, `Scan`, `Tools`, `Settings`) with hidden SOS routes kept outside normal tabs
- [x] Document architecture, native Android requirements, and phased plan
- [x] Verify TypeScript (`typecheck`), ESLint (`lint`), and Android bundle export

---

## Phase 1 — Medicine Scanner UI & Core Functionality
- [x] Onboarding screens (value prop, language selection EN/TA, basic settings, no premature permission prompts)
- [x] Authentication UI (Create account, Sign in, guest/local mode during Phase 1)
- [x] Home Dashboard (branding, welcome, Scan/Upload CTAs, recent scans, saved prescriptions, medicine info, quick actions, doc count)
- [x] Prescription Scanner (camera capture, gallery upload JPG/PNG, boundary detection, manual crop, perspective/rotate/brightness/contrast/grayscale/BW filters, multi-page capture)
- [x] Prescription OCR & AI Extraction UI (editable structured fields, low-confidence warning: *"Unable to identify confidently. Please verify manually."*)
- [x] AI Medicine Information page (generic/brand, purpose, uses, mechanism, side effects, precautions, interactions, EN + Tamil explanation, Read Aloud TTS, favorites, share, medical disclaimers)
- [x] Document Management Library (Prescriptions, Medical Reports, Lab Reports, Other; folders, search, sort, multi-select, rename, delete, favorite, preview images/PDFs)
- [x] PDF & Image Export (single-page PNG/JPEG, multi-page combined PDF, share/save/print)
- [x] Tools Screen (functional tools only)
- [x] Settings Screen (profile, language, theme/dark mode, notifications, privacy, storage, AI/TTS prefs, about) — secret SOS setup deferred to Phase 2

---

## Phase 2 — Hidden SOS UI & Local Logic
- [x] Secret Access Setup (user-chosen Settings item, gesture type, salted hashed password, authenticated recovery)
- [x] Password Verification Gate (prevents accidental access; no hardcoded triggers or passwords)
- [x] Hidden SOS Dashboard (dark navy UI, large red hold-to-activate SOS button, 5 categories, 4 trusted contact slots, status indicators)
- [x] Central SOS Button (1-second hold with progress, cancellation countdown, unique event ID)
- [x] Emergency Categories (Fire, Robbery, Medical Emergency, Unsafe Situation, Unknown Emergency)
- [x] Trusted Contacts UI (up to 4 contacts, add/edit/delete/enable/disable, test alert, no hardcoded 911/100/112 numbers)
- [x] Emergency Profile (optional fields, secure local storage)
- [x] SOS History (event ID, category, timestamp, trigger source, location, delivery & recording status, delete/export)
- [x] Shake Detection UI (sensitivity low/medium/high, safe test mode, permission & battery guidance)
- [x] SOS Settings & Recording Workflow UI (5s audio/video attempt, retention settings)

### Phase 2 Audit & Hardening (Completed)
- **Security Improvements**:
  - Upgraded SOS passcode hashing from single-pass SHA-256 to **PBKDF2-HMAC-SHA256** (`50,000` iterations, 16-byte CSPRNG salt, 32-byte derived key) via `@noble/hashes` with constant-time comparison (`constantTimeEqual`).
  - Hardened passcode recovery/reset in Settings: requires email + full name verification for signed-in accounts (or explicit `RESET` confirmation in local guest mode) instead of one-tap bypass.
  - Increased minimum passcode length to 6 non-whitespace characters and cleared password inputs on modal dismiss.
- **Bugs Discovered & Fixed**:
  - Fixed `privacy` Settings item single-tap suppression when configured as the secret trigger.
  - Added `isExecutingSos` concurrency guard in Hidden SOS dashboard to prevent overlapping 5-second audio recordings / duplicate SOS executions, plus unmount interval cleanup for the 1-second hold timer.
  - Separated `audio` (`recordingStatus`) and `video` (`videoRecordingStatus`) + `isTest` tracking on `SOSEvent` so video restrictions are never masked by audio success.
  - Added phone number & email format validation and a `verified` toggle in the Trusted Contact editor.
  - Added `try/catch` error handling around `Share.share` in SOS History.
- **Test Results**:
  - `npx --yes @expo/agent-cli typecheck`: Passed (0 errors).
  - `npx --yes @expo/agent-cli lint`: Passed (0 errors, 0 warnings).
  - `npx expo export --platform android`: Passed (`1498` modules bundled).
  - Physical-device runtime tests: Not yet executed in this environment (no Android device bound).
- **Phase 3 Readiness**: Ready for Phase 3 (Native Android Kotlin Foreground Service & 24/7 Shake Monitoring) upon user approval.

---

## Phase 3 — Native Android SOS Services (Kotlin)
- [x] Create local Expo Native Module (`modules/native-sos/`) with `expo-module.config.json`, `build.gradle`, and `AndroidManifest.xml`
- [x] Create Expo Config Plugin (`plugins/with-native-sos.js`) so permissions survive `expo prebuild`
- [x] Implement `SOSShakeService.kt` (Android Foreground Service with persistent notification, `FOREGROUND_SERVICE_TYPE_SPECIAL_USE`, `PARTIAL_WAKE_LOCK`, accelerometer listener, and safe lock-screen trigger notification with Cancel action)
- [x] Implement `SOSShakeDetector.kt` (Low `2.8g`/3 hits, Medium `2.1g`/3 hits, High `1.5g`/2 hits, 80ms sample gap, 5s cooldown debounce)
- [x] Implement `SOSBootReceiver.kt` (`BOOT_COMPLETED` receiver restoring monitoring only when user-enabled and permitted by Android)
- [x] Implement `NativeSosModule.kt` & `src/sos/native-sos-bridge.ts` (start, stop, status, sensitivity, boot recovery, pending shake event consumption, battery optimization settings shortcut)
- [x] Integrate native monitoring controls, sensor/notification/battery status, and shake-trigger countdown into Hidden SOS UI (`src/app/hidden-sos/index.tsx`)
- [x] Verify `typecheck`, `lint`, Android Metro bundle export (`1501` modules), and `expo prebuild --platform android --no-install`
- [x] Gradle Kotlin/APK compilation (`:native-sos:compileDebugKotlin` & `assembleDebug -PreactNativeArchitectures=arm64-v8a` passed; APK at `android/app/build/outputs/apk/debug/app-debug.apk`)
- [ ] Physical Android device testing (pending user installation on real Android phone)

### Phase 3 Technical Notes & Physical Device Checklist
- **Build Environment**: Gradle Wrapper `9.4.1` (`android/gradle/wrapper/gradle-wrapper.properties`), Expo SDK `58.1.5`, React Native `0.88.2`, Java `17.0.21.1`, Android SDK `C:\Android\Sdk`.
- **Permissions**: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `POST_NOTIFICATIONS` (with `android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE` declared on `SOSShakeService`).
- **Honest Android OS Limitations**: Monitoring cannot be guaranteed after user force-stop, battery exhaustion, OEM background-service termination, revoked permissions, or before boot recovery completes. Hidden background audio/video recording is not implemented in Phase 3.
- **Local Build Steps (Requires Internet Access to Gradle & Maven Central/Google)**:
  1. `cd c:\med\android`
  2. `.\gradlew.bat :native-sos:compileDebugKotlin --no-daemon`
  3. `.\gradlew.bat assembleDebug`
  4. Expected APK output: `c:\med\android\app\build\outputs\apk\debug\app-debug.apk`
- **Physical Device Testing Checklist**:
  1. Install `app-debug.apk` on your Android phone (`adb install android/app/build/outputs/apk/debug/app-debug.apk`).
  2. Open MediScan AI.
  3. Configure Hidden SOS secret access in Settings.
  4. Configure SOS password.
  5. Enable Safe Test Mode in SOS Settings.
  6. Enable Background Shake Monitoring.
  7. Grant notification permission (`POST_NOTIFICATIONS`).
  8. Test shake with the app foregrounded.
  9. Test shake with the app backgrounded.
  10. Lock the phone and test shake detection.
  11. Test cancellation countdown.
  12. Test **Stop** notification action.
  13. Restart the phone and test reboot recovery (`BOOT_COMPLETED`).
  14. Check battery consumption.

---

## Phase 4 — Backend & Secure Integration (Supabase)
- [ ] Supabase Auth integration
- [ ] PostgreSQL migrations (`profiles`, `prescriptions`, `prescription_pages`, `extracted_medicines`, `medicine_favorites`, `document_folders`, `trusted_contacts`, `emergency_profiles`, `sos_events`, `sos_media`, `sos_alert_deliveries`, `user_sos_settings`)
- [ ] Row Level Security (RLS) policies on all user tables
- [ ] Private Supabase Storage buckets + short-lived signed URLs
- [ ] Supabase Edge Functions for Google Gemini API (OCR extraction & medicine info; zero API keys in mobile app)
- [ ] Secure SOS Alert Delivery Edge Function (idempotency, retry, rate limiting, accurate delivery statuses)

---

## Phase 5 — Full Testing & Bug Fixing
- [ ] End-to-end Medicine Scanner tests (camera, gallery, crop, filters, OCR, AI, EN/TA, TTS, PDF, library)
- [ ] End-to-end SOS tests (secret trigger, wrong/right password, manual/category/shake, background/screen-off/locked on real device, cancellation, permissions denied, offline/network errors)
- [ ] Security audit (no secrets in bundle, RLS verified, password hashing verified)

---

## Phase 6 — Android Build & Release
- [ ] Finalize app icon & splash screen (medical scanner branding without advertising hidden SOS)
- [ ] Version management (`versionCode`, `versionName`)
- [ ] Build APK & AAB via EAS Build / Gradle
- [ ] Physical device APK installation & smoke testing
- [ ] Play Store readiness & privacy/permissions checklist
