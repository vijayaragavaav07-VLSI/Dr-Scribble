# 🩺 Dr-Scribble

### AI-Powered Healthcare Assistance & Personal Safety Platform

<p align="center">
  <strong>CareShield AI</strong> is an Android-first healthcare and personal safety application designed to simplify prescription understanding, manage family health, monitor device overheating, and provide discreet emergency assistance.
</p>

<p align="center">
  <strong>Prepared for KAIRŌS 2027 — Sathyabama Institute of Science and Technology</strong>
</p>

---

## 📱 About the Project

**Dr-Scribble (CareShield AI)** is an intelligent mobile healthcare and personal safety solution built using modern mobile technologies, artificial intelligence, and native Android capabilities.

The application combines AI-powered prescription analysis, personalized medicine guidance, family health management, medicine reminders, thermal monitoring, and a discreet SOS safety system into a unified mobile platform.

The goal is to make healthcare information easier to understand, medication management more organized, and emergency assistance more accessible.

---

## ✨ Key Features

### 💊 1. AI Prescription Scanner & Medicine Guide

Transform complex medical prescriptions into understandable medicine information.

- Multi-page prescription scanning using camera and gallery.
- Image cropping, rotation, enhancement, grayscale, and black-and-white filters.
- Multi-page prescription PDF export.
- AI-powered prescription extraction using Google Gemini Vision.
- Secure backend processing through Supabase Edge Functions.
- Local OCR fallback when AI extraction is unavailable.
- Detailed medicine information, including:
  - Medicine name and dosage.
  - Purpose and medical use.
  - Why the medicine may be prescribed.
  - How and when to take it.
  - Morning, afternoon, evening, and night schedules where applicable.
  - Precautions and important warnings.
- English and Tamil medicine explanations.
- Text-to-Speech for accessible medicine guidance.
- Global Floating AI Medicine Chatbox for interactive medicine-related questions.

### 👨‍👩‍👧‍👦 2. Family Health Management

Manage healthcare information for multiple family members in one place.

- Add, edit, view, and delete patient profiles.
- Supported relationships:
  - Self
  - Father
  - Mother
  - Child
  - Grandfather
  - Grandmother
  - Custom
- User-scoped patient information.
- Patient-specific medicine management.
- Chronological Medicine History Timeline.
- Historical records preserved without overwriting previous entries.
- Family health dashboard with aggregated information.

### ⏰ 3. Smart Medicine Reminder System

A personalized medication reminder system powered by native Android scheduling.

- Patient-specific medicine reminders.
- Android `AlarmManager` scheduling.
- Notification actions:
  - Taken
  - Skip
  - Snooze
- Medication adherence tracking.
- Reminder recovery after device reboot.
- Timezone change recovery.
- Individual notification channels for reminders.
- Independent notification ringtones.

### 🌡️ 4. Device Thermal & Overheating Monitor

Monitor Android device thermal conditions and help users identify overheating events.

- Android `PowerManager` thermal status monitoring.
- Thermal status levels:
  - None
  - Light
  - Moderate
  - Severe
  - Critical
  - Emergency
  - Shutdown
- Battery temperature monitoring using `BatteryManager.EXTRA_TEMPERATURE` when exposed by the device.
- Configurable thermal warning thresholds.
- Event-driven overheating alerts.
- Native Android thermal API integration.

### 🆘 5. Discreet Hidden SOS Safety System

A privacy-focused emergency assistance feature designed for discreet activation.

- Hidden access through a user-configured Settings gesture.
- PBKDF2-SHA256 passcode protection.
- Safe Test Mode enabled by default.
- One-second press-and-hold SOS activation.
- Emergency categories:
  - Fire
  - Robbery
  - Medical
  - Unsafe
  - Unknown
- Independent Shake Detection.
- Experimental Fall Detection.
- Ten-second emergency cancellation countdown.
- Native Android `SmsManager` integration.
- SMS_SENT and SMS_DELIVERED tracking.
- Accurate SMS status reporting:
  - Pending
  - Sent
  - Delivered
  - Failed
  - Delivery Unknown
- Local SOS History.
- Real SMS sending gated behind explicit safety settings and Android runtime permission.

---

## 🧠 AI Capabilities

CareShield AI integrates Google Gemini to provide intelligent prescription and medicine assistance.

| AI Capability | Description |
|---|---|
| Prescription Recognition | Extracts structured medicine information from prescription images |
| Medicine Understanding | Explains medicine usage and purpose in understandable language |
| Personalized Guidance | Supports patient-specific medicine context |
| Tamil & English Support | Provides multilingual medicine explanations |
| AI Medicine Chat | Enables interactive medicine-related questions |
| Local OCR Fallback | Provides an alternative extraction pathway |

