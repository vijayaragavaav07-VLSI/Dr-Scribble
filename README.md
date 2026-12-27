# 🩺 Dr-Scribble

### AI-Powered Healthcare Assistance & Personal Safety

\<p align="center">   \<img src="[https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge](https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge)" />   \<img src="[https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white](https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge\&logo=android\&logoColor=white)" />   \<img src="[https://img.shields.io/badge/React_Native-0.88.2-61DAFB?style=for-the-badge&logo=react&logoColor=black](https://img.shields.io/badge/React_Native-0.88.2-61DAFB?style=for-the-badge\&logo=react\&logoColor=black)" />   \<img src="[https://img.shields.io/badge/Expo-58-000020?style=for-the-badge&logo=expo&logoColor=white](https://img.shields.io/badge/Expo-58-000020?style=for-the-badge\&logo=expo\&logoColor=white)" />   \<img src="[https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white](https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=for-the-badge\&logo=google\&logoColor=white)" />   \<img src="[https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white](https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge\&logo=supabase\&logoColor=white)" /> \</p>

\<p align="center">   \<img src="YOUR_GITHUB_BANNER_IMAGE_URL" alt="Dr-Scribble — AI Healthcare and Personal Safety" width="100%" /> \</p>

\<h2 align="center">Smarter Healthcare. Safer Living. 💙\</h2>

\<p align="center">   An intelligent mobile healthcare application designed to simplify prescription understanding, organize family health information, support medication adherence, monitor device thermal conditions, and provide discreet emergency assistance. \</p>

\<p align="center">   \<b>Developed for KAIRŌS 2027\</b>\<br/>   Sathyabama Institute of Science and Technology \</p>

---

# 📌 1. About the Project

**Dr-Scribble** is an Android-first AI-powered healthcare assistance and personal safety application developed using React Native, Expo, TypeScript, Kotlin, Supabase, and Google Gemini AI.

Healthcare information can often be difficult to understand, particularly when patients receive prescriptions containing unfamiliar medicine names, dosage instructions, and medical terminology. Managing medicines for multiple family members and remembering medication schedules can also become challenging.

Dr-Scribble aims to address these challenges by bringing multiple healthcare assistance and personal safety functionalities into a single mobile application.

The application integrates Artificial Intelligence with native Android capabilities to provide an intelligent and organized healthcare experience.

Dr-Scribble includes five major functional modules:

- AI Prescription Scanner & Medicine Guide
- Family Health Management
- Smart Medicine Reminder System
- Device Thermal & Overheating Monitor
- Discreet Hidden SOS Safety System

The application also incorporates secure authentication, local data persistence, backend AI processing, and native Android services.

# 🎯 2. Problem Statement

Healthcare and personal safety involve several challenges that affect individuals and families.

### Difficulty in Understanding Prescriptions

Patients may find it difficult to understand prescription handwriting, medicine names, dosage information, and medication instructions.

### Unorganized Family Health Information

Families often manage medicine schedules and medical information for multiple members. Keeping patient-specific information organized can become difficult.

### Medication Forgetfulness

Patients may forget to take medicines at their prescribed times, affecting their medication routines.

### Lack of Device Thermal Awareness

Smartphone users may not have an easy way to understand the thermal information available from their devices.

### Personal Safety Concerns

During emergency situations, users may need an additional discreet way to initiate emergency assistance.

Dr-Scribble addresses these challenges through AI-assisted healthcare information, patient-specific management, native reminders, thermal monitoring, and a discreet SOS mechanism.

# 💡 3. Project Objectives

The main objectives of Dr-Scribble are:

- To simplify medical prescription understanding using Artificial Intelligence.
- To provide structured medicine information and explanations.
- To support English and Tamil medicine guidance.
- To organize healthcare information for multiple family members.
- To implement patient-specific medicine reminders.
- To maintain chronological medicine history.
- To monitor Android thermal status and battery temperature where available.
- To develop a discreet emergency assistance mechanism.
- To integrate native Android APIs with a modern cross-platform mobile framework.
- To maintain secure backend processing and user-scoped local data.

# 👥 4. Target Users

Dr-Scribble is designed for individuals and families who require healthcare organization and personal safety assistance.

| User Group                         | Application Benefit                                    |
| ---------------------------------- | ------------------------------------------------------ |
| Patients                           | Understand prescriptions and manage medicine schedules |
| Parents                            | Organize healthcare information for family members     |
| Caregivers                         | Maintain patient-specific medicine information         |
| Elderly Individuals                | Access medicine reminders and voice-based explanations |
| Families                           | Manage multiple patient profiles                       |
| Smartphone Users                   | Monitor available thermal information                  |
| Individuals Concerned About Safety | Access discreet SOS functionality                      |

