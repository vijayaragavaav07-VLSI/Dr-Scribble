import assert from 'node:assert/strict';
import test from 'node:test';

import { matchMamoriVoiceCommand } from './voice-command-matcher.ts';

test('matchMamoriVoiceCommand detects English emergency phrases', () => {
  assert.equal(matchMamoriVoiceCommand('I am not feeling well').intent, 'emergency_sos');
  assert.equal(matchMamoriVoiceCommand('Please come quickly!').intent, 'emergency_sos');
  assert.equal(matchMamoriVoiceCommand('I fell down in the hallway').intent, 'emergency_sos');
});

test('matchMamoriVoiceCommand detects location and family message intents', () => {
  assert.equal(matchMamoriVoiceCommand('Send my location').intent, 'send_location');
  assert.equal(
    matchMamoriVoiceCommand('Mamori, send a message to my family').intent,
    'send_family_message'
  );
});

test('matchMamoriVoiceCommand detects Tamil and Telugu commands', () => {
  assert.equal(matchMamoriVoiceCommand('உதவி தேவை').intent, 'emergency_sos');
  assert.equal(matchMamoriVoiceCommand('నాకు బాగోలేదు').intent, 'emergency_sos');
});

test('matchMamoriVoiceCommand ignores unrelated conversation', () => {
  const res = matchMamoriVoiceCommand('What time is dinner tonight');
  assert.equal(res.matched, false);
  assert.equal(res.intent, 'none');
});
