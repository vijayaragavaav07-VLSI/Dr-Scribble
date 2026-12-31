export interface ChatVoiceLanguageOption {
  id: string;
  label: string;
  nativeLabel: string;
  sttLocale: string;
  ttsLocale: string;
  promptName: string;
}

export const CHAT_VOICE_LANGUAGES: readonly ChatVoiceLanguageOption[] = [
  {
    id: 'auto',
    label: 'Auto Detect',
    nativeLabel: 'Auto',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    promptName: 'auto',
  },
  {
    id: 'en-IN',
    label: 'English (India)',
    nativeLabel: 'English',
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    promptName: 'English',
  },
  {
    id: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    sttLocale: 'ta-IN',
    ttsLocale: 'ta-IN',
    promptName: 'Tamil',
  },
  {
    id: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    sttLocale: 'hi-IN',
    ttsLocale: 'hi-IN',
    promptName: 'Hindi',
  },
  {
    id: 'te-IN',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    sttLocale: 'te-IN',
    ttsLocale: 'te-IN',
    promptName: 'Telugu',
  },
  {
    id: 'ml-IN',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    sttLocale: 'ml-IN',
    ttsLocale: 'ml-IN',
    promptName: 'Malayalam',
  },
  {
    id: 'kn-IN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    sttLocale: 'kn-IN',
    ttsLocale: 'kn-IN',
    promptName: 'Kannada',
  },
  {
    id: 'bn-IN',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    sttLocale: 'bn-IN',
    ttsLocale: 'bn-IN',
    promptName: 'Bengali',
  },
  {
    id: 'en-US',
    label: 'English (US)',
    nativeLabel: 'US',
    sttLocale: 'en-US',
    ttsLocale: 'en-US',
    promptName: 'English',
  },
  {
    id: 'en-GB',
    label: 'English (UK)',
    nativeLabel: 'UK',
    sttLocale: 'en-GB',
    ttsLocale: 'en-GB',
    promptName: 'English',
  },
];

export const VOICE_SPEED_OPTIONS = [0.85, 1.0, 1.15] as const;

export function getChatVoiceLanguage(id: string): ChatVoiceLanguageOption {
  return (
    CHAT_VOICE_LANGUAGES.find((l) => l.id === id) ?? CHAT_VOICE_LANGUAGES[0]
  );
}

/**
 * Infers a TTS locale from Unicode script ranges when Auto Detect is active.
 */
export function detectTtsLocaleFromText(
  text: string,
  fallbackLocale = 'en-IN'
): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN'; // Tamil
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN'; // Telugu
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN'; // Malayalam
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN'; // Kannada
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN'; // Bengali
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN'; // Devanagari / Hindi
  return fallbackLocale;
}

/**
 * Combines the displayed answer and any safety reminder so spoken output
 * never omits important warnings.
 */
export function buildSpokenMedicineAnswer(
  text: string,
  safetyReminder?: string | null
): string {
  const cleanText = text.trim();
  const cleanReminder = safetyReminder?.trim();
  if (!cleanReminder) return cleanText;
  if (cleanText.toLowerCase().includes(cleanReminder.toLowerCase())) {
    return cleanText;
  }
  return `${cleanText} ${cleanReminder}`;
}
