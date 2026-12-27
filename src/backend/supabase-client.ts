import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getPublicSupabaseConfig } from '@/backend/supabase-config';

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the singleton Supabase client configured with only the public
 * Project URL and Publishable/Anon key, using AsyncStorage for session persistence.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const { url, publishableKey, isConfigured } = getPublicSupabaseConfig();
  if (!isConfigured) return null;

  cachedClient = createClient(url, publishableKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return cachedClient;
}
