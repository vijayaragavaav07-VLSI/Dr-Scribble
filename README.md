# 🩺 Dr-Scribble

<p align="center">
  <img src="https://img.shields.io/badge/KAIR%C5%8CS-2027-7C3AED?style=for-the-badge&logo=google-scholar&logoColor=white" />
  <img src="https://img.shields.io/badge/Platform-Android-00C896?style=for-the-badge&logo=android&logoColor=white" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
</p>

<p align="center">
  <img src="YOUR_GITHUB_BANNER_IMAGE_URL" alt="Dr-Scribble CareShield AI — Premium AI Healthcare and Personal Safety" width="100%" />
</p>

<h2 align="center">Smarter Healthcare. Safer Living. 💙</h2>

<p align="center">
  An intelligent AI-powered healthcare and personal safety application that transforms prescription understanding, family health management, medication reminders, device monitoring, and emergency assistance into one unified Android experience.
</p>

<p align="center">
  <b>Prepared for KAIRŌS 2027</b><br/>
  Sathyabama Institute of Science and Technology
</p>

---

## ✦ Overview

**Dr-Scribble** is an Android-first healthcare and personal safety platform built using React Native, Expo, Kotlin, Supabase, and Google Gemini AI.

Designed to bridge the gap between healthcare accessibility and intelligent mobile technology, Dr-Scribble provides users with an integrated platform to understand prescriptions, organize family medical information, maintain medicine schedules, monitor device thermal conditions, and access discreet emergency safety features.

The application combines modern AI capabilities with native Android functionality to deliver a personalized, secure, and user-friendly healthcare experience.

---

## ✨ Core Features

<table>
<tr>
<td width="50%" valign="top">

### 💊 AI Prescription Scanner

Transform handwritten or printed prescriptions into structured medicine information.

- Multi-page camera and gallery scanning
- Image crop, rotate, and enhancement
- Grayscale and B&W filters
- Multi-page PDF export
- Gemini Vision prescription extraction
- Local OCR fallback
- Structured medicine details
- English and Tamil explanations
- Text-to-Speech medicine guidance
- Global Floating AI Medicine Chatbox

</td>
<td width="50%" valign="top">

### 👨‍👩‍👧‍👦 Family Health Management

A centralized health management experience for multiple family members.

- Multiple patient profiles
- Self, Father, Mother, Child, Grandfather, Grandmother, and Custom relationships
- Patient-specific medicine information
- Chronological medicine history
- Non-overwriting historical records
- Family health dashboard
- User-scoped local persistence

</td>
</tr>

<tr>
<td width="50%" valign="top">

### ⏰ Smart Medicine Reminders

Intelligent medication scheduling powered by native Android services.

- Patient-specific medicine reminders
- Android AlarmManager scheduling
- Taken, Skip, and Snooze notification actions
- Medication adherence tracking
- Boot recovery
- Timezone change recovery
- Individual notification channels
- Independent reminder ringtones

</td>
<td width="50%" valign="top">

### 🌡️ Thermal & Overheating Monitor

Monitor available device thermal information using Android APIs.

- Android PowerManager Thermal API
- Battery temperature monitoring when available
- Thermal status monitoring
- Configurable thermal warnings
- Event-driven overheating alerts

Thermal states include:

`None` · `Light` · `Moderate` · `Severe` · `Critical` · `Emergency` · `Shutdown`

</td>
</tr>

<tr>
<td width="50%" valign="top">

### 🆘 Discreet Hidden SOS

A privacy-focused emergency assistance system.

- Hidden Settings gesture activation
- PBKDF2-SHA256 passcode security
- Safe Test Mode enabled by default
- One-second hold activation
- Fire, Robbery, Medical, Unsafe, and Unknown categories
- Independent Shake Detection
- Experimental Fall Detection
- 10-second cancellation countdown
- Native Android SmsManager
- SMS_SENT and SMS_DELIVERED tracking
- Local SOS History

