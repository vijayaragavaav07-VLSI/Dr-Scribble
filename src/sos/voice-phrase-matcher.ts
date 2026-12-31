export const VOICE_PRESET_PHRASES = [
  'CareShield SOS',
  'Help me',
  'Emergency',
  'I need help',
] as const;

export interface VoiceLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  defaultPhrase: string;
  samplePhrases: readonly string[];
}

export const VOICE_LANGUAGE_OPTIONS: readonly VoiceLanguageOption[] = [
  {
    code: 'en-IN',
    label: 'English (India)',
    nativeLabel: 'English (India)',
    defaultPhrase: 'CareShield SOS',
    samplePhrases: ['CareShield SOS', 'Help me', 'Emergency', 'I need help'],
  },
  {
    code: 'ta-IN',
    label: 'Tamil (India)',
    nativeLabel: 'தமிழ் (இந்தியா)',
    defaultPhrase: 'உதவி தேவை',
    samplePhrases: ['உதவி தேவை', 'அவசரம்', 'காப்பாற்றுங்கள்', 'CareShield SOS'],
  },
  {
    code: 'hi-IN',
    label: 'Hindi (India)',
    nativeLabel: 'हिन्दी (भारत)',
    defaultPhrase: 'मदद करो',
    samplePhrases: ['मदद करो', 'आपातकाल', 'बचाओ', 'CareShield SOS'],
  },
  {
    code: 'te-IN',
    label: 'Telugu (India)',
    nativeLabel: 'తెలుగు (భారతదేశం)',
    defaultPhrase: 'సహాయం చేయండి',
    samplePhrases: ['సహాయం చేయండి', 'అత్యవసరం', 'రక్షించండి', 'CareShield SOS'],
  },
  {
    code: 'ml-IN',
    label: 'Malayalam (India)',
    nativeLabel: 'മലയാളം (ഇന്ത്യ)',
    defaultPhrase: 'സഹായിക്കൂ',
    samplePhrases: ['സഹായിക്കൂ', 'അടിയന്തിരം', 'രക്ഷിക്കൂ', 'CareShield SOS'],
  },
  {
    code: 'kn-IN',
    label: 'Kannada (India)',
    nativeLabel: 'ಕನ್ನಡ (ಭಾರತ)',
    defaultPhrase: 'ಸಹಾಯ ಮಾಡಿ',
    samplePhrases: ['ಸಹಾಯ ಮಾಡಿ', 'ತುರ್ತು', 'ರಕ್ಷಿಸಿ', 'CareShield SOS'],
  },
  {
    code: 'bn-IN',
    label: 'Bengali (India)',
    nativeLabel: 'বাংলা (ভারত)',
    defaultPhrase: 'সাহায্য করুন',
    samplePhrases: ['সাহায্য করুন', 'জরুরি', 'বাঁচান', 'CareShield SOS'],
  },
  {
    code: 'en-US',
    label: 'English (US)',
    nativeLabel: 'English (US)',
    defaultPhrase: 'CareShield SOS',
    samplePhrases: ['CareShield SOS', 'Help me', 'Emergency', 'I need help'],
  },
  {
    code: 'en-GB',
    label: 'English (UK)',
    nativeLabel: 'English (UK)',
    defaultPhrase: 'CareShield SOS',
    samplePhrases: ['CareShield SOS', 'Help me', 'Emergency', 'I need help'],
  },
];

export function getVoiceLanguageOption(code: string): VoiceLanguageOption {
  return (
    VOICE_LANGUAGE_OPTIONS.find((l) => l.code === code) ??
    VOICE_LANGUAGE_OPTIONS[0]
  );
}

export function normalizeSpeechText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches a configured emergency phrase against a speech recognition transcript
 * using word boundaries and utterance-length limits to prevent false alarms in
 * unrelated conversations.
 */
export function matchesEmergencyPhrase(
  transcript: string,
  configuredPhrase: string
): boolean {
  const spoken = normalizeSpeechText(transcript);
  const target = normalizeSpeechText(configuredPhrase);
  if (!spoken || !target) return false;

  const candidates = [target];
  if (target === 'careshield sos') {
    candidates.push('care shield sos', 'careshield s o s');
  }

  const spokenWords = spoken.split(' ').filter(Boolean);
  if (spokenWords.length === 0) return false;

  for (const candidate of candidates) {
    const targetWords = candidate.split(' ').filter(Boolean);
    if (targetWords.length === 0) continue;

    if (targetWords.length === 1) {
      if (spokenWords.length <= 3 && spokenWords.includes(targetWords[0])) {
        return true;
      }
    } else if (spokenWords.length <= 8) {
      const paddedSpoken = ` ${spoken} `;
      const paddedTarget = ` ${candidate} `;
      if (paddedSpoken.includes(paddedTarget)) {
        return true;
      }
    }
  }
  return false;
}
