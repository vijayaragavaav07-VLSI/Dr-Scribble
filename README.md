<div align="center">

<img src="assets/images/splash-icon.png" alt="CareShield AI Logo" width="118" />

# CareShield AI

### Intelligent Healthcare · Personal Safety · One Connected Experience

**An AI-powered Android mobile application combining prescription scanning, family medication management, conversational medicine guidance, and discreet personal SOS safety.**

<p>
  <a href="https://github.com/vijayaragavaav07-VLSI/Dr-Scribble/raw/main/download/CareShield-AI.apk">
    <img src="https://img.shields.io/badge/⬇%20Download%20APK-v1.3.11%20(Build%2015)-0D9488?style=for-the-badge&logo=android&logoColor=white" alt="Download CareShield AI APK" />
  </a>
  <a href="https://github.com/vijayaragavaav07-VLSI/Dr-Scribble/releases">
    <img src="https://img.shields.io/badge/Releases-v1.3.11-0284C7?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Releases" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Android%207.0%2B%20(arm64)-3DDC84?style=flat-square&logo=android&logoColor=white" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-8E75FF?style=flat-square&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/Framework-React%20Native%20%2B%20Expo-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Native-Kotlin-7F52FF?style=flat-square&logo=kotlin&logoColor=white" />
</p>

<em>Built for KAIRŌS 2027 · Sathyabama Institute of Science and Technology</em>

</div>

---

## 📲 Download & Install (Android)

Install **CareShield AI** directly on your Android smartphone—no PC build setup required.

<div align="center">