</td>
<td width="50%" valign="top">

### 🔐 Security & Privacy

Designed with secure backend processing and protected user information.

- Supabase Authentication
- JWT-authenticated AI Edge Functions
- Per-user rate limiting
- Secure Gemini API key storage
- PBKDF2-SHA256 passcode hashing
- User-scoped local storage
- Protected backend secrets
- Safe real-SMS activation controls

</td>
</tr>
</table>

---

## 🧠 AI Intelligence

CareShield AI integrates Google Gemini to provide intelligent prescription analysis and medicine guidance.

| Capability | Description |
|---|---|
| Prescription Extraction | Extracts structured medicine information from prescription images |
| Medicine Guide | Explains medicine purpose and usage in understandable language |
| Dosage Guidance | Presents prescribed dosage information when successfully extracted |
| Schedule Understanding | Organizes available medicine timing information |
| Tamil Explanation | Provides medicine explanations in Tamil |
| Voice Assistance | Reads medicine information through Text-to-Speech |
| AI Medicine Chat | Supports interactive medicine-related queries |
| OCR Fallback | Provides local OCR when AI extraction is unavailable |

> ⚠️ AI-generated medical information may contain errors. Always confirm medicine dosage, timing, and treatment decisions with a qualified healthcare professional.

---

## 🏗️ System Architecture

<p align="center">
  <img src="https://img.shields.io/badge/Frontend-React%20Native%20%2B%20Expo-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=flat-square&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Native-Kotlin-7F52FF?style=flat-square&logo=kotlin&logoColor=white" />
</p>

```mermaid
flowchart TD
    A["📱 CareShield AI Android App"]

    A --> B["💊 AI Prescription Scanner"]
    A --> C["👨‍👩‍👧‍👦 Family Health"]
    A --> D["⏰ Medicine Reminders"]
    A --> E["🌡️ Thermal Monitor"]
    A --> F["🆘 Hidden SOS"]

    B --> G["Supabase Edge Functions"]
    G --> H["Google Gemini AI"]

    C --> I["AsyncStorage"]
    D --> J["Android AlarmManager"]
    E --> K["Android PowerManager"]
    F --> L["Native Kotlin Sensors & SmsManager"]

    G --> M["Prescription Extraction"]
    G --> N["Medicine Guide & AI Chat"]

    H --> O["Intelligent Medicine Assistance"]
```

---

## ⚙️ Technology Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=react,ts,expo,kotlin,android,supabase,postgres,google&theme=dark" />
</p>

### Mobile Development

| Technology | Version / Usage |
|---|---|
| React Native | 0.88.2 |
| Expo | ~58.1.5 |
| Expo Router | ~58.1.2 |
| TypeScript | Application development |
| Kotlin | Native Android modules |

### Backend & AI

| Technology | Usage |
|---|---|
| Supabase Auth | Authentication and JWT |
| Supabase Edge Functions | Secure AI backend |
| Deno | Edge Function runtime |
| PostgreSQL | Backend database |
| Google Gemini | AI prescription extraction and medicine guide |
| Gemini API | Secure server-side AI processing |

### Native Android

| API / Component | Usage |
|---|---|
| AlarmManager | Medicine reminder scheduling |
| PowerManager | Thermal monitoring |
| BatteryManager | Battery temperature |
| SensorManager | Shake and fall detection |
| SmsManager | Emergency SMS |
| ForegroundService | Native background service |
| SharedPreferences | Native persistence |

---

## 📂 Project Structure

