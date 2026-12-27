# CareShield AI

**CareShield AI** (`com.mediscan.ai`) is an Android-first mobile healthcare and personal safety application built with **Expo / React Native (TypeScript)**, **Native Android (Kotlin)**, **Supabase**, and **Google Gemini AI**.

Prepared for **KAIRŌS 2027 (Sathyabama)**.

---

## Key Capabilities

1. **AI Prescription Scanner & Medicine Guide**
   - Multi-page camera & gallery capture, crop, rotate, enhancement, grayscale/B&W filters, and multi-page PDF export.
   - Secure Gemini Vision extraction (`extract-prescription` Supabase Edge Function) with local OCR fallback.
   - Structured Medicine Details, timing schedule, English & Tamil explanations, Text-to-Speech, and a Global Floating AI Medicine Chatbox (`medicine-guide` Edge Function).
2. **Family Health Management & Medicine Reminders**
   - User-scoped patient profiles (`Self`, `Father`, `Mother`, `Child`, `Grandfather`, `Grandmother`, `Custom`).
   - Non-overwriting chronological Medicine History Timeline per patient.
   - Patient-specific medicine reminders via Android `AlarmManager` with `Taken` / `Skip` / `Snooze` notification actions, adherence tracking, boot/timezone recovery, and per-reminder Android notification channels with independent ringtones.
3. **Device Thermal & Overheating Monitor**
   - Uses Android `PowerManager` thermal status (`None` through `Shutdown`, API 29+) and `BatteryManager.EXTRA_TEMPERATURE` when exposed by the device, with configurable event-driven thermal warnings.
4. **Discreet Hidden SOS Safety System**
   - Accessible only via a user-configured Settings gesture + PBKDF2-SHA256 passcode.
   - Safe Test Mode (ON by default), 1-second hold triggers (`Fire`, `Robbery`, `Medical`, `Unsafe`, `Unknown`), independent Shake Detection and experimental Fall Detection, 10-second cancellation countdown, native Android `SmsManager` with `SMS_SENT` / `SMS_DELIVERED` tracking, and local SOS History.

---

## Verified Technology Stack

- **Mobile Framework**: React Native `0.88.2`, Expo `~58.1.5`, Expo Router `~58.1.2`, TypeScript
- **Native Android**: Kotlin (`modules/native-sos`), `AlarmManager`, `PowerManager` Thermal API, `SensorManager`, `SmsManager`, `ForegroundService` (`specialUse`)
- **Backend & Auth**: Supabase Auth (email/password JWT), Supabase Edge Functions (Deno)
- **AI Models**: Google Gemini (`gemini-3.5-flash-lite` / Gemini API) via authenticated Supabase Edge Functions
- **Local Persistence**: `AsyncStorage` (user-scoped JSON) & Android `SharedPreferences` (native service/alarm state)

---

## Project Structure

- `src/app/` — Expo Router screens (`(tabs)`, `family`, `scanner`, `medicine`, `temperature`, `hidden-sos`, `auth`, `onboarding`)
- `src/components/` — Reusable UI primitives, `MedicineGuideCard`, `FloatingMedicineChatbox`, `PatientRemindersSection`
- `src/ai/` — Gemini prescription client, Medicine Guide/Chat client, local OCR & reference database
- `src/family/` — Family patient store, reminder store, dashboard aggregation, React Context providers
- `src/sos/` — PBKDF2 password security, SOS state/store, native Kotlin bridge (`native-sos-bridge.ts`)
- `modules/native-sos/` — Custom Expo local module with Kotlin foreground service, fall/shake detectors, `SmsManager`, `MedicineReminderScheduler`, and `ThermalMonitorHelper`
- `supabase/functions/` — `extract-prescription` and `medicine-guide` Edge Functions
- `docs/` — Architecture, permissions, project plan, and KAIRŌS hackathon system review

---

## Local Development & Verification

```powershell
# 1. Install dependencies
npm install

# 2. Configure public environment variables
copy .env.example .env
# Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY

# 3. Typecheck & lint
npx @expo/agent-cli typecheck
npx @expo/agent-cli lint

# 4. Build signed Android release APK (requires release keystore props in user gradle.properties)
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

---

## Security Practices

- `GEMINI_API_KEY` is stored exclusively in **Supabase Edge Function Secrets** — never in frontend or native Kotlin code.
- Both `extract-prescription` and `medicine-guide` require a valid Supabase user Bearer JWT verified via `supabase.auth.getUser(token)` and enforce per-user rate limits.
- Hidden SOS passcodes use PBKDF2-SHA256 (`@noble/hashes`) with unique per-user salts; never plaintext.
- Real SOS SMS is gated behind `Safe Test Mode = OFF`, `Auto SMS = ON`, and explicit `SEND_SMS` runtime permission.
- `.env` and release keystores (`.jks`) are excluded from version control via `.gitignore`.
