# MediScan AI — System Architecture

## 1. High-Level Structure
MediScan AI uses Expo Router (`src/app/`) with Continuous Native Generation (CNG).

```text
c:\med
├── app.json                    # Expo config (com.mediscan.ai, splash, plugins)
├── src/
│   ├── app/                    # Expo Router screens ONLY
│   │   ├── _layout.tsx         # Root Stack navigator
│   │   ├── (tabs)/             # Visible 5-tab bar: Home, Library, Scan, Tools, Settings
│   │   ├── onboarding/         # First-run onboarding
│   │   ├── auth/               # Sign in / Sign up
│   │   ├── scanner/            # Fullscreen camera, crop, enhancement, multi-page
│   │   ├── medicine/[id].tsx   # Medicine details + EN/TA AI explanation + TTS
│   │   ├── hidden-sos/         # Discreet SOS dashboard (not in tabs)
│   │   └── sos-history/        # SOS event log
│   ├── components/             # Reusable UI components
│   ├── theme/                  # Light/Dark medical palette + SOS navy/red palette
│   ├── hooks/                  # Theme, permissions, scanner, SOS hooks
│   ├── services/               # Orchestration services
│   ├── scanner/                # Image crop, perspective, filters, PDF generation
│   ├── ai/                     # AI client calling Supabase Edge Functions
│   ├── sos/                    # SOS state machine, secret trigger verification, contacts
│   ├── storage/                # SecureStore / AsyncStorage / FileSystem wrappers
│   ├── backend/                # Supabase client & typed queries
│   ├── utils/                  # Formatters, crypto/hashing, validators
│   └── types/                  # Shared TypeScript domain models
├── supabase/
│   ├── migrations/             # PostgreSQL schema + RLS policies
│   └── functions/              # Edge Functions (Gemini AI, SOS alert delivery)
└── docs/                       # Project plan, architecture, permissions, testing
```

## 2. Security & Privacy Boundaries
1. **No Secrets in Client**: Gemini API keys, Supabase `service_role` keys, and SMS/email provider keys live exclusively in Supabase Edge Functions / environment secrets.
2. **Discreet SOS Access**:
   - No SOS entry point exists in `(tabs)` or Home.
   - Secret trigger item and gesture are user-configured in Settings.
   - SOS password is stored using a salted cryptographic hash in SecureStore (never plaintext).
3. **Row Level Security (RLS)**: Every Supabase table enforces `auth.uid() = user_id`. Private prescription scans and SOS media use private buckets with short-lived signed URLs.

## 3. Native Android Strategy (Phase 3)
Because Expo Go does not support custom 24/7 Kotlin foreground services with screen-off accelerometer monitoring, MediScan AI will use an **Expo Development Build** with a local Expo Native Module (`modules/native-sos/` or `expo prebuild` Android Kotlin sources) for:
- `SOSForegroundService` (Kotlin)
- `AccelerometerShakeDetector`
- `BootCompletedReceiver`
- Native bridge to React Native
