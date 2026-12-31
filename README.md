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
# 🩺 MamoriRx AI
### Intelligent Healthcare • AI-Powered Medicine Guidance • Connected Family Care

<p align="center">

**A Smart Healthcare Companion Built for a Safer, More Connected Future**

An Android-first healthcare platform combining Artificial Intelligence, prescription intelligence, multilingual voice interaction, personal health monitoring, medication management, and emergency assistance.

</p>

---

## ✨ Project Overview

**MamoriRx AI** is an AI-powered healthcare and personal safety application designed to make everyday healthcare more accessible, understandable, and connected.

The application brings prescription understanding, medicine information, AI-powered health conversations, medication reminders, family health connectivity, activity monitoring, and emergency assistance together in one integrated Android experience.

Instead of treating healthcare features as separate tools, MamoriRx AI combines them into a connected ecosystem that helps individuals understand their medicines, manage daily health routines, monitor wellness activities, and stay connected with trusted family members.

Built using **React Native, Expo, TypeScript, Android Native Kotlin, Supabase, and Google Gemini AI**, the platform combines cross-platform application development with native Android capabilities and cloud-powered intelligence.

## 🎯 Vision

To build an intelligent, accessible, and connected healthcare companion that simplifies medicine understanding, supports healthier daily routines, and improves personal safety through AI and mobile technology.

---

## 🌟 Core Features

### 1. AI Prescription Scanner

Transform prescription images into understandable digital medicine information.

- Capture prescriptions using the camera.
- Import prescription images from the gallery.
- Crop, rotate, enhance, and process images.
- Support multiple prescription pages.
- OCR-assisted text extraction.
- AI-powered prescription interpretation.
- Structured medicine information extraction.
- Export supported prescription content into PDF or image formats.

### 2. AI Medicine Guide

Understand medicines beyond their names and dosages.

- Medicine purpose and usage information.
- Medicine-related explanations.
- Suggested timing context, where supported by available prescription information.
- Common side effects and precautions.
- Medicine image analysis.
- Follow-up questions through an AI chat interface.
- Context-aware medicine conversations.
- English and Tamil support, alongside configured multilingual responses.

*AI-generated information is intended for educational assistance and does not replace professional medical advice.*

### 3. Floating AI Medicine Chatbox

A globally accessible AI medicine assistant integrated into the application.

- Floating chat interface.
- Ask medicine-related questions.
- Send text messages.
- Capture or upload medicine images.
- Receive AI-generated explanations.
- Maintain conversational context where supported.
- Quick access without navigating away from supported application screens.

### 4. Mamori Voice — Multilingual AI Interaction

Hands-free interaction with the medicine assistant.

- Speech-to-text input.
- Text-to-speech responses.
- Multiple supported languages.
- Language selection and speech-speed controls.
- Voice playback controls.
- Automatic speech playback when Voice Mode is enabled.
- Native Android speech recognition integration.

Configured languages include English, Tamil, Hindi, Telugu, Malayalam, Kannada, Bengali, and additional English locale options.

### 5. Mamori Family Connect

A connected family healthcare experience.

- Account-based family linking.
- Two-way connection between registered users.
- Family-oriented healthcare connectivity.
- Patient-specific health information and prescription history, subject to access permissions.
- Support for connected family care workflows.

### 6. Medication Reminders

Support consistent medicine routines.

- Medication scheduling.
- Reminder notifications.
- Independent reminder sound configuration.
- Daily medication routine management.
- Medication adherence support.
- Reminder management through the application.

### 7. Family Health & Health History

A centralized experience for managing health-related information.

- Patient-specific prescription history.
- Family health information.
- Health-related records and summaries.
- Connected healthcare workflows.

### 8. Health & Activity Monitoring

Integrate supported Android health capabilities.

- Background step tracking.
- Health Connect integration.
- Activity monitoring.
- Android device thermal-status monitoring.
- Persistent background tracking support.

**Note:** Device thermal status is not a measurement of actual body temperature or environmental temperature.

### 9. SOS Emergency Assistance

Personal safety functionality designed for emergency situations.

- Emergency contact management.
- SOS activation workflow.
- Emergency SMS functionality.
- Live location tracking during an active emergency.
- Background location service support.
- Emergency countdown and cancellation.
- Safe Test Mode.
- Shake-based activation.
- Optional experimental fall-detection functionality.

Emergency workflows are designed to operate with the necessary Android permissions and device capabilities.

---

# 🏗️ System Architecture

MamoriRx AI follows a modular, layered architecture that separates the mobile application interface, application logic, native Android capabilities, backend services, database operations, and AI processing.