# ✨ 5. Features & Functional Modules

## 💊 5.1 AI Prescription Scanner & Medicine Guide

The AI Prescription Scanner allows users to capture or upload medical prescriptions and obtain structured medicine information.

### Prescription Scanning

- Capture prescriptions using the camera.
- Select prescription images from the gallery.
- Support multi-page prescription capture.
- Crop and rotate prescription images.
- Enhance image quality.
- Apply grayscale and black-and-white filters.
- Export multiple prescription pages as PDF.

### AI Prescription Extraction

The application uses Google Gemini Vision through the secure `extract-prescription` Supabase Edge Function.

The AI analyzes the prescription image and extracts available medicine information into a structured format.

When AI extraction is unavailable, local OCR provides an alternative processing pathway.

### Detailed Medicine Guide

The Medicine Guide provides understandable medicine explanations, including:

- Medicine name.
- Dosage information available in the prescription.
- General purpose of the medicine.
- Why a medicine may be prescribed.
- How the medicine is intended to be used.
- Morning, afternoon, evening, and night timing information where applicable.
- Precautions and important warnings.
- English and Tamil explanations.

The guide helps users understand the information associated with their prescriptions.

### Text-to-Speech

The application can read medicine explanations aloud, improving accessibility for users who prefer voice-based guidance.

### Global Floating AI Medicine Chatbox

The Floating AI Medicine Chatbox provides an interactive interface for medicine-related questions.

It uses the `medicine-guide` Supabase Edge Function to process AI-powered queries.

**Purpose:** To make prescription information easier to understand and more accessible to patients and caregivers.

---

## 👨‍👩‍👧‍👦 5.2 Family Health Management

The Family Health module allows users to organize healthcare information for multiple family members.

### Patient Profile Management

Users can:

- Add patient profiles.
- Edit existing profiles.
- View patient information.
- Delete patient profiles.
- Maintain patient-specific medicine information.

### Supported Relationships

- Self
- Father
- Mother
- Child
- Grandfather
- Grandmother
- Custom

### Medicine History Timeline

The application maintains a chronological medicine history for each patient.

Historical records are preserved rather than overwritten by newer entries.

This provides an organized timeline for reviewing previously recorded medicine information.

### Family Health Dashboard

The dashboard aggregates patient-related information to help users manage their family healthcare records more conveniently.

**Purpose:** To provide a centralized and organized healthcare management experience for families and caregivers.

---

## ⏰ 5.3 Smart Medicine Reminder System

The Smart Medicine Reminder System helps users organize medication schedules through native Android notifications.

### Reminder Scheduling

The application uses Android `AlarmManager` to schedule patient-specific medicine reminders.

Each reminder is associated with the relevant patient and medicine schedule.

### Notification Actions

| Action | Function                                                    |
| ------ | ----------------------------------------------------------- |
| Taken  | Records the user's confirmation that the medicine was taken |
| Skip   | Records that the reminder was skipped                       |
| Snooze | Delays the reminder                                         |

### Additional Capabilities

- Patient-specific scheduling.
- Medication adherence tracking.
- Individual notification channels.
- Independent notification ringtones.
- Recovery after device reboot.
- Timezone change recovery.

**Purpose:** To help users maintain organized medication routines and reduce missed reminders.

---

## 🌡️ 5.4 Device Thermal & Overheating Monitor

The Thermal Monitor uses native Android APIs to display available device thermal information.

### Thermal Status Monitoring

The application uses Android `PowerManager` thermal APIs on supported Android versions.

The supported thermal status categories include:

| Status    | Description                      |
| --------- | -------------------------------- |
| None      | No thermal warning status        |
| Light     | Low thermal stress               |
| Moderate  | Moderate thermal stress          |
| Severe    | High thermal stress              |
| Critical  | Critical thermal condition       |
| Emergency | Emergency thermal condition      |
| Shutdown  | Shutdown-level thermal condition |

### Battery Temperature Monitoring

The application uses `BatteryManager.EXTRA_TEMPERATURE` when the device exposes battery temperature information.

### Additional Features

- Current available thermal status.
- Battery temperature display when accessible.
- Configurable thermal warning thresholds.
- Event-driven thermal alerts.

**Purpose:** To help users become aware of their device's thermal condition.

The application does not guarantee access to CPU or internal component temperatures because Android devices expose different thermal information.

---

## 🆘 5.5 Discreet Hidden SOS Safety System

The Hidden SOS System provides an additional personal safety mechanism designed for discreet activation.

### Hidden Access

