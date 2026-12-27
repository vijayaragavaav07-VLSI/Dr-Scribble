# Dr-Scribble — CareShield AI
### AI-Powered Healthcare Assistance and Personal Safety Application

**CareShield AI** (`com.mediscan.ai`) is an Android-first healthcare and personal safety application developed using React Native, Expo, TypeScript, Kotlin, Supabase, and Google Gemini AI.

The project is designed to help people understand their medical prescriptions, manage their family's healthcare information, maintain medicine schedules, monitor device overheating, and access discreet emergency assistance through a single mobile application.

**Prepared for KAIRŌS 2027 — Sathyabama Institute of Science and Technology**

---

# 1. Introduction

Healthcare information is often difficult for ordinary people to understand. Medical prescriptions may contain unfamiliar medicine names, dosage instructions, and abbreviations. Managing medicines for multiple family members can become confusing, especially when several medications must be taken at different times.

At the same time, people may need a reliable way to organize their healthcare information, receive medicine reminders, monitor their mobile device's thermal condition, and request emergency assistance discreetly.

Dr-Scribble — CareShield AI is developed to address these challenges by combining Artificial Intelligence, mobile application development, and native Android capabilities.

The application provides a unified platform for:

- AI-powered prescription scanning and medicine explanation.
- Family health profile management.
- Personalized medicine reminders.
- Device temperature and thermal monitoring.
- Discreet Hidden SOS emergency assistance.

The main objective is to make healthcare information easier to understand, medicine management more organized, and personal safety more accessible.

# 2. Problem Statement

The project addresses the following real-world problems:

### 2.1 Difficulty in Understanding Medical Prescriptions

Patients may struggle to understand handwritten or printed prescriptions, unfamiliar medicine names, dosage instructions, and medication schedules.

### 2.2 Lack of Organized Family Healthcare Management

Families may need to manage different medical records and medicine schedules for parents, children, grandparents, and other members. Keeping this information organized can be difficult.

### 2.3 Missing Medicine Schedules

Patients may forget to take their medicines at the prescribed time. This can affect medication adherence and treatment routines.

### 2.4 Lack of Device Thermal Awareness

Smartphones can become hot during prolonged usage, charging, or intensive processing. Users may not understand the available thermal status information or recognize overheating conditions.

### 2.5 Emergency Situations Requiring Discreet Assistance

During situations involving personal safety, users may not be able to openly access an emergency assistance feature. A discreetly accessible SOS mechanism can provide an additional way to initiate assistance.

# 3. Project Objectives

The primary objectives of Dr-Scribble — CareShield AI are:

1. To develop an AI-powered prescription scanner that extracts medicine information from prescription images.
2. To provide understandable medicine explanations in English and Tamil.
3. To organize healthcare information for multiple family members.
4. To implement patient-specific medicine reminders using native Android scheduling.
5. To monitor available Android thermal status and battery temperature information.
6. To implement a discreet emergency SOS system with passcode protection.
7. To integrate AI securely through backend services.
8. To combine cross-platform mobile development with native Android functionality.
9. To improve healthcare awareness, medication organization, and personal safety.

# 4. Who Can Use CareShield AI?

CareShield AI is designed for individuals and families who need assistance organizing healthcare information and personal safety features.

| Intended User | How the Application Helps |
|---|---|
| Patients | Understand prescription information and manage medicine reminders |
| Parents | Organize medicine information for family members |
| Caregivers | Maintain patient-specific healthcare records and schedules |
| Elderly Individuals | Access medicine reminders and easier-to-understand explanations |
| General Smartphone Users | Monitor device thermal conditions |
| Individuals Concerned About Safety | Access discreet SOS assistance |

The application is intended as a healthcare assistance tool. It does not replace doctors, pharmacists, medical diagnosis, or professional emergency services.

# 5. Main Features and Detailed Explanation

## 5.1 AI Prescription Scanner & Medicine Guide

The AI Prescription Scanner is one of the primary features of CareShield AI.

It allows users to capture or select prescription images and convert the information into a structured, understandable format.

### How It Works