## High-Level Architecture

```mermaid
flowchart TB
    U["User"]

    subgraph MOBILE["Android Mobile Application"]
        UI["Expo Router + React Native UI"]
        LOGIC["TypeScript Application Logic"]
        VOICE["Mamori Voice"]
        HEALTH["Health & Activity Module"]
        SOS["Native SOS Module"]
        UI --> LOGIC
        LOGIC --> VOICE
        LOGIC --> HEALTH
        LOGIC --> SOS
    end

    subgraph BACKEND["Supabase Backend"]
        AUTH["Supabase Authentication"]
        EDGE["Supabase Edge Functions"]
        DB[("PostgreSQL Database")]
        STORAGE["Supabase Storage"]
        RLS["Row Level Security"]
        EDGE --> DB
        DB --> RLS
    end

    subgraph AI["AI Intelligence Layer"]
        GEMINI["Google Gemini AI"]
        OCR["OCR / Text Extraction"]
        GUIDE["Medicine Guide"]
        GEMINI --> GUIDE
        OCR --> GUIDE
    end

    subgraph ANDROID["Android Native Layer"]
        SPEECH["Speech Recognition"]
        TTS["Text-to-Speech"]
        LOCATION["Background Location"]
        STEPS["Step Counter"]
        NOTIFY["Notifications & SMS"]
    end

    U --> MOBILE
    LOGIC <--> AUTH
    LOGIC <--> EDGE
    LOGIC <--> STORAGE
    EDGE <--> DB
    EDGE <--> AI
    VOICE <--> SPEECH
    VOICE <--> TTS
    SOS <--> LOCATION
    SOS <--> NOTIFY
    HEALTH <--> STEPS
```

## Architecture Layers

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React Native | User interface and screens |
| Navigation | Expo Router | Application navigation |
| Application Logic | TypeScript | Feature logic and state management |
| Native Android | Kotlin | Device-specific capabilities |
| Backend | Supabase | Authentication, APIs and backend services |
| Database | PostgreSQL | Structured healthcare application data |
| Security | Supabase RLS | User-specific data access control |
| AI Processing | Google Gemini | Medicine and prescription intelligence |
| Health Integration | Android Health Connect | Supported health and activity data |

---

## 🔄 Application Data Flow

### 1. Authentication Flow

```mermaid
flowchart TD
    A["Launch Application"] --> B["Authentication Screen"]
    B --> C["Supabase Authentication"]
    C --> D{"Authentication Successful?"}
    D -->|Yes| E["Authorized Application Session"]
    D -->|No| F["Display Authentication Error"]
    E --> G["Load User-Specific Data"]
    G --> H["Home Dashboard"]
```

### 2. AI Prescription Processing

```mermaid
flowchart TD
    A["Capture or Upload Prescription"] --> B["Image Processing"]
    B --> C["Send Request to Backend"]
    C --> D["Supabase Edge Function"]
    D --> E["Authentication & Validation"]
    E --> F["AI Prescription Extraction"]
    F --> G["Structured Medicine Information"]
    G --> H["Return Result to Mobile App"]
    H --> I["Display Medicine Details"]
```

### 3. Medicine Guide Conversation

```mermaid
flowchart TD
    A["User Question or Medicine Image"] --> B["Mobile Application"]
    B --> C["medicine-guide Edge Function"]
    C --> D["Validate User & Request"]
    D --> E["Google Gemini AI"]
    E --> F["Generate Medicine Explanation"]
    F --> G["Return AI Response"]
    G --> H["Display in Medicine Chatbox"]
    H --> I["Optional Voice Playback"]
```

### 4. SOS Emergency Flow

```mermaid
flowchart TD
    A["SOS Activation"] --> B["Emergency Countdown"]
    B --> C{"Cancelled?"}
    C -->|Yes| D["Stop Emergency Activation"]
    C -->|No| E["Activate Emergency Workflow"]
    E --> F["Use Configured Emergency Contacts"]
    E --> G["Location Tracking"]
    F --> H["Emergency SMS Workflow"]
    G --> H
    H --> I["Active Emergency Support"]
```

---

# 🧠 AI Architecture

MamoriRx AI uses Google Gemini through backend-controlled processing.

### AI Processing Responsibilities

- Prescription information extraction.
- Medicine-related explanations.
- Medicine image interpretation.
- Conversational medicine assistance.
- Multilingual response generation.
- Context-aware follow-up conversations.

### AI Integration Flow

