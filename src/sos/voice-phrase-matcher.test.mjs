import assert from 'node:assert/strict';
import test from 'node:test';

import {
  matchesEmergencyPhrase,
  normalizeSpeechText,
} from './voice-phrase-matcher.ts';

test('normalizeSpeechText handles capitalization and punctuation', () => {
  assert.equal(
    normalizeSpeechText('  CareShield, S.O.S!! '),
    'careshield s o s'
  );
});

test('matches default phrase CareShield SOS and speech-split variant Care Shield SOS', () => {
  assert.equal(matchesEmergencyPhrase('CareShield SOS', 'CareShield SOS'), true);
  assert.equal(matchesEmergencyPhrase('careshield sos!', 'CareShield SOS'), true);
  assert.equal(matchesEmergencyPhrase('Care Shield SOS', 'CareShield SOS'), true);
  assert.equal(matchesEmergencyPhrase('please CareShield SOS now', 'CareShield SOS'), true);
});

test('rejects unrelated conversations and partial-word substrings', () => {
  assert.equal(
    matchesEmergencyPhrase(
      'We were talking about an emergency room movie yesterday with my friends at school',
      'Emergency'
    ),
    false
  );
  assert.equal(
    matchesEmergencyPhrase(
      'I watched a very long discussion about how people help me study for exams every single evening',
      'Help me'
    ),
    false
  );
  assert.equal(matchesEmergencyPhrase('emergencies', 'Emergency'), false);
  assert.equal(matchesEmergencyPhrase('hello how are you', 'CareShield SOS'), false);
});

test('matches single-word phrase Emergency only on concise direct utterances', () => {
  assert.equal(matchesEmergencyPhrase('Emergency!', 'Emergency'), true);
  assert.equal(matchesEmergencyPhrase('SOS emergency please', 'Emergency'), true);
});
