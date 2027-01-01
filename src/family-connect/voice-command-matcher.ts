function normalizeSpeechText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type MamoriVoiceIntent =
  | 'emergency_sos'
  | 'send_location'
  | 'send_family_message'
  | 'none';

export interface MamoriVoiceCommandMatch {
  matched: boolean;
  intent: MamoriVoiceIntent;
  matchedPhrase: string | null;
  transcript: string;
}

const EMERGENCY_PHRASES = [
  'i am not feeling well',
  'not feeling well',
  'i need help',
  'please come quickly',
  'come quickly',
  'i fell down',
  'fell down',
  'emergency',
  'help me',
  'mamorirx sos',
  'mamori rx sos',
  // Tamil
  'உதவி தேவை',
  'நலமாக இல்லை',
  'சீக்கிரம் வாருங்கள்',
  'நான் விழுந்துவிட்டேன்',
  // Telugu
  'సహాయం కావాలి',
  'నాకు బాగోలేదు',
  'త్వరగా రండి',
  'నేను పడిపోయాను',
] as const;

const LOCATION_PHRASES = [
  'send my location',
  'share my location',
  'என் இருப்பிடத்தை அனுப்பு',
  'నా లొకేషన్ పంపండి',
] as const;

const MESSAGE_PHRASES = [
  'mamori send a message to my family',
  'send a message to my family',
  'send message to family',
  'குடும்பத்திற்கு செய்தி அனுப்பு',
  'కుటుంబానికి సందేశం పంపండి',
] as const;

function containsPhrase(normalizedTranscript: string, phrase: string): boolean {
  const normPhrase = normalizeSpeechText(phrase);
  if (!normPhrase) return false;
  if (normalizedTranscript === normPhrase) return true;
  return ` ${normalizedTranscript} `.includes(` ${normPhrase} `);
}

/**
 * Classifies spoken transcripts into Mamori Voice intents across English, Tamil, and Telugu.
 */
export function matchMamoriVoiceCommand(transcript: string): MamoriVoiceCommandMatch {
  const normalized = normalizeSpeechText(transcript);
  if (!normalized) {
    return { matched: false, intent: 'none', matchedPhrase: null, transcript };
  }

  for (const phrase of EMERGENCY_PHRASES) {
    if (containsPhrase(normalized, phrase)) {
      return {
        matched: true,
        intent: 'emergency_sos',
        matchedPhrase: phrase,
        transcript,
      };
    }
  }

  for (const phrase of LOCATION_PHRASES) {
    if (containsPhrase(normalized, phrase)) {
      return {
        matched: true,
        intent: 'send_location',
        matchedPhrase: phrase,
        transcript,
      };
    }
  }

  for (const phrase of MESSAGE_PHRASES) {
    if (containsPhrase(normalized, phrase)) {
      return {
        matched: true,
        intent: 'send_family_message',
        matchedPhrase: phrase,
        transcript,
      };
    }
  }

  return { matched: false, intent: 'none', matchedPhrase: null, transcript };
}
