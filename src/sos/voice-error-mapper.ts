export interface FriendlyVoiceError {
  code: number;
  title: string;
  message: string;
  suggestedFix: string;
  canRetry: boolean;
  canOpenLanguageSettings: boolean;
  canFallbackToEnIn: boolean;
  requiresPermission: boolean;
}

/**
 * Maps Android SpeechRecognizer error codes into clear, actionable guidance
 * for normal users instead of showing raw numeric codes.
 */
export function mapSpeechRecognizerError(
  errorCode: number,
  languageCode = 'en-IN'
): FriendlyVoiceError {
  const isAlreadyEnIn = languageCode === 'en-IN';

  switch (errorCode) {
    case 13: // ERROR_LANGUAGE_UNAVAILABLE
      return {
        code: 13,
        title: 'Language pack unavailable',
        message:
          'This language is supported by Android, but its speech pack is currently unavailable on your device.',
        suggestedFix:
          'Download the offline language pack in Android Voice Input settings, check your internet connection, or switch to English (India).',
        canRetry: true,
        canOpenLanguageSettings: true,
        canFallbackToEnIn: !isAlreadyEnIn,
        requiresPermission: false,
      };
    case 12: // ERROR_LANGUAGE_NOT_SUPPORTED
      return {
        code: 12,
        title: 'Language not supported',
        message:
          'The selected language is not supported by the installed speech recognition service on this phone.',
        suggestedFix:
          'Install Google Speech Services language support or switch to English (India).',
        canRetry: false,
        canOpenLanguageSettings: true,
        canFallbackToEnIn: !isAlreadyEnIn,
        requiresPermission: false,
      };
    case 9: // ERROR_INSUFFICIENT_PERMISSIONS
      return {
        code: 9,
        title: 'Microphone permission required',
        message:
          'MamoriRx AI does not have permission to access your microphone.',
        suggestedFix:
          'Allow Microphone permission when prompted, or enable Microphone in Android App Settings.',
        canRetry: true,
        canOpenLanguageSettings: false,
        canFallbackToEnIn: false,
        requiresPermission: true,
      };
    case 7: // ERROR_NO_MATCH
      return {
        code: 7,
        title: 'No matching speech detected',
        message:
          'Android could not recognize clear words from the audio.',
        suggestedFix:
          'Speak clearly closer to the microphone in a quiet spot and try again.',
        canRetry: true,
        canOpenLanguageSettings: false,
        canFallbackToEnIn: false,
        requiresPermission: false,
      };
    case 6: // ERROR_SPEECH_TIMEOUT
      return {
        code: 6,
        title: 'No speech input detected',
        message:
          'Listening timed out before any voice was heard.',
        suggestedFix:
          'Tap "Test My Voice" and begin speaking right away.',
        canRetry: true,
        canOpenLanguageSettings: false,
        canFallbackToEnIn: false,
        requiresPermission: false,
      };
    default:
      return {
        code: errorCode,
        title: 'Speech recognition issue',
        message:
          'Android speech recognition could not complete right now.',
        suggestedFix:
          'Ensure Google/Samsung speech services are enabled, check your microphone, and try again.',
        canRetry: true,
        canOpenLanguageSettings: false,
        canFallbackToEnIn: !isAlreadyEnIn,
        requiresPermission: false,
      };
  }
}
