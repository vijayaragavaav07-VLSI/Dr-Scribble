/**
 * Public Supabase client configuration for CareShield AI.
 * Only reads EXPO_PUBLIC_* variables (Project URL and Publishable/Anon key).
 * Never store service_role keys, secret keys, or GEMINI_API_KEY here.
 */

export interface PublicSupabaseConfig {
  url: string;
  publishableKey: string;
  isConfigured: boolean;
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
  const publishableKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const validHttpsUrl = /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/.*)?$/i.test(url);

  return {
    url,
    publishableKey,
    isConfigured: validHttpsUrl && publishableKey.length > 0,
  };
}
