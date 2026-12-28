 <div align="center">

# CareShield AI

### Intelligent Healthcare. Personal Safety. One Connected Experience.

**An AI-powered Android application designed to simplify prescription understanding, medication management, and personal emergency safety.**

<p>
<img src="https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" />
<img src="https://img.shields.io/badge/AI-Google%20Gemini-8E75FF?style=for-the-badge&logo=google&logoColor=white" />
<img src="https://img.shields.io/badge/Backend-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
<img src="https://img.shields.io/badge/Framework-React%20Native-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
</p>

<p>
<em>Built for KAIRŌS 2027 · Sathyabama Institute of Science and Technology</em>
</p>

</div>

---

## ◈ The Vision

Healthcare information should be easier to understand. Medication routines should be easier to manage. Personal safety should be accessible when it matters most.

**CareShield AI** brings these experiences together in a single Android application by combining artificial intelligence, mobile technologies, and secure cloud services.

From understanding a prescription to organizing family medication schedules and activating emergency SOS assistance, CareShield AI is designed around everyday healthcare and personal safety needs.

---

## ◈ Core Experiences

<table>
<tr>
<td width="50%" valign="top">

### ✦ AI Prescription Intelligence

Transform prescription images into structured, understandable medicine information.

- Scan prescriptions using the camera or gallery.
- Process prescription images with AI-powered extraction.
- Use local OCR as a fallback.
- Extract medicine names, dosage information, and relevant details.
- Generate medicine guides with purpose, usage, timing, side effects, and precautions.
- Support English and Tamil explanations.
- Listen to medicine information through text-to-speech.

</td>
<td width="50%" valign="top">

### ✦ AI Medicine Guide

A conversational assistant for medication-related information.

- Ask follow-up questions about medicines.
- Analyze medicine images.
- Get explanations of medicine purpose and usage.
- Understand possible side effects and precautions.
- Access a floating AI chat interface.
- Receive responses through a secure Gemini-powered backend.

*AI-generated medicine information is educational and does not replace professional medical advice.*

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ✦ Family Health Management

Organize medication information for multiple family members.

- Create and manage patient profiles.
- Support Self, Father, Mother, Children, and custom relationships.
- Maintain patient-specific prescription histories.
- Preserve chronological medicine records.
- View healthcare information according to the selected patient.

</td>
<td width="50%" valign="top">

### ✦ Smart Medication Reminders

Build a more organized medication routine.

- Schedule medicine reminders.
- Take, skip, or snooze reminder notifications.
- Use independent reminder tones.
- Track medication adherence.
- Recover scheduled reminders after device reboot.
- Handle time and timezone changes.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ✦ Personal SOS Safety System

A discreet emergency assistance experience.

- Configurable activation gesture.
- Passcode-protected activation.
- Safe Test Mode enabled by default.
- Emergency categories such as Medical, Fire, Robbery, Unsafe, and Unknown.
- Countdown with cancellation.
- Native Android SMS integration.
- SMS sent and delivery status tracking.
- Local SOS history.

</td>
<td width="50%" valign="top">

### ✦ Device Thermal Monitoring

Monitor available Android device thermal information.

- Read Android thermal status.
- Display thermal conditions such as Light, Moderate, Severe, Critical, Emergency, and Shutdown.
- Access battery temperature where supported.
- Present device overheating information through the application interface.

*Device thermal monitoring is not a room or environmental temperature sensor.*

</td>
</tr>
</table>

---

## ◈ System Architecture

CareShield AI combines a native Android experience with cloud-based AI processing.

```mermaid
flowchart TD
    A["CareShield AI Android App"]
    B["React Native + Expo Router"]
    C["Native Android Kotlin Modules"]
    D["Supabase Authentication"]
    E["Supabase Edge Functions"]
    F["Google Gemini AI"]
    G["Supabase Database"]
    H["Android SMS & Alarm APIs"]
    I["Prescription Scanner"]
    J["Medicine Guide & AI Chat"]
    K["Family Health & Reminders"]
    L["Personal SOS Safety"]

    A --> B
    B --> C
    B --> I
    B --> J
    B --> K
    B --> L
    B --> D
    D --> E
    E --> F
    E --> G
    C --> H
```

### How the system works

| Component | Responsibility |
|---|---|
| Android Application | Main user interface and application workflows |
| React Native | Cross-platform UI development using TypeScript |
| Kotlin Native Modules | Native Android functionality such as SMS integration |
| Supabase Auth | User authentication and session management |
| Supabase Edge Functions | Secure server-side AI processing |
| Google Gemini | Prescription extraction and medicine information generation |
| Supabase Database | Persistent cloud data storage |

---

## ◈ Technology Stack