1. The user captures a prescription using the camera or selects images from the gallery.
2. The user can edit the prescription images using crop, rotate, enhancement, grayscale, or black-and-white filters.
3. Multiple prescription pages can be processed together.
4. The prescription image is sent securely to the Supabase Edge Function.
5. Google Gemini Vision analyzes the prescription and extracts available medicine information.
6. The extracted information is presented in a structured format.
7. If AI extraction is unavailable, the application can use local OCR as a fallback.
8. The user can review the medicine information and access the Medicine Guide.

### Medicine Information

The Medicine Guide is designed to explain:

- Medicine name.
- Available dosage information.
- What the medicine is generally used for.
- Why it may be prescribed.
- How the medicine is intended to be taken, based on the available prescription information.
- Morning, afternoon, evening, and night timing information where applicable.
- Important precautions and warnings.
- English and Tamil explanations.

The application also includes Text-to-Speech functionality to read medicine information aloud.

### Global Floating AI Medicine Chatbox

The Floating AI Medicine Chatbox allows users to ask medicine-related questions through an interactive AI interface.

The chat functionality is powered by the `medicine-guide` Supabase Edge Function.

### Additional Capabilities

- Multi-page prescription scanning.
- Image enhancement and editing.
- Multi-page PDF export.
- Structured medicine details.
- Local OCR fallback.
- AI-powered medicine guidance.

**Purpose:** To reduce the difficulty of understanding prescriptions and make medicine information more accessible.

## 5.2 Family Health Management

The Family Health feature provides a centralized way to organize healthcare information for multiple family members.

Users can create and manage individual patient profiles.

### Supported Relationships

- Self
- Father
- Mother
- Child
- Grandfather
- Grandmother
- Custom

### Main Capabilities

- Add patient profiles.
- Edit patient profiles.
- View patient information.
- Delete patient profiles.
- Maintain patient-specific medicine information.
- View chronological medicine history.
- Organize information separately for each patient.
- Display aggregated information through the family health dashboard.

### Medicine History Timeline

The application maintains a chronological medicine history for each patient.

Previous records are preserved instead of being overwritten by newer entries.

This allows users to review historical medicine information and maintain a more organized healthcare record.

### Purpose

To simplify the management of healthcare information for individuals responsible for their own health or the health of their family members.

## 5.3 Smart Medicine Reminder System

The Smart Medicine Reminder feature helps users maintain their medicine schedules.

The system uses native Android `AlarmManager` functionality to schedule patient-specific reminders.

### How It Works

1. A medicine reminder is configured for a specific patient.
2. The user specifies the medicine schedule.
3. The native Android reminder scheduler creates the required alarm.
4. Android displays a notification when the scheduled time arrives.
5. The user can interact with the notification.
6. The reminder action is recorded for adherence tracking.

### Notification Actions

| Action | Description |
|---|---|
| Taken | Records that the user marked the medicine as taken |
| Skip | Records that the user skipped the reminder |
| Snooze | Delays the reminder for later |

### Additional Features

- Patient-specific reminders.
- Medication adherence tracking.
- Individual notification channels.
- Independent reminder ringtones.
- Recovery after device reboot.
- Timezone change recovery.

### Purpose

To help users organize their medicine schedules and reduce the likelihood of forgetting scheduled medication.

## 5.4 Device Thermal & Overheating Monitor

The Device Thermal Monitor uses available native Android APIs to display information about the smartphone's thermal condition.

### Android Thermal Status

The application monitors thermal status using Android's `PowerManager` thermal API on supported devices.

The available thermal status levels include:

| Thermal Status | Meaning |
|---|---|
| None | No thermal warning condition |
| Light | Low thermal stress |
| Moderate | Moderate thermal stress |
| Severe | High thermal stress |
| Critical | Critical thermal condition |
| Emergency | Emergency thermal condition |
| Shutdown | Device shutdown thermal condition |

### Battery Temperature

The application also uses `BatteryManager.EXTRA_TEMPERATURE` when the device exposes this information.

### Additional Capabilities

- Thermal status monitoring.
- Battery temperature display where available.
- Configurable thermal warning thresholds.
- Event-driven thermal warnings.

### Purpose

To help users understand their device's available thermal information and become aware of overheating conditions.

The feature depends on the information exposed by the Android device and does not guarantee access to an actual CPU or internal component temperature.

## 5.5 Discreet Hidden SOS Safety System

The Hidden SOS feature is designed to provide an additional personal safety mechanism.

