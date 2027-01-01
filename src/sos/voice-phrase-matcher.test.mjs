import assert from 'node:assert/strict';
import test from 'node:test';

import {
  matchesEmergencyPhrase,
  normalizeSpeechText,
} from './voice-phrase-matcher.ts';

test('normalizeSpeechText handles capitalization and punctuation', () => {
  assert.equal(
    normalizeSpeechText('  MamoriRx, S.O.S!! '),
    'mamorirx s o s'
  );
});

test('matches default phrase MamoriRx SOS and speech-split variant Mamori Rx SOS', () => {
  assert.equal(matchesEmergencyPhrase('MamoriRx SOS', 'MamoriRx SOS'), true);
  assert.equal(matchesEmergencyPhrase('mamorirx sos!', 'MamoriRx SOS'), true);
  assert.equal(matchesEmergencyPhrase('Mamori Rx SOS', 'MamoriRx SOS'), true);
  assert.equal(matchesEmergencyPhrase('please MamoriRx SOS now', 'MamoriRx SOS'), true);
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
  assert.equal(matchesEmergencyPhrase('hello how are you', 'MamoriRx SOS'), false);
});

test('matches single-word phrase Emergency only on concise direct utterances', () => {
  assert.equal(matchesEmergencyPhrase('Emergency!', 'Emergency'), true);
  assert.equal(matchesEmergencyPhrase('SOS emergency please', 'Emergency'), true);
});