| Installer File | Version | Package ID | Architecture | Signing Certificate (SHA-256) |
| :--- | :--- | :--- | :--- | :--- |
| **[CareShield-AI.apk](https://github.com/vijayaragavaav07-VLSI/Dr-Scribble/raw/main/download/CareShield-AI.apk)** | `v1.3.11` (Build `15`) | `com.mediscan.ai` | `arm64-v8a` | `75d8c95de495d38ca0582ebe2a28d6c0fc6af497ee3d4bf0dc9cb95d120b766d` |

</div>

### Quick Phone Installation Steps

1. **Download the Installer** — Tap **[Download CareShield AI v1.3.11 APK](https://github.com/vijayaragavaav07-VLSI/Dr-Scribble/raw/main/download/CareShield-AI.apk)** on your Android phone.
2. **Open the APK File** — Tap the downloaded `CareShield-AI.apk` from your browser downloads or Files app.
3. **Allow Installation** — If prompted by Android, enable *"Install unknown apps"* for your browser/file manager.
4. **Launch CareShield AI** — Open the app and sign in (or continue in local mode) to start scanning prescriptions and organizing family health.

<details>
<summary><strong>Developer Install via ADB (PowerShell / Terminal)</strong></summary>

```powershell
adb install -r "download/CareShield-AI.apk"
```

</details>

---

## ◈ Why CareShield AI?

Healthcare instructions are often handwritten and hard to decipher. Family medication schedules are easy to miss. And personal safety tools should be reachable in seconds when an emergency happens.

**CareShield AI** unites these everyday needs into one cohesive, mobile-first Android application powered by **React Native**, **Kotlin Native Modules**, **Supabase**, and **Google Gemini AI**.

---

## ◈ Core Features

<table>
<tr>
<td width="50%" valign="top">

### ✦ AI Prescription Scanner

Turn handwritten or printed prescriptions into structured, editable medicine records.

- **Camera & Gallery Capture** with crop, rotate, contrast enhancement, grayscale, and multi-page support.
- **Gemini AI Extraction** via secure Supabase Edge Function (`extract-prescription`) with confidence indicators.
- **Local OCR Fallback** when offline or when cloud limits apply.
- **English & Tamil** localization plus **Read Aloud** speech output.
- **PDF & Image Export** from the Document Library.

</td>
<td width="50%" valign="top">

### ✦ AI Medicine Guide & Full-Screen Chat

Understand what each medicine does in clear, patient-friendly language.

- **Structured Medicine Cards** covering purpose, how it works, common side effects, precautions, timing schedule, and warning signs.
- **Full-Screen AI Chatbox** with persistent conversation history and uploaded medicine photo previews.
- **In-Memory Guide Cache** for instant repeat lookups.
- **Compact Home AI Assistant** greeting popup for quick access.

*AI output is educational only and never alters doses or replaces clinical advice.*

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ✦ Family Health & Adherence

Organize care separately for every member of your household.

- **Patient Profiles** supporting Self, Father, Mother, Child, Grandfather, Grandmother, and custom relationships.
- **Isolated Prescription Histories** and chronological medicine timelines (preserving historical dosage records).
- **Daily Family Dashboard** showing Today's Taken, Pending, Skipped, and Snoozed counts.

</td>
<td width="50%" valign="top">

### ✦ Smart Medication Reminders

Never miss a scheduled dose—even across reboots.

- **Independent Per-Medicine Ringtones** via dedicated Android notification channels.
- **Morning / Afternoon / Evening / Night / Custom** repeat schedules with start & end dates.
- **Notification Actions**: *Taken*, *Skip*, and *Snooze* synced back to patient adherence logs.
- **Reboot & Timezone Recovery** via native Kotlin `AlarmManager` & broadcast receivers.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ✦ Personal SOS Safety System

Discreet, multi-layered emergency assistance with built-in safeguards.

- **9 Emergency Categories**: Fire, Robbery, Medical, Unsafe Situation, Road Accident, Harassment, Natural Disaster, Missing Person, and Other Emergency.
- **Dual Access**:
  - Configurable discreet Settings trigger with **PBKDF2-SHA256** passcode protection.
  - **Double-Tap Anywhere on Home Screen** emergency shortcut with subtle haptic feedback to open SOS directly (never auto-sends SMS).
- **1-Second Hold + 10s Cancellation Countdown** to prevent accidental triggers.
- **Native Kotlin `SmsManager`** sending up to 4 trusted contacts with accurate `Pending`, `Sent`, `Delivered`, `Failed`, and `Delivery Unknown` tracking.
- **Background Shake & Experimental Fall Detection** foreground service with Safe Test Mode **ON by default**.

</td>
<td width="50%" valign="top">

### ✦ Device Thermal Monitor

Track Android hardware thermal conditions to spot overheating early.

- Reads **`PowerManager` Thermal Status** (*None, Light, Moderate, Severe, Critical, Emergency, Shutdown*).
- Displays **Battery Temperature** (°C) from `BatteryManager` where supported.
- Configurable overheating alert notifications with low battery overhead.

*Monitors device hardware thermal state—not room or ambient temperature.*

</td>
</tr>
</table>

---

## ◈ System Architecture

```mermaid
flowchart TD
    App["CareShield AI Android App (React Native + Expo Router)"]
    UI["Home · Scanner · Library · Family · Reminders · Thermal · Hidden SOS"]
    Native["Native Kotlin Module (modules/native-sos)"]
    OS["Android APIs: SmsManager · AlarmManager · Sensors · PowerManager"]
    Store["Local Encrypted & Batched Storage (SecureStore + AsyncStorage multiGet)"]
    Auth["Supabase Auth (Email/Password JWT)"]
    Edge["Supabase Edge Functions (extract-prescription · medicine-guide)"]
    Gemini["Google Gemini AI"]

    App --> UI
    UI --> Store
    UI --> Native
    Native --> OS
    UI --> Auth
    Auth --> Edge
    Edge --> Gemini
```

---

## ◈ Security & Performance Engineering

- **Zero Client Secrets**: `GEMINI_API_KEY` and `service_role` credentials live strictly in Supabase Edge Function secrets—never in app code or source control.
- **Authenticated Edge Functions**: Protected routes verify signed-in Supabase user JWTs and enforce strict `https://` endpoint validation plus rate limiting.
- **Secret-Safe Error Sanitization**: Centralized backend error sanitizer redacts API keys, Bearer tokens, and JWT patterns before rendering UI messages.
- **PBKDF2-SHA256 SOS Passcode**: Native Android `SecretKeyFactory` key derivation with unique per-user salts, constant-time comparison, and input length bounds.
- **Fast Non-Blocking Startup**: Batched `AsyncStorage.multiGet` hydration renders the app UI immediately offline or online while syncing Supabase sessions asynchronously in the background.
- **Safe by Default**: Safe Test Mode starts enabled by default so real SMS alerts are only sent when explicitly configured with user-approved `SEND_SMS` permissions.

---

## ◈ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Mobile App** | React Native, Expo SDK 58, TypeScript, Expo Router |
| **Native Android** | Kotlin (`NativeSosModule`, `SOSShakeService`, `SOSFallDetector`, `MedicineReminderScheduler`, `ThermalMonitorHelper`) |
| **Backend & AI** | Supabase Auth, Supabase Edge Functions (Deno), Google Gemini API |
| **Local Storage** | `expo-secure-store`, `@react-native-async-storage/async-storage` (batched `multiGet`), `expo-file-system` |
| **Device Capabilities** | `expo-camera`, `expo-location`, `expo-audio`, `expo-sensors`, `expo-speech`, `expo-print`, Android `SmsManager` & `AlarmManager` |

---

## ◈ Project Structure

```text
Dr-Scribble/
├── assets/                     # App icons, splash emblem, and AI mascot assets
├── docs/                       # Project documentation & Android permission specs
├── download/
│   └── CareShield-AI.apk       # Signed Android release installer (v1.3.11)
├── modules/
│   └── native-sos/             # Custom Expo Module (Kotlin foreground service, SMS, alarms, thermal)
├── plugins/                    # Expo Config Plugin wiring native SOS permissions & services
├── src/
│   ├── ai/                     # Gemini client, Medicine Guide cache, OCR fallback, chat store
│   ├── app/                    # Expo Router screens (tabs, scanner, family, hidden-sos, temperature)
│   ├── backend/                # Supabase client & strict HTTPS public config
│   ├── components/             # Reusable UI, AI Chatbox, Greeting Bubble, Medicine Guide cards
│   ├── family/                 # Family Health profiles, timelines, reminders & adherence tracking
│   ├── hooks/                  # App state, theme & non-blocking hydration provider
│   ├── scanner/                # Image preprocessing & PDF export utilities
│   ├── sos/                    # PBKDF2 security, double-tap detector, SOS store & native bridge
│   └── storage/                # Shared JSON helpers & batched local store
└── supabase/
    └── functions/              # Edge Functions (extract-prescription, medicine-guide) + retry tests
```

---

## ◈ Build From Source (Developers)

### Prerequisites

- Node.js 20+ & npm
- Java Development Kit (JDK 17+) & Android SDK
- Supabase project with `GEMINI_API_KEY` secret configured

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/vijayaragavaav07-VLSI/Dr-Scribble.git
cd Dr-Scribble

# 2. Install dependencies
npm install

# 3. Configure public environment variables
cp .env.example .env
# Edit .env with your EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY

# 4. Run typecheck, lint, and tests
npx @expo/agent-cli typecheck
npx @expo/agent-cli lint
node --test src/ai/ai-utils.test.mjs src/sos/double-tap-detector.test.mjs supabase/functions/_shared/gemini-retry.test.ts

# 5. Build and run on Android
npx expo run:android
```

---

<div align="center">

### Built with intelligence. Designed for care. Developed for safety.

**CareShield AI · v1.3.11 (Build 15) · KAIRŌS 2027 · Sathyabama**

</div>