Unlike a conventional visible emergency button, this system is accessible through a user-configured Settings gesture and a protected passcode.

### Security and Activation

- Hidden access through a configured Settings gesture.
- PBKDF2-SHA256 passcode protection.
- Unique per-user salts.
- Safe Test Mode enabled by default.
- One-second hold activation.
- Ten-second cancellation countdown.

### Emergency Categories

The system supports the following emergency categories:

- Fire
- Robbery
- Medical
- Unsafe
- Unknown

### Emergency Detection

The application includes:

- Independent Shake Detection.
- Experimental Fall Detection.

### Native SMS Functionality

The application integrates native Android `SmsManager` to send SOS messages when real SMS mode is enabled and the required permission is granted.

The application implements SMS_SENT and SMS_DELIVERED callback tracking.

### SMS Status Tracking

| Status | Meaning |
|---|---|
| Pending | SMS operation is pending |
| Sent | SMS was successfully handed off by the device's SMS system |
| Delivered | Delivery confirmation was received where supported |
| Failed | SMS sending or delivery operation failed |
| Delivery Unknown | Delivery confirmation is unavailable |

### SOS History

The application maintains a local SOS History to help users review previous emergency events.

### Safety Controls

Real SOS SMS functionality is gated behind:

- Safe Test Mode disabled.
- Auto SMS enabled.
- Explicit Android SEND_SMS runtime permission.

**Purpose:** To provide discreet access to additional emergency assistance functionality while maintaining user-controlled safety settings.

# 6. System Architecture

CareShield AI combines a React Native mobile application, native Android modules, Supabase backend services, and Google Gemini AI.

```mermaid
flowchart TD
    A["Dr-Scribble / CareShield AI"]

    A --> B["React Native + Expo Frontend"]

    B --> C["AI Prescription Scanner"]
    B --> D["Family Health Management"]
    B --> E["Medicine Reminders"]
    B --> F["Thermal Monitor"]
    B --> G["Hidden SOS"]

    C --> H["Supabase Edge Functions"]
    H --> I["Google Gemini Vision"]
    H --> J["Google Gemini Medicine Guide"]

    D --> K["AsyncStorage"]

    E --> L["Native Kotlin AlarmManager"]

    F --> M["Android PowerManager"]
    F --> N["Android BatteryManager"]

    G --> O["PBKDF2-SHA256"]
    G --> P["SensorManager"]
    G --> Q["Android SmsManager"]

    H --> R["Authenticated Backend Processing"]
```

## Architecture Explanation

### Frontend

The frontend is developed using React Native, Expo, Expo Router, and TypeScript.

It provides the application interface, user navigation, prescription scanning screens, family health screens, reminders, thermal monitoring, and SOS functionality.

### Backend

Supabase is used for authentication and server-side AI processing.

The application uses Supabase Edge Functions to communicate securely with Google Gemini.

### Artificial Intelligence

Google Gemini is used for prescription extraction and medicine guidance.

AI requests are processed through authenticated backend functions rather than exposing the Gemini API key in the mobile application.

### Native Android Layer

Kotlin modules provide functionality that requires native Android APIs, including:

- SMS functionality.
- Medicine reminder scheduling.
- Thermal monitoring.
- Shake and fall detection.
- Foreground services.

### Local Persistence

AsyncStorage is used for user-scoped application data.

Android SharedPreferences is used for native service and alarm state.

# 7. Technology Stack

## Mobile Application

| Technology | Version |
|---|---|
| React Native | 0.88.2 |
| Expo | ~58.1.5 |
| Expo Router | ~58.1.2 |
| TypeScript | Type-safe application development |

## Native Android

| Technology | Purpose |
|---|---|
| Kotlin | Native Android module development |
| AlarmManager | Medicine reminder scheduling |
| PowerManager | Thermal status monitoring |
| BatteryManager | Battery temperature information |
| SensorManager | Shake and fall detection |
| SmsManager | SOS SMS functionality |
| ForegroundService | Native background service |
| SharedPreferences | Native persistence |

## Backend and AI

| Technology | Purpose |
|---|---|
| Supabase Auth | User authentication |
| Supabase Edge Functions | Secure backend processing |
| Deno | Edge Function runtime |
| PostgreSQL | Supabase database |
| Google Gemini | AI prescription and medicine assistance |
| Gemini API | Server-side AI processing |

