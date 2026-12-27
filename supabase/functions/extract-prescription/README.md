# CareShield AI — `extract-prescription` Edge Function

Securely analyzes prescription images with Google Gemini without storing the API key in the mobile app.

## Setup Instructions

1. **Get a Free-Tier Google Gemini API Key**
   - Visit https://aistudio.google.com/apikey
   - Sign in with your Google account and click **Create API Key**.
   - Copy the key (never paste it into React Native code or `.env` files shipped to the app).

2. **Deploy to Supabase**
   ```bash
   supabase login
   supabase link --project-ref <YOUR_PROJECT_REF>
   supabase secrets set GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
   supabase functions deploy extract-prescription
   ```

3. **Configure Mobile App Public Env**
   Add your **public** Supabase URL and anon key to `.env` (see `.env.example`):
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
   ```
   Rebuild the APK after updating `.env`.
