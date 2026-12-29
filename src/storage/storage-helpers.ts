import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Parses a raw JSON string safely, returning `fallback` on empty or malformed data.
 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Fetches multiple AsyncStorage keys in a single native bridge call.
 */
export async function multiGetRaw(
  keys: readonly string[]
): Promise<Record<string, string | null>> {
  const result: Record<string, string | null> = {};
  if (keys.length === 0) return result;

  try {
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) {
      result[k] = v;
    }
  } catch {
    for (const k of keys) {
      result[k] = null;
    }
  }
  return result;
}