<table>
<tr>
<th>Layer</th>
<th>Technology</th>
</tr>
<tr><td>Mobile Application</td><td>React Native, Expo</td></tr>
<tr><td>Navigation</td><td>Expo Router</td></tr>
<tr><td>Programming Languages</td><td>TypeScript, Kotlin</td></tr>
<tr><td>Artificial Intelligence</td><td>Google Gemini</td></tr>
<tr><td>Backend</td><td>Supabase Edge Functions, Deno</td></tr>
<tr><td>Database</td><td>Supabase PostgreSQL</td></tr>
<tr><td>Authentication</td><td>Supabase Auth</td></tr>
<tr><td>Native Android APIs</td><td>SmsManager, AlarmManager, PowerManager, BatteryManager</td></tr>
<tr><td>Prescription Processing</td><td>AI Extraction, OCR Fallback, Image Processing</td></tr>
</table>

---

## ◈ Security & Privacy

Security is an essential part of CareShield AI's design.

- **Authenticated backend requests:** Supabase Auth sessions and JWT verification are used for protected backend operations.
- **Server-side AI processing:** Gemini API credentials are kept on the backend rather than exposed in the mobile application.
- **Environment configuration:** Sensitive configuration files are excluded from source control.
- **SOS passcode protection:** The SOS passcode uses PBKDF2-SHA256-based password derivation with salts.
- **Rate limiting:** AI backend requests are protected by rate-limiting mechanisms.
- **Controlled emergency activation:** Safe Test Mode and a configurable countdown help reduce accidental SOS activation.

CareShield AI is a healthcare-support and personal-safety application. It does not replace medical professionals, emergency services, or clinical diagnosis.

---

## ◈ Project Structure

```text
CareShield-AI/
│
├── app/
│   ├── index.tsx
│   ├── onboarding/
│   ├── auth/
│   └── ...
│
├── components/
│   ├── AI Medicine Chatbox
│   ├── Prescription Scanner
│   └── ...
│
├── modules/
│   └── native-sos/
│       └── android/
│           └── src/
│
├── supabase/
│   └── functions/
│       ├── extract-prescription/
│       └── medicine-guide/
│
├── assets/
│
├── android/
│
├── .env.example
├── app.json
├── package.json
└── README.md
```

*The structure above is a high-level overview. Exact file names may vary across development stages.*

---

## ◈ Getting Started

### Prerequisites

Ensure the following tools are installed:

- Node.js
- npm
- Android Studio
- Android SDK
- Java Development Kit
- Expo CLI / Expo tooling
- Supabase account

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd <YOUR_PROJECT_DIRECTORY>
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file using `.env.example` as the reference.

Add the required Supabase project URL and publishable key according to the project's environment configuration.

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_key
```

Never place the Supabase `service_role` key or Gemini API key in frontend environment variables.

### 4. Configure Supabase

- Configure Supabase Authentication.
- Set up the required database schema.
- Configure the Edge Functions.
- Add Gemini credentials as server-side secrets.
- Deploy the required Edge Functions using the Supabase CLI or Dashboard.

### 5. Run the application

```bash
npx expo start
```

For Android development:

```bash
npx expo run:android
```

*Native Android modules may require a development build rather than Expo Go.*

---

## ◈ Project Highlights

| Capability | Implementation |
|---|---|
| Prescription understanding | Gemini-powered extraction |
| OCR fallback | Local OCR processing |
| Medicine information | AI-generated structured guide |
| Conversational medicine assistant | Floating AI chatbox |
| Family healthcare | Multiple patient profiles |
| Medication scheduling | Native Android reminders |
| Adherence tracking | Reminder action history |
| SOS emergency messaging | Kotlin and SmsManager |
| SMS status tracking | Sent and delivery callbacks |
| Thermal monitoring | Android thermal and battery APIs |
| Secure AI backend | Supabase Edge Functions |

---

## ◈ Development & Future Scope

CareShield AI is designed to evolve through continued development.

Potential future improvements include:

- Enhanced prescription recognition accuracy.
- More regional language support.
- Improved accessibility.
- More advanced medication adherence analytics.
- Additional family healthcare features.
- Enhanced emergency workflow testing.
- Further UI and interaction refinements.

---

## ◈ About the Project

**CareShield AI** is an Android-first healthcare and personal safety application developed as part of the KAIRŌS 2027 hackathon at Sathyabama Institute of Science and Technology.

The project explores how AI, mobile development, and native Android capabilities can be combined to build meaningful everyday healthcare and safety experiences.

<div align="center">

### Built with intelligence. Designed for care. Developed for safety.

**CareShield AI · KAIRŌS 2027 · Sathyabama**

</div>
