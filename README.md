<div align="center">

<img src="assets/mamorirx-app-icon.png" alt="MamoriRx AI Logo" width="118" />

# MamoriRx AI

### Smart Healthcare · Family Connect · Emergency Safety

**An AI-powered Android mobile application combining prescription scanning, multilingual voice medicine guidance, two-way family communication, Health Connect step & wearable tracking, and discreet personal SOS safety.**

<p>
  <a href="https://github.com/vijayaragavaav07-VLSI/MamoriRX_AI/releases">
    <img src="https://img.shields.io/badge/Version-v1.3.17%20(Build%2021)-0D9488?style=for-the-badge&logo=android&logoColor=white" alt="MamoriRx AI v1.3.17" />
  </a>
  <a href="https://github.com/vijayaragavaav07-VLSI/MamoriRX_AI">
    <img src="https://img.shields.io/badge/Package-com.mediscan.ai-0284C7?style=for-the-badge&logo=github&logoColor=white" alt="Package ID" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Android%207.0%2B%20(arm64--v8a)-3DDC84?style=flat-square&logo=android&logoColor=white" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-8E75FF?style=flat-square&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/Framework-React%20Native%20%2B%20Expo-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Native-Kotlin-7F52FF?style=flat-square&logo=kotlin&logoColor=white" />
</p>

</div>

---

## ◈ Core Features

| Feature | Highlights |
| :--- | :--- |
| **AI Prescription Scanner** | Camera & gallery capture, multi-page scan, enhancement filters, secure Gemini Edge Function (`extract-prescription`) with local OCR fallback, and PDF export. |
| **Medicine Guide & Multilingual Voice Chat** | Full-screen AI Medicine Chatbox with medicine image analysis, persistent chat history, **Voice Mode** (Android `SpeechRecognizer` STT + `expo-speech` TTS), and support for **Auto Detect, English, Tamil, Hindi, Telugu, Malayalam, Kannada, and Bengali**. |
| **Mamori Family Connect + Mamori Voice** | Two-way authenticated account linking (`username` + registered email hash verification), multi-member management (unlimited cards), private voice/text messaging (`family-voice-audio` bucket with 120s signed URLs), emergency alerts with location, and opt-in hands-free voice phrases. |
| **Emergency SOS System** | Medical, Audio, Other Emergency, and central hold-1s SOS button; native Kotlin `SmsManager` (`SMS_SENT` / `SMS_DELIVERED` status tracking), Safe Test Mode, live GPS foreground tracking (`SOSLocationService`), shake & fall detection, and Voice SOS (`SOSVoiceService`). |
| **Health & Fitness + Health Connect** | Daily steps with silent, minimal background foreground tracking (`StepCounterService`), distance/calorie estimates, weekly step chart, and Android Health Connect wearable data (Heart Rate, SpO₂, Sleep) with source labels and timestamps. |
| **Family Health & Reminders** | Multiple family patient profiles, per-patient prescription & medicine timelines, adherence tracking, and medication reminders with independent ringtones. |
| **Nearby Hospitals & Tools** | Interactive nearby hospitals map & list, device thermal/battery temperature monitor, document library, and English / Tamil / Telugu localization. |

---

## ◈ Tech Stack

- **Mobile App**: Expo SDK 58, React Native 0.88, Expo Router, TypeScript
- **Native Android Modules (`modules/native-sos`)**: Kotlin (`SmsManager`, `SpeechRecognizer`, `SensorManager`, `HealthConnectManager`, foreground services, `JobScheduler`)
- **Backend**: Supabase Auth, PostgreSQL with Row Level Security (RLS), Private Storage (`family-voice-audio`), and Deno Edge Functions (`extract-prescription`, `medicine-guide`, `family-connect`)
- **AI**: Google Gemini API (invoked strictly server-side via Supabase Edge Functions)

---

## ◈ Build & Release Info

| Field | Value |
| :--- | :--- |
| **App Name** | MamoriRx AI |
| **Version** | `v1.3.17` (Build `21`) |
| **Package ID** | `com.mediscan.ai` |
| **Architecture** | `arm64-v8a` |
| **Release APK Size** | `25.96 MB` (R8 code + resource shrinking, compressed native libs) |
| **Signing Certificate (SHA-256)** | `75d8c95de495d38ca0582ebe2a28d6c0fc6af497ee3d4bf0dc9cb95d120b766d` |

> **Note on Google Play Protect**: Because this emergency app declares `SEND_SMS` for native SOS SMS alerts, sideloading the APK directly from the Android **Downloads** folder triggers Play Protect's sideload fraud warning. Install via **ADB** during development or distribute through **Google Play Internal/Closed Testing**.

---

## ◈ Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure public environment variables
cp .env.example .env
# Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY

# 3. Validate TypeScript & tests
npx tsc --noEmit
node --test src/ai/ai-utils.test.mjs src/ai/voice-chat-config.test.mjs src/family-connect/member-drafts.test.mjs src/family-connect/voice-command-matcher.test.mjs src/health/health-calculations.test.mjs src/location/nearby-hospitals.test.mjs src/sos/double-tap-detector.test.mjs src/sos/voice-error-mapper.test.mjs src/sos/voice-phrase-matcher.test.mjs src/utils/i18n.test.mjs
```

### Installing the Signed APK via ADB (Preserves App Data)

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r "C:\med\android\app\build\outputs\apk\release\app-release.apk"
```

---

## ◈ Supabase Backend Setup

1. Apply migrations in the **Supabase SQL Editor** (in order):
   - `supabase/migrations/20261231_mamori_family_connect.sql`
   - `supabase/migrations/20261231_mamori_family_connect_grants_fix.sql`
   - `supabase/migrations/20261231_mamori_family_connect_service_role_grants.sql`
2. Configure Edge Function secrets (`GEMINI_API_KEY` — never put secret keys in `.env` or frontend code).
3. Deploy Edge Functions:
   - `supabase/functions/extract-prescription/index.ts`
   - `supabase/functions/medicine-guide/index.ts`
   - `supabase/functions/family-connect/index.ts`

---

## ◈ Security Principles

- No API keys, `service_role` keys, or signing passwords are stored in frontend code or committed to Git.
- Supabase Row Level Security (RLS) is enabled across all Family Connect tables (`mamori_profiles`, `family_connect_links`, `family_messages`, `device_push_tokens`).
- Voice recordings are stored in a private Supabase Storage bucket (`family-voice-audio`) and streamed via short-lived (120s) signed URLs.
- AI medicine guidance is educational only and always encourages confirming doses and safety with a doctor or pharmacist.