**AI-generated medical information is intended for educational assistance and should not replace professional medical advice. Users should confirm medicine dosage, timing, and treatment decisions with a qualified healthcare professional.**

---

## 🛠️ Technology Stack

### Mobile Application

- React Native `0.88.2`
- Expo `~58.1.5`
- Expo Router `~58.1.2`
- TypeScript

### Native Android

- Kotlin
- Android `AlarmManager`
- Android `PowerManager` Thermal API
- Android `SensorManager`
- Android `SmsManager`
- Android `ForegroundService` (`specialUse`)
- Android `SharedPreferences`

### Backend & Authentication

- Supabase
- Supabase Authentication
- Supabase Edge Functions
- Deno Runtime
- PostgreSQL
- JWT-based authentication

### Artificial Intelligence

- Google Gemini API
- `gemini-3.5-flash-lite`
- Gemini Vision prescription extraction
- AI-powered Medicine Guide

### Local Data Storage

- AsyncStorage
- User-scoped JSON persistence
- Android SharedPreferences

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[CareShield AI Android App] --> B[Prescription Scanner]
    A --> C[Family Health Management]
    A --> D[Medicine Reminders]
    A --> E[Thermal Monitor]
    A --> F[Hidden SOS System]

    B --> G[Supabase Edge Functions]
    G --> H[Google Gemini AI]

    C --> I[User-Scoped Local Storage]
    D --> J[Native Android AlarmManager]
    E --> K[Android Thermal APIs]
    F --> L[Native Android Sensors & SmsManager]

    G --> M[Prescription Extraction]
    G --> N[Medicine Guide & AI Chat]
```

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
│   ├── family/
│   └── sos/
│
├── modules/
│   └── native-sos/
│       └── android/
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

## 🚀 Local Development & Setup

### Prerequisites

- Node.js
- npm
- Android Studio
- Android SDK
- Java Development Kit compatible with the Android Gradle project
- Expo CLI / Expo tooling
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

Create a `.env` file from the example:

**Windows:**

```powershell
copy .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Configure the required public variables:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

> Never place Supabase `service_role` keys or the Gemini API key in frontend environment variables.

### 4. Typecheck

```bash
npx @expo/agent-cli typecheck
```

### 5. Lint

```bash
npx @expo/agent-cli lint
```

### 6. Build Android Release APK

Release signing properties must be configured securely in the user's Gradle properties.

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

---

## 🔐 Security & Privacy

CareShield AI follows security-conscious implementation practices.

- Gemini API keys are stored exclusively in Supabase Edge Function Secrets.
- AI backend functions authenticate requests using Supabase user JWTs.
- Prescription extraction and Medicine Guide endpoints enforce per-user rate limits.
- SOS passcodes are protected using PBKDF2-SHA256 with unique salts.
- Real emergency SMS functionality is gated by Safe Test Mode, Auto SMS settings, and explicit Android SMS permissions.
- User-scoped local data persistence.
- `.env` files and release keystores are excluded from version control.
- Sensitive backend credentials are never embedded in the frontend or native Kotlin source code.

---

## 🎯 Project Objectives

- Improve prescription readability through AI.
- Make medicine information easier to understand.
- Support multilingual healthcare guidance.
- Simplify family medicine management.
- Improve medication adherence through smart reminders.
- Provide device overheating awareness.
- Enable discreet emergency safety assistance.
- Integrate AI with native Android capabilities.

---

## 🔮 Future Enhancements

- Advanced medicine interaction and contraindication awareness.
- Expanded family health analytics.
- Improved prescription OCR accuracy.
- Enhanced multilingual AI support.
- More intelligent health reminder workflows.
- Additional wearable and sensor integrations.
- Enhanced emergency assistance capabilities.

---

## 🏆 Hackathon

<p align="center">
  <strong>KAIRŌS 2027</strong><br/>
  Sathyabama Institute of Science and Technology
</p>

**Project:** Dr-Scribble — CareShield AI

**Category:** AI-Powered Healthcare & Personal Safety

---

## ⚠️ Medical Disclaimer

CareShield AI is a healthcare assistance and educational application. It is not a substitute for a licensed physician, pharmacist, or emergency medical service.

AI-generated information may contain errors. Always verify prescriptions, dosage, medicine timing, contraindications, and treatment decisions with a qualified healthcare professional.

---

## 👨‍💻 Developer

Developed as an AI-powered healthcare and personal safety project for KAIRŌS 2027.

---

<p align="center">
  <strong>Dr-Scribble — Smarter Healthcare. Safer Living. 💙</strong>
</p>