The SOS functionality is accessible through a user-configured Settings gesture and a protected passcode.

### Passcode Security

- PBKDF2-SHA256 password derivation.
- Unique per-user salts.
- No plaintext passcode storage.

### SOS Activation

- Safe Test Mode enabled by default.
- One-second hold activation.
- Ten-second cancellation countdown.
- User-controlled emergency activation.

### Emergency Categories

| Category | Purpose                    |
| -------- | -------------------------- |
| Fire     | Fire-related emergency     |
| Robbery  | Robbery-related emergency  |
| Medical  | Medical emergency          |
| Unsafe   | Personal safety concern    |
| Unknown  | Other emergency situations |

### Shake Detection & Fall Detection

- Independent Shake Detection.
- Experimental Fall Detection.

These capabilities use native Android sensor functionality.

### Native SMS Integration

The application integrates Android `SmsManager` to send SOS messages when real SMS mode is enabled and the required permission is granted.

The application tracks SMS sending and delivery callbacks where supported.

### SMS Status Tracking

| Status           | Meaning                                                  |
| ---------------- | -------------------------------------------------------- |
| Pending          | SMS operation is pending                                 |
| Sent             | SMS was successfully handed off by the device SMS system |
| Delivered        | Delivery confirmation was received                       |
| Failed           | Sending or delivery operation failed                     |
| Delivery Unknown | Delivery confirmation is unavailable                     |

### SOS History

Emergency events are maintained in local SOS History for review.

### Safety Controls

Real SMS functionality requires:

- Safe Test Mode disabled.
- Auto SMS enabled.
- Explicit Android SEND_SMS runtime permission.

**Purpose:** To provide an additional discreet emergency assistance mechanism with user-controlled activation and safety settings.

---

# 🧠 6. Artificial Intelligence Integration

Dr-Scribble integrates Google Gemini AI to support intelligent prescription extraction and medicine guidance.

| AI Component           | Function                                  |
| ---------------------- | ----------------------------------------- |
| Gemini Vision          | Prescription image analysis               |
| `extract-prescription` | Secure prescription extraction backend    |
| `medicine-guide`       | AI-powered medicine explanations and chat |
| Local OCR              | Fallback prescription text extraction     |
| Text-to-Speech         | Voice-based medicine guidance             |

### AI Processing Workflow

1. The user captures or uploads a prescription.
2. The prescription image is processed by the application.
3. The image is sent to an authenticated Supabase Edge Function.
4. The Edge Function communicates with Google Gemini.
5. The AI extracts available prescription information.
6. The structured information is returned to the mobile application.
7. The user reviews the extracted information.
8. The Medicine Guide provides additional explanations.

Gemini API credentials are stored in Supabase Edge Function Secrets and are not embedded in the Android application.

# 🏗️ 7. System Architecture

Dr-Scribble combines a cross-platform mobile frontend, secure backend services, AI processing, and native Android modules.

```mermaid
flowchart TD
    A["Dr-Scribble Android Application"]

    A --> B["React Native + Expo Frontend"]

    B --> C["AI Prescription Scanner"]
    B --> D["Family Health Management"]
    B --> E["Medicine Reminder System"]
    B --> F["Thermal Monitor"]
    B --> G["Hidden SOS System"]

    C --> H["Supabase Edge Functions"]
    H --> I["Google Gemini AI"]

    H --> J["Prescription Extraction"]
    H --> K["Medicine Guide & AI Chat"]

    D --> L["AsyncStorage"]

    E --> M["Kotlin AlarmManager"]

    F --> N["Android PowerManager"]
    F --> O["Android BatteryManager"]

    G --> P["PBKDF2-SHA256"]
    G --> Q["Android SensorManager"]
    G --> R["Android SmsManager"]

    H --> S["Authenticated Backend Processing"]
```

### Frontend Layer

React Native, Expo, Expo Router, and TypeScript provide the mobile user interface and application navigation.

### Backend Layer

Supabase provides authentication and secure backend processing through Edge Functions.

### AI Layer

Google Gemini handles prescription extraction and medicine guidance through server-side integration.

### Native Android Layer

Kotlin modules provide Android-specific functionality such as medicine scheduling, thermal monitoring, SOS SMS, and sensor-based detection.

### Local Storage Layer

AsyncStorage and SharedPreferences provide application and native state persistence.

# ⚙️ 8. Technology Stack

## Mobile Application

| Technology   | Version                 |
| ------------ | ----------------------- |
| React Native | 0.88.2                  |
| Expo         | \~58.1.5                |
| Expo Router  | \~58.1.2                |
| TypeScript   | Application development |

## Native Android