```text
React Native Application
          |
          v
Supabase Edge Function
          |
          v
Authentication & Input Validation
          |
          v
Google Gemini AI
          |
          v
Structured AI Response
          |
          v
React Native Application
```

**Security principle:** Privileged AI credentials are maintained on the backend rather than embedded in the mobile application.

---

# 🛠️ Technology Stack

## Mobile Application

| Technology | Purpose |
|---|---|
| React Native | Mobile application development |
| Expo | Application development framework |
| Expo Router | File-based navigation |
| TypeScript | Type-safe application logic |
| Kotlin | Native Android functionality |
| Gradle | Android build system |

## Backend & Cloud Infrastructure

| Technology | Purpose |
|---|---|
| Supabase Auth | User authentication |
| Supabase PostgreSQL | Structured data storage |
| Supabase Edge Functions | Server-side business logic |
| Supabase Storage | Supported file storage |
| Row Level Security | Database access protection |
| Google Gemini AI | AI-powered processing |

## Android Integrations

- Android Speech Recognition.
- Android Text-to-Speech.
- Android Location Services.
- Android Foreground Services.
- Android Notifications.
- Android SMS integration.
- Android Health Connect.
- Native device activity monitoring.

## Development Tools

- Visual Studio Code.
- Android Studio.
- Android SDK.
- Gradle.
- Git and GitHub.
- Antigravity AI development environment.

---

# 🔐 Security Architecture

Security is an important part of MamoriRx AI because the application handles personal healthcare-related information.

### Security Principles

1. **Backend-Controlled Secrets**  
   Privileged API credentials must remain on the server.

2. **Authentication**  
   Supabase Auth manages user authentication and session workflows.

3. **Database Protection**  
   Supabase Row Level Security restricts access according to configured authorization policies.

4. **Edge Function Validation**  
   Backend functions validate requests and enforce the required authentication and authorization rules.

5. **Sensitive Logging Protection**  
   Passwords, tokens, API keys, and sensitive medical information should not be exposed in logs.

6. **Android Permission Management**  
   Camera, location, microphone, SMS, notifications, and health-related permissions are used according to their respective feature requirements.

7. **Secure Configuration**  
   Production credentials must not be committed to public repositories or exposed through frontend bundles.

---

# 📂 Project Structure

The project uses a modular structure to separate screens, application services, reusable components, backend integrations, and native Android modules.

```text
MamoriRx-AI/
│
├── app/
│   ├── Authentication Screens
│   ├── Home Dashboard
│   ├── Prescription Screens
│   ├── Medicine Guide Screens
│   ├── Family Health Screens
│   ├── Reminder Screens
│   ├── SOS Screens
│   └── Application Navigation
│
├── components/
│   ├── FloatingMedicineChatbox.tsx
│   ├── Reusable UI Components
│   └── Feature Components
│
├── modules/
│   └── native-sos/
│       ├── Android Native Implementation
│       ├── Speech Recognition Bridge
│       └── SOS Native Functionality
│
├── services/
│   ├── Authentication Services
│   ├── Prescription Services
│   ├── Medicine Guide Services
│   ├── Voice Services
│   ├── Health Services
│   └── API Integrations
│
├── supabase/
│   └── functions/
│       ├── extract-prescription/
│       └── medicine-guide/
│
├── android/
│   ├── app/
│   ├── gradle/
│   └── Native Android Configuration
│
├── assets/
│   ├── Images
│   ├── Icons
│   ├── Fonts
│   └── Application Assets
│
├── tests/
│   └── Unit Tests
│
├── package.json
├── tsconfig.json
├── app.json
└── README.md
```

*This is a logical architecture overview. Individual filenames and folders may differ in the actual repository.*

---

# 🚀 Getting Started

## Prerequisites

Install the following development tools:

- Node.js
- npm
- Android Studio
- Android SDK
- Java Development Kit compatible with the project's Gradle configuration
- Git
- Supabase project access

## 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

## 2. Enter the Project

```bash
cd med
```

## 3. Install Dependencies

```bash
npm install
```

## 4. Configure Environment Variables

Configure the required application and backend settings using the project's existing environment configuration.

Never commit:

- Gemini API keys.
- Supabase service-role keys.
- Private signing credentials.
- Passwords or access tokens.

Use backend-managed secrets for privileged API credentials.

## 5. Start the Development Server

```bash
npx expo start
```

## 6. Android Development Build

Use the existing Android native project and its configured build process.

```bash
cd android
```

```bash
.\gradlew.bat assembleDebug
```

Return to the project root:

```bash
cd