```text
Dr-Scribble/
│
├── src/
│   ├── app/
│   │   ├── (tabs)/
│   │   ├── family/
│   │   ├── scanner/
│   │   ├── medicine/
│   │   ├── temperature/
│   │   ├── hidden-sos/
│   │   ├── auth/
│   │   └── onboarding/
│   │
│   ├── components/
│   │   ├── MedicineGuideCard
│   │   ├── FloatingMedicineChatbox
│   │   └── PatientRemindersSection
│   │
│   ├── ai/
│   │   ├── Gemini prescription client
│   │   ├── Medicine Guide client
│   │   └── Local OCR
│   │
│   ├── family/
│   │   ├── Patient store
│   │   ├── Reminder store
│   │   └── Dashboard aggregation
│   │
│   └── sos/
│       ├── SOS state and store
│       ├── PBKDF2 security
│       └── Native SOS bridge
│
├── modules/
│   └── native-sos/
│       ├── Kotlin foreground service
│       ├── Shake and fall detection
│       ├── SmsManager integration
│       ├── MedicineReminderScheduler
│       └── ThermalMonitorHelper
│
├── supabase/
│   └── functions/
│       ├── extract-prescription/
│       └── medicine-guide/
│
├── docs/
│   ├── Architecture
│   ├── Permissions
│   ├── Project Plan
│   └── KAIRŌS Hackathon System Review
│
├── android/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Android Studio
- Android SDK
- Java Development Kit compatible with the project
- Supabase account
- Google Gemini API access

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Dr-Scribble
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a local environment file:

**Windows**

```powershell
copy .env.example .env
```

**Linux / macOS**

```bash
cp .env.example .env
```

Configure:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

> Never expose Supabase service_role keys or GEMINI_API_KEY in frontend code.

### 4. Typecheck

```bash
npx @expo/agent-cli typecheck
```

### 5. Lint

```bash
npx @expo/agent-cli lint
```

### 6. Start Development

```bash
npx expo start
```

### 7. Build Android Release APK

Ensure release signing properties are securely configured.

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

---

## 🔒 Security Architecture

CareShield AI follows security-conscious development practices.

- Gemini API keys are stored exclusively in Supabase Edge Function Secrets.
- AI Edge Functions validate user Bearer JWTs through Supabase Auth.
- Per-user rate limits are enforced by the backend.
- SOS passcodes use PBKDF2-SHA256 with unique salts.
- Real SOS SMS requires Safe Test Mode to be disabled, Auto SMS to be enabled, and explicit Android runtime permission.
- User-scoped data is maintained in local storage.
- `.env` files and release keystores are excluded from Git.
- Service-role credentials are never embedded in frontend or Kotlin source code.

---

## 🎯 Project Vision

Our vision is to make healthcare assistance more accessible, intelligent, and safety-oriented through mobile technology.

CareShield AI aims to:

- Simplify prescription understanding.
- Improve medication awareness.
- Support family healthcare organization.
- Encourage medication adherence.
- Increase awareness of device overheating.
- Provide discreet emergency assistance.
- Integrate AI with native Android capabilities.

---

## 🔮 Future Scope

- Enhanced medicine interaction awareness.
- Advanced family health analytics.
- Improved prescription handwriting recognition.
- Expanded multilingual support.
- Smarter health reminder workflows.
- Wearable health monitoring integration.
- Enhanced emergency safety features.

---

## 🏆 KAIRŌS 2027

<p align="center">
  <img src="https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge" />
</p>

<p align="center">
  <b>Dr-Scribble — CareShield AI</b><br/>
  AI-Powered Healthcare & Personal Safety
</p>

<p align="center">
  Prepared for<br/>
  <b>Sathyabama Institute of Science and Technology</b>
</p>

---

## ⚠️ Medical Disclaimer

 is intended for healthcare assistance and educational purposes only.

It does not replace professional medical advice, diagnosis, or treatment. AI-generated medicine information may be inaccurate or incomplete. Users should consult qualified healthcare professionals before making medication or treatment decisions.

---

<p align="center">
  <img src="https://img.shields.io/badge/Designed%20for-Health%20%26%20Safety-00C8FF?style=for-the-badge" />
</p>

<h3 align="center">💙 Dr-Scribble — Smarter Healthcare. Safer Living.</h3>

<p align="center">
  <i>Powered by AI. Built for people. Designed for a healthier tomorrow.</i>
</p>