| Technology        | Usage                     |
| ----------------- | ------------------------- |
| Kotlin            | Native Android modules    |
| AlarmManager      | Medicine reminders        |
| PowerManager      | Thermal monitoring        |
| BatteryManager    | Battery temperature       |
| SensorManager     | Shake and fall detection  |
| SmsManager        | Emergency SMS             |
| ForegroundService | Background native service |
| SharedPreferences | Native persistence        |

## Backend & Artificial Intelligence

| Technology              | Usage                  |
| ----------------------- | ---------------------- |
| Supabase Auth           | Authentication         |
| Supabase Edge Functions | Backend processing     |
| Deno                    | Edge Function runtime  |
| PostgreSQL              | Database               |
| Google Gemini           | AI medicine assistance |

## Local Storage

- AsyncStorage.
- User-scoped JSON persistence.
- Android SharedPreferences.

# 📂 9. Project Structure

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

# 🚀 10. Installation & Setup

## Prerequisites

- Node.js.
- npm.
- Android Studio.
- Android SDK.
- Java Development Kit compatible with the project.
- Supabase account.
- Google Gemini API access.

### Step 1 — Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Dr-Scribble
```

### Step 2 — Install Dependencies

```bash
npm install
```

### Step 3 — Configure Environment Variables

Create a local environment file.

**Windows:**

```powershell
copy .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

Configure:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
```

The Supabase backend must be configured with the required Edge Functions.

The Gemini API key must be configured exclusively in Supabase Edge Function Secrets.

### Step 4 — Typecheck

```bash
npx @expo/agent-cli typecheck
```

### Step 5 — Lint

```bash
npx @expo/agent-cli lint
```

### Step 6 — Start Development

```bash
npx expo start
```

### Step 7 — Build Android Release APK

Configure release signing properties securely.

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon
```

# 🔐 11. Security & Privacy

Dr-Scribble follows security-conscious development practices.

- Gemini API keys are stored exclusively in Supabase Edge Function Secrets.
- AI backend functions validate Supabase user Bearer JWTs.
- Per-user rate limits are enforced by the backend.
- SOS passcodes use PBKDF2-SHA256 with unique salts.
- Real SMS sending is gated behind explicit safety settings and Android permission.
- User-scoped local data persistence is implemented.
- `.env` files are excluded from version control.
- Release keystores are excluded from version control.
- Service-role credentials are never embedded in frontend or Kotlin source code.

# 🌟 12. Expected Benefits

### Improved Prescription Understanding

AI-assisted explanations help users understand available prescription information.

### Better Family Healthcare Organization

Patient profiles and chronological medicine history support organized healthcare management.

### Medication Schedule Assistance

Native reminders provide scheduled notifications and adherence tracking.

### Device Thermal Awareness

Thermal monitoring provides awareness of available Android thermal information.

### Personal Safety Assistance

The Hidden SOS system provides an additional discreet emergency assistance mechanism.

### Integrated Technology

The application demonstrates the combination of Artificial Intelligence, React Native, Kotlin, secure backend processing, and native Android APIs.

# 🔮 13. Future Scope

Potential future improvements include:

- Improved prescription handwriting recognition.
- Enhanced medicine interaction awareness.
- Advanced family healthcare analytics.
- Expanded multilingual medicine guidance.
- Additional wearable health integrations.
- Improved reminder workflows.
- Enhanced emergency safety capabilities.

# 🏆 14. KAIRŌS 2027

\<p align="center">
&#x20; \<img src="[https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge](https://img.shields.io/badge/KAIR%C5%8CS-2027-8B5CF6?style=for-the-badge)" />
\</p>

Dr-Scribble is prepared for **KAIRŌS 2027 at Sathyabama Institute of Science and Technology**.

The project demonstrates how Artificial Intelligence, mobile application development, and native Android technology can be combined to address healthcare accessibility, medicine organization, and personal safety challenges.

# ⚠️ 15. Medical Disclaimer

Dr-Scribble is intended for healthcare assistance and educational purposes only.

It does not replace professional medical advice, diagnosis, or treatment.

AI-generated prescription extraction and medicine explanations may contain errors or incomplete information.

Users should verify medicine names, dosage, timing, precautions, and treatment decisions with a qualified healthcare professional.

The Hidden SOS system is an additional safety mechanism and does not guarantee emergency response or SMS delivery.

---

\<p align="center">

## 🩺 Dr-Scribble

### Smarter Healthcare. Safer Living. 💙

*Powered by Artificial Intelligence. Built for People. Designed for a Healthier Tomorrow.*

**KAIRŌS 2027 — Sathyabama Institute of Science and Technology**

\</p>
