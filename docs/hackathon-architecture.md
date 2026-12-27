# CareShield AI — KAIRŌS 2027 Architecture & Cloud Systems Review

## 1. Verified Technology Stack

| Layer | Technologies Verified in `C:\med` |
| --- | --- |
| Mobile App | React Native `0.88.2`, Expo `~58.1.5`, Expo Router `~58.1.2`, TypeScript |
| Native Android | Kotlin (`modules/native-sos`), `SensorManager`, `SmsManager`, `AlarmManager`, `PowerManager` Thermal API (API 29+), `RingtoneManager` |
| Authentication | Supabase Auth (Email/Password JWT, `autoRefreshToken`, `persistSession`) |
| Backend Serverless | Supabase Edge Functions (`extract-prescription`, `medicine-guide`) |
| AI Layer | Google Gemini API called exclusively from authenticated Edge Functions |
| Local Persistence | `AsyncStorage` (user-scoped keys) + Android `SharedPreferences` (native alarms/service state) |

---

## 2. System Architecture

```
+-------------------------------------------------------------------+
|                     CareShield AI (Android APK)                    |
|  Expo Router UI (Home, Library, Scan, Tools, Settings, Family)    |
|  +---------------------------+  +------------------------------+  |
|  | JS/TS State Providers     |  | Native Kotlin (native-sos)   |  |
|  | - AppStateProvider        |  | - SOSShakeService (FGS)      |  |
|  | - FamilyProvider          |  | - SOSFallDetector (Exp.)     |  |
|  | - ReminderProvider        |  | - SmsManager + Callbacks     |  |
|  | - SOSProvider             |  | - MedicineReminderScheduler  |  |
|  +-------------+-------------+  | - ThermalMonitorHelper       |  |
|                |                +--------------+---------------+  |
+----------------|-------------------------------|------------------+
                 | HTTPS + Bearer User JWT       | Android OS APIs
                 v                               v
+-----------------------------------+   (Accelerometer, AlarmManager,
|       Supabase Cloud Platform     |    NotificationChannels, SIM,
|  - Auth (JWT validation)          |    PowerManager Thermal API)
|  - Edge Function:                 |
|      extract-prescription         |
|  - Edge Function:                 |
|      medicine-guide               |
+----------------+------------------+
                 | x-goog-api-key (Edge Secret)
                 v
+-----------------------------------+
|       Google Gemini API           |
+-----------------------------------+
```

---

## 3. Core Engineering Pillars (KAIRŌS Alignment)

- **Frontend & Native Bridge**: TypeScript Expo Router screens communicate with native Android capabilities via `expo-modules-core` (`NativeSosModule.kt`), ensuring background shake/fall detection, `SmsManager` carrier delivery tracking, exact medicine alarms with per-medicine notification channels, and event-driven thermal monitoring work directly on Android hardware.
- **Backend & AI Integration**: AI requests never leave the app with raw API keys. The client optimizes images locally, attaches the user's Supabase Auth JWT, and invokes `extract-prescription` or `medicine-guide`. Both Edge Functions validate the JWT via `supabase.auth.getUser(token)`, enforce per-user sliding-window rate limits, validate payload/MIME/size (`<= 8 MB`), and enforce strict JSON schemas (`responseSchema`) with medical safety prompts.
- **Database & Data Persistence**: Patient profiles, medicine history timelines, prescriptions, reminders, and adherence logs are currently stored locally in user-scoped `AsyncStorage` keys (`@careshield/family/<userId>/...`) to guarantee offline reliability and zero public cloud exposure prior to cloud-sync approval.
- **Error Handling & Latency**:
  - `extract-prescription` uses a 35s client `AbortController` timeout, classifies HTTP `401`, `404`, `429`, `5xx`, and network errors distinctly, and falls back to local OCR (`parsePrescriptionText`).
  - `medicine-guide` falls back to the offline `MEDICINE_DATABASE` reference when offline or unauthenticated.

---

## 4. Security Summary

- **Zero Secrets in Client**: `GEMINI_API_KEY` resides only in Supabase Edge Function Secrets; only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are in `.env`.
- **SMS & SOS Safety**: Safe Test Mode is ON by default; real SIM SMS requires explicit user opt-in and `SEND_SMS` runtime permission. Passcodes use PBKDF2-SHA256 with unique per-user salts.
- **Known Security Limitation**: `AsyncStorage` is app-sandboxed on Android but not encrypted with a user-held hardware key at rest; encrypted local storage or authenticated Supabase Postgres with Row Level Security (RLS) is recommended for future cloud sync.

---

## 5. Optional AWS Cloud Architecture Recommendation (Future Scale — Not Migrated)

CareShield AI's current **Supabase + Gemini** stack is lean, verified, and production-suited for mobile-first hackathon delivery. If CareShield AI later scales to hospital/clinic multi-region deployments or requires AWS-native services under KAIRŌS Cloud Systems criteria, AWS services can complement (without replacing) the current app:

1. **Amazon S3 + KMS**: Encrypted archival storage for high-resolution prescription PDFs and medical reports with pre-signed URLs.
2. **Amazon API Gateway + AWS Lambda**: Regional burst-handling proxy or webhook processor for asynchronous batch OCR / clinic EHR integrations.
3. **Amazon DynamoDB**: Low-latency adherence telemetry and multi-device reminder state sync keyed by `userId` and `patientId`.
4. **Amazon Bedrock**: Optional enterprise fallback/model-routing alongside Gemini for region-pinned healthcare compliance.
