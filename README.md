# 🩺 CareShield AI
### Intelligent Healthcare. Discreet Safety. One Powerful Platform.

<p align="center">
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" />
  <img src="https://img.shields.io/badge/React%20Native-0.88.2-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Expo-58-000020?style=for-the-badge&logo=expo&logoColor=white" />
  <img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
</p>

<p align="center">
  **Smarter Healthcare. Safer Living. 💙**
</p>

<p align="center">
  An AI-powered mobile application combining prescription intelligence, family healthcare management, smart medication reminders, device thermal monitoring, and discreet emergency assistance.
</p>

<p align="center">
  **Developed for KAIRŌS 2027**  
  Sathyabama Institute of Science and Technology
</p>

---

## 📌 Table of Contents

- [About the Project](#-about-the-project)
- [Project Evolution](#-project-evolution)
- [Problem Statement](#-problem-statement)
- [Project Objectives](#-project-objectives)
- [Features](#-features--functional-modules)
- [Application Screenshots](#-application-screenshots)
- [AI Integration](#-artificial-intelligence-integration)
- [System Architecture](#-system-architecture)
- [Technology Stack](#-technology-stack)
- [Project Structure](#-project-structure)
- [Installation and Setup](#-installation--setup)
- [Security and Privacy](#-security--privacy)
- [Future Scope](#-future-scope)
- [KAIRŌS 2027](#-kairōs-2027)
- [Medical Disclaimer](#-medical-disclaimer)

---

## 🩺 About the Project

**CareShield AI** is an Android-first intelligent healthcare and personal safety application developed using React Native, Expo, TypeScript, Kotlin, Supabase, and Google Gemini AI.

Healthcare information is often difficult to understand. Patients may struggle with handwritten prescriptions, unfamiliar medicine names, dosage instructions, and medication schedules.

At the same time, personal safety emergencies require quick and discreet access to assistance.

CareShield AI brings these essential capabilities together in a single mobile platform.

The application combines Artificial Intelligence with native Android functionality to create an integrated experience for healthcare assistance and personal safety.

### Five Core Functional Modules

| Module | Description |
|---|---|
| 💊 AI Prescription Scanner | Scan and understand medical prescriptions |
| 👨‍👩‍👧 Family Health | Organize healthcare information for family members |
| ⏰ Smart Medicine Reminders | Schedule and track medication reminders |
| 🌡️ Thermal Monitor | Monitor available Android thermal information |
| 🆘 Hidden SOS | Discreet emergency assistance system |

---

## 🚀 Project Evolution

CareShield AI evolved through two major development phases.

### Phase 1 – Personal Safety System

The initial development focused on providing an additional discreet emergency assistance mechanism.

**Key capabilities:**
- Hidden SOS activation.
- Emergency category selection.
- Fire, Robbery, Medical, and Unsafe emergency options.
- Location information.
- Audio and video interface options.
- Emergency history.
- Passcode-protected access.
- Shake detection and experimental fall detection.
- Native Android SMS integration.

### Phase 2 – AI-Powered Healthcare System

The second phase expanded the application into an intelligent healthcare assistance platform while retaining its personal safety capabilities.

**Key capabilities:**
- AI-powered prescription scanning.
- Prescription image upload and processing.
- Multi-page prescription support.
- Medicine explanations in English and Tamil.
- AI medicine assistant.
- Family health management.
- Medication history.
- Smart medicine reminders.
- Device thermal monitoring.
- Improved healthcare dashboard.

**Project vision:** Transforming a standalone personal safety application into an integrated healthcare and personal safety ecosystem.

---

## 🎯 Problem Statement

Healthcare accessibility and personal safety involve several challenges.

### 1. Difficulty Understanding Prescriptions
Patients may struggle to understand handwritten prescriptions, medicine names, dosage information, and medical terminology.

### 2. Unorganized Family Healthcare
Managing healthcare information and medication schedules for multiple family members can become complicated.

### 3. Medication Forgetfulness
Patients may forget scheduled medicines, affecting their medication routines.

### 4. Lack of Device Thermal Awareness
Smartphone users may not have convenient access to the thermal information exposed by their devices.

### 5. Personal Safety Concerns
During emergencies, individuals may need a discreet way to initiate emergency assistance.

CareShield AI addresses these challenges through AI-assisted healthcare information, family management, native Android services, and discreet emergency functionality.

---

## ✨ Features & Functional Modules

### 💊 1. AI Prescription Scanner & Medicine Guide

An intelligent prescription processing system that helps users understand available prescription information.

**Prescription Scanning**
- Capture prescriptions using the camera.
- Upload images from the gallery.
- Support multi-page prescription capture.
- Crop and rotate images.
- Enhance image quality.
- Apply grayscale and black-and-white filters.
- Export prescription pages as PDF.

**AI Prescription Extraction**

Google Gemini Vision processes prescription images through the secure Supabase Edge Function:

`extract-prescription`

Extracted information is returned in a structured format.

Local OCR provides an alternative processing pathway when AI extraction is unavailable.

**Medicine Guide**

Provides understandable explanations covering:
- Medicine names.
- Available dosage information.
- General purpose of medicines.
- Why a medicine may be prescribed.
- Usage instructions.
- Morning, afternoon, evening, and night timing where applicable.
- Precautions and important warnings.
- English and Tamil explanations.

**Additional Capabilities**
- Text-to-Speech medicine explanations.
- Global floating AI medicine chatbox.
- Medicine-related question answering.
- Secure AI backend processing.

### 👨‍👩‍👧 2. Family Health Management

A centralized healthcare management module for organizing multiple family members.

**Patient Profile Management**
- Add patient profiles.
- Edit patient information.
- View patient details.
- Delete patient profiles.
- Maintain patient-specific medicine information.

**Supported Relationships**
- Self
- Father
- Mother
- Child
- Grandfather
- Grandmother
- Custom

**Medicine History Timeline**

Maintains chronological medicine records for individual patients rather than overwriting previous entries.

**Family Health Dashboard**

Provides an overview of patient information and medication-related activities.

### ⏰ 3. Smart Medicine Reminder System

A native Android reminder system designed to help users maintain organized medication schedules.

**Technical Implementation**

Uses Kotlin and Android `AlarmManager` to schedule patient-specific medication reminders.

**Notification Actions**

| Action | Function |
|---|---|
| Taken | Records user confirmation |
| Skip | Records a skipped reminder |
| Snooze | Delays the reminder |

**Additional Capabilities**
- Patient-specific scheduling.
- Medication adherence tracking.
- Individual notification channels.
- Independent notification ringtones.
- Recovery after device reboot.
- Timezone change recovery.

### 🌡️ 4. Device Thermal & Overheating Monitor

Uses native Android APIs to display available device thermal information.

**Thermal Monitoring**

Uses Android `PowerManager` thermal APIs on supported Android versions.

| Status | Description |
|---|---|
| None | No thermal warning status |
| Light | Low thermal stress |
| Moderate | Moderate thermal stress |
| Severe | High thermal stress |
| Critical | Critical thermal condition |
| Emergency | Emergency thermal condition |
| Shutdown | Shutdown-level thermal condition |

**Battery Temperature**

Uses `BatteryManager.EXTRA_TEMPERATURE` when the device exposes battery temperature information.

**Additional Capabilities**
- Current available thermal status.
- Battery temperature display.
- Configurable thermal warning thresholds.
- Event-driven thermal alerts.

*Note: Android devices expose different thermal information. The application does not guarantee access to CPU or internal component temperatures.*

### 🆘 5. Discreet Hidden SOS Safety System

A discreet emergency assistance system designed to provide additional personal safety functionality.

**Hidden Access**
- User-configured Settings gesture.
- Protected passcode access.
- One-second hold activation.
- Ten-second cancellation countdown.

**Passcode Security**
- PBKDF2-SHA256 password derivation.
- Unique per-user salts.
- No plaintext passcode storage.

**Emergency Categories**

| Category | Purpose |
|---|---|
| 🔥 Fire | Fire-related emergency |
| 🛡️ Robbery | Robbery-related emergency |
| 🏥 Medical | Medical emergency |
| 👁️ Unsafe | Personal safety concern |
| ⚠️ Unknown | Other emergency situations |

**Shake and Fall Detection**
- Independent shake detection.
- Experimental fall detection.
- Native Android sensor integration.

**Native SMS Integration**

Uses Android `SmsManager` to send emergency SMS messages when real SMS mode is enabled and the required permission is granted.

**SMS Status Tracking**

| Status | Meaning |
|---|---|
| Pending | SMS operation is pending |
| Sent | Handed off by the device SMS system |
| Delivered | Delivery confirmation received |
| Failed | Sending or delivery operation failed |
| Delivery Unknown | Confirmation unavailable |

**Safety Controls**
- Safe Test Mode enabled by default.
- Auto SMS setting.
- Explicit Android `SEND_SMS` runtime permission.
- Ten-second cancellation countdown.
- Local SOS history.

Real SMS functionality requires Safe Test Mode to be disabled, Auto SMS enabled, and the necessary Android permission granted.

---

## 📱 Application Screenshots

The following screenshots represent the two development phases.

### Phase 1 – Personal Safety Interface

<p align="center">
  <img src="docs/images/phase-1-sos.png" width="300" alt="CareShield AI Phase 1 Hidden SOS interface" />
</p>

*Discreet SOS interface featuring emergency categories, location information, and audio/video options.*

### Phase 2 – AI Healthcare Dashboard

<p align="center">
  <img src="docs/images/phase-2-dashboard.png" width="300" alt="CareShield AI Phase 2 healthcare dashboard" />
</p>

*Healthcare dashboard featuring prescription scanning, image upload, family health, medicine search, and other quick actions.*

> Add the two actual screenshot files to `docs/images/` using the filenames shown above.

---

## 🧠 Artificial Intelligence Integration

CareShield AI integrates Google Gemini AI to provide prescription extraction and medicine guidance.

| Component | Function |
|---|---|
| Gemini Vision | Prescription image analysis |
| `extract-prescription` | Secure prescription extraction |
| `medicine-guide` | AI-powered medicine explanations and chat |
| Local OCR | Alternative prescription text extraction |
| Text-to-Speech | Voice-based medicine guidance |

### AI Processing Workflow

```mermaid
flowchart TD
    A[User captures prescription] --> B[Image processing]
    B --> C[Authenticated Supabase Edge Function]
    C --> D[Google Gemini Vision]
    D --> E[Prescription extraction]
    E --> F[Structured medicine information]
    F --> G[User reviews results]
    G --> H[AI Medicine Guide]
    H --> I[English / Tamil explanations]
```

**API Security:** Gemini API credentials are stored in Supabase Edge Function Secrets rather than being embedded in the Android application.

---

## 🏗️ System Architecture

CareShield AI combines a React Native frontend, secure backend services, AI processing, local persistence, and native Android modules.

```mermaid
flowchart TD
    A["CareShield AI Android Application"]
    A --> B["React Native + Expo + TypeScript"]

    B --> C["AI Prescription Scanner"]
    B --> D["Family Health"]
    B --> E["Medicine Reminders"]
    B --> F["Thermal Monitor"]
    B --> G["Hidden SOS"]

    C --> H["Supabase Edge Functions"]
    H --> I["Google Gemini AI"]
    H --> J["Prescription Extraction"]
    H --> K["Medicine Guide"]

    D --> L["AsyncStorage"]

    E --> M["Kotlin AlarmManager"]

    F --> N["Android PowerManager"]
    F --> O["Android BatteryManager"]

    G --> P["PBKDF2-SHA256"]
    G --> Q["Android SensorManager"]
    G --> R["Android SmsManager"]

    H --> S["Authenticated Backend Processing"]
```

### Architecture Layers

**Frontend Layer**

React Native, Expo, Expo Router, and TypeScript provide the application interface and navigation.

**Backend Layer**

Supabase provides authentication and secure backend processing through Edge Functions.

**AI Layer**

Google Gemini handles prescription extraction and medicine guidance through server-side integration.

**Native Android Layer**

Kotlin modules provide Android-specific capabilities, including scheduling, thermal monitoring, emergency SMS, and sensor-based detection.

**Local Storage Layer**

AsyncStorage and SharedPreferences provide application and native state persistence.

---

## ⚙️ Technology Stack

### Mobile Development

| Technology | Version / Usage |
|---|---|
| React Native | 0.88.2 |
| Expo | ~58.1.5 |
| Expo Router | ~58.1.2 |
| TypeScript | Application development |

### Native Android Development

| Technology | Usage |
|---|---|
| Kotlin | Native Android modules |
| AlarmManager | Medicine reminders |
| PowerManager | Thermal monitoring |
| BatteryManager | Battery temperature |
| SensorManager | Shake and fall detection |
| SmsManager | Emergency SMS |
| ForegroundService | Background native services |
| SharedPreferences | Native persistence |

### Backend & AI

| Technology | Usage |
|---|---|
| Supabase Auth | Authentication |
| Supabase Edge Functions | Backend processing |
| Deno | Edge Function runtime |
| PostgreSQL | Database |
| Google Gemini | AI medicine assistance |

### Local Storage

- AsyncStorage
- User-scoped JSON persistence
- Android SharedPreferences

---

## 📂 Project Structure

```text
CareShield-AI/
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
│   │   ├── Prescription AI Client
│   │   ├── Medicine Guide Client
│   │   └── Local OCR
│   │
│   ├── family/
│   │   ├── Family Patient Store
│   │   ├── Reminder Store
│   │   └── Dashboard Aggregation
│   │
│   └── sos/
│       ├── SOS State and Store
│       ├── PBKDF2 Security
│       └── Native SOS Bridge
│
├── modules/
│   └── native-sos/
│       ├── Kotlin Foreground Service
│       ├── Shake and Fall Detection
│       ├── SmsManager Integration
│       ├── MedicineReminderScheduler
│       └── ThermalMonitorHelper
│
├── supabase/
│   └── functions/
│       ├── extract-prescription/
│       └── medicine-guide/
│
├── docs/
│   ├── images/
│   │   ├── phase-1-sos.png
│   │   └── phase-2-dashboard.png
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

*The structure above is a documentation overview. Actual filenames and folders should match the repository.*

---

## 🚀 Installation & Setup

### Prerequisites

- Node.js
- npm
- Android Studio
- Android SDK
- Compatible Java Development Kit
- Supabase account
- Google Gemini API access

### Step 1 – Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd CareShield-AI
```

### Step 2 – Install Dependencies

```bash
npm install
```

### Step 3 – Configure Environment Variables

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS**

```bash
cp .env.example .env
```

Configure the following values:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

Configure the required Supabase Edge Functions and backend secrets.

**Important:** Never put your Gemini API key, Supabase service-role key, or other private credentials in the mobile application.

### Step 4 – Typecheck

```bash
npx @expo/agent-cli typecheck
```

### Step 5 – Lint

```bash
npx @expo/agent-cli lint
```

### Step 6 – Start Development

```bash
npx expo start
```

### Step 7 – Build Android Release APK

Configure release signing properties securely.

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

The generated release APK is available under the Android build outputs directory.

---

## 🔐 Security & Privacy

CareShield AI follows security-conscious development practices.

- Gemini API credentials are stored in Supabase Edge Function Secrets.
- AI backend functions validate Supabase user Bearer JWTs.
- Per-user rate limits are enforced by the backend.
- SOS passcodes use PBKDF2-SHA256 with unique salts.
- Plaintext SOS passcodes are not stored.
- Real SMS functionality requires explicit settings and Android permissions.
- User-scoped local data persistence is implemented.
- `.env` files are excluded from version control.
- Release keystores are excluded from version control.
- Service-role credentials are never embedded in frontend or Kotlin source code.

---

## 🌟 Expected Benefits

| Area | Benefit |
|---|---|
| Prescription Understanding | Easier access to prescription information |
| Family Healthcare | Organized patient-specific information |
| Medication Assistance | Scheduled reminders and adherence tracking |
| Device Awareness | Visibility into available thermal information |
| Personal Safety | Additional discreet emergency assistance |
| Technology Integration | Combination of AI, mobile development, and native Android capabilities |

---

## 🔮 Future Scope

Potential improvements include:

- Improved prescription handwriting recognition.
- Enhanced medicine interaction awareness.
- Advanced family healthcare analytics.
- Expanded multilingual medicine guidance.
- Additional wearable health integrations.
- Improved medication reminder workflows.
- Enhanced emergency safety capabilities.
- Further improvements to fall detection.
- Additional healthcare data integrations.

---

## 🏆 KAIRŌS 2027

<p align="center">
  <img src="https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge" />
</p>

**CareShield AI** is developed for KAIRŌS 2027 at **Sathyabama Institute of Science and Technology**.

The project demonstrates how Artificial Intelligence, mobile application development, cloud backend services, and native Android technologies can be integrated to address healthcare accessibility, medication organization, and personal safety challenges.

---

## ⚠️ Medical Disclaimer

CareShield AI is intended for healthcare assistance and educational purposes only.

It does not replace professional medical advice, diagnosis, or treatment.

AI-generated prescription extraction and medicine explanations may contain errors or incomplete information.

Users should verify medicine names, dosage, timing, precautions, and treatment decisions with a qualified healthcare professional.

The Hidden SOS system is an additional safety mechanism and does not guarantee emergency response or SMS delivery.

---

<p align="center">

# 🩺 CareShield AI

### Smarter Healthcare. Safer Living. 💙

*Powered by Artificial Intelligence. Built for People. Designed for a Healthier Tomorrow.*

**KAIRŌS 2027 — Sathyabama Institute of Science and Technology**

</p>

---

<p align="center">
  ⭐ If you find this project interesting, consider giving the repository a star!
</p>
