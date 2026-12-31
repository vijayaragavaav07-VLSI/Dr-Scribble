import assert from 'node:assert/strict';
import test from 'node:test';

import { mapSpeechRecognizerError } from './voice-error-mapper.ts';
import {
  getVoiceLanguageOption,
  VOICE_LANGUAGE_OPTIONS,
} from './voice-phrase-matcher.ts';

test('maps SpeechRecognizer error 13 (language unavailable) with fix & fallback', () => {
  const err = mapSpeechRecognizerError(13, 'ta-IN');
  assert.equal(err.code, 13);
  assert.equal(err.title, 'Language pack unavailable');
  assert.equal(err.canOpenLanguageSettings, true);
  assert.equal(err.canFallbackToEnIn, true);
  assert.equal(err.canRetry, true);
});

test('maps SpeechRecognizer error 12, 9, 7, and 6 cleanly', () => {
  const e12 = mapSpeechRecognizerError(12, 'hi-IN');
  assert.equal(e12.title, 'Language not supported');
  assert.equal(e12.canFallbackToEnIn, true);

  const e9 = mapSpeechRecognizerError(9, 'en-IN');
  assert.equal(e9.requiresPermission, true);

  const e7 = mapSpeechRecognizerError(7, 'en-IN');
  assert.equal(e7.title, 'No matching speech detected');
  assert.equal(e7.canRetry, true);

  const e6 = mapSpeechRecognizerError(6, 'en-IN');
  assert.equal(e6.title, 'No speech input detected');
  assert.equal(e6.canRetry, true);
});

test('does not suggest English (India) fallback when already on en-IN', () => {
  const err = mapSpeechRecognizerError(13, 'en-IN');
  assert.equal(err.canFallbackToEnIn, false);
});

test('all 9 requested languages have sample emergency phrases', () => {
  const expectedCodes = [
    'en-IN',
    'ta-IN',
    'hi-IN',
    'te-IN',
    'ml-IN',
    'kn-IN',
    'bn-IN',
    'en-US',
    'en-GB',
  ];
  assert.equal(VOICE_LANGUAGE_OPTIONS.length, 9);
  for (const code of expectedCodes) {
    const opt = getVoiceLanguageOption(code);
    assert.equal(opt.code, code);
    assert.ok(opt.samplePhrases.length >= 3);
  }
});