## Local Storage

- AsyncStorage.
- User-scoped JSON persistence.
- Android SharedPreferences.

# 8. Project Structure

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
│       └── Android Kotlin Module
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

# 9. Installation and Setup

## Prerequisites

The following tools are required for local development:

- Node.js.
- npm.
- Android Studio.
- Android SDK.
- Java Development Kit compatible with the Android Gradle project.
- Supabase account.
- Google Gemini API access.

## Step 1 — Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Dr-Scribble
```

## Step 2 — Install Dependencies

```bash
npm install
```

## Step 3 — Configure Environment Variables

Create a local environment file.

### Windows

```powershell
copy .env.example .env
```

### Linux / macOS

```bash
cp .env.example .env
```

Configure the required environment variables:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

The Supabase project must have the required Edge Functions and authentication configuration.

The Gemini API key must be configured securely in Supabase Edge Function Secrets.

## Step 4 — Typecheck

```bash
npx @expo/agent-cli typecheck
```

## Step 5 — Lint

```bash
npx @expo/agent-cli lint
```

## Step 6 — Start Development

```bash
npx expo start
```

## Step 7 — Build Android Release APK

Configure the required release signing properties securely in the user's Gradle properties.

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

# 10. Security and Privacy

Security is an important consideration in CareShield AI because the application processes healthcare-related information and personal safety data.

The application follows these security practices:

- Gemini API keys are stored exclusively in Supabase Edge Function Secrets.
- Supabase authentication uses user Bearer JWTs.
- AI Edge Functions validate authenticated users.
- Per-user rate limits are enforced by the backend.
- SOS passcodes use PBKDF2-SHA256 with unique salts.
- Real SOS SMS requires explicit user-controlled safety settings and Android permission.
- Local application data uses user-scoped persistence.
- `.env` files are excluded from version control.
- Release keystores are excluded from version control.
- Service-role credentials are never embedded in frontend or native Kotlin code.

# 11. Expected Benefits

CareShield AI provides the following benefits:

### Healthcare Accessibility

Makes prescription information easier to understand through AI-generated explanations.

### Family Healthcare Organization

Allows healthcare information and medicine schedules to be organized by individual family members.

### Medication Adherence

Provides scheduled reminders and user-interaction tracking to help maintain medicine routines.

### Device Awareness

Helps users understand the thermal status information available from their Android devices.

### Personal Safety

Provides discreet access to an emergency assistance system with user-controlled activation and SMS tracking.

### Technology Integration

Demonstrates the integration of AI, mobile development, backend security, and native Android APIs within one application.

# 12. Future Scope

Potential future enhancements include:

- Improved prescription handwriting recognition.
- Expanded medicine reference information.
- More advanced medicine interaction awareness.
- Enhanced family health analytics.
- Additional multilingual support.
- Expanded wearable device integrations.
- Improved emergency assistance workflows.
- Additional healthcare data visualization capabilities.

Future enhancements will be developed while preserving the existing application functionality and security practices.

# 13. Project Information

| Field | Details |
|---|---|
| Project Name | Dr-Scribble |
| Application Name | CareShield AI |
| Android Package | `com.mediscan.ai` |
| Project Domain | AI Healthcare & Personal Safety |
| Platform | Android |
| Mobile Framework | React Native / Expo |
| Programming Languages | TypeScript, Kotlin |
| AI Technology | Google Gemini |
| Backend | Supabase |
| Event | KAIRŌS 2027 |
| Institution | Sathyabama Institute of Science and Technology |

# 14. Medical Disclaimer

CareShield AI is designed for healthcare assistance and educational purposes only.

The application does not replace professional medical advice, diagnosis, or treatment.

AI-generated prescription extraction and medicine explanations may contain errors or incomplete information.

Users must verify medicine names, dosage, timing, precautions, and treatment decisions with a qualified healthcare professional.

The Hidden SOS system is an additional safety mechanism and does not guarantee emergency response or SMS delivery.

---

<p align="center">

### Dr-Scribble — CareShield AI

**Smarter Healthcare. Safer Living.**

*Powered by Artificial Intelligence. Built for Healthcare Accessibility and Personal Safety.*

Prepared for **KAIRŌS 2027 — Sathyabama Institute of Science and Technology**

</p>
