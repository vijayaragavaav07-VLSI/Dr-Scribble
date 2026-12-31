import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSpokenMedicineAnswer,
  CHAT_VOICE_LANGUAGES,
  detectTtsLocaleFromText,
  getChatVoiceLanguage,
} from './voice-chat-config.ts';

test('detectTtsLocaleFromText detects Tamil, Hindi, Telugu, Malayalam, Kannada, and Bengali scripts', () => {
  assert.equal(detectTtsLocaleFromText('இந்த மருந்து காய்ச்சலுக்கு பயன்படுத்தப்படுகிறது.'), 'ta-IN');
  assert.equal(detectTtsLocaleFromText('यह दवा बुखार के लिए है।'), 'hi-IN');
  assert.equal(detectTtsLocaleFromText('ఈ మందు జ్వరం కోసం ఉపయోగిస్తారు.'), 'te-IN');
  assert.equal(detectTtsLocaleFromText('ഈ മരുന്ന് പനിക്ക് ഉപയോഗിക്കുന്നു.'), 'ml-IN');
  assert.equal(detectTtsLocaleFromText('ಈ ಔಷಧಿ ಜ್ವರಕ್ಕೆ ಬಳಸಲಾಗುತ್ತದೆ.'), 'kn-IN');
  assert.equal(detectTtsLocaleFromText('এই ওষুধটি জ্বরের জন্য।'), 'bn-IN');
  assert.equal(detectTtsLocaleFromText('Paracetamol 500mg reduces fever.'), 'en-IN');
});

test('buildSpokenMedicineAnswer preserves safety reminder without duplicating it', () => {
  assert.equal(
    buildSpokenMedicineAnswer('Used for fever.', 'Confirm dose with your doctor.'),
    'Used for fever. Confirm dose with your doctor.'
  );
  assert.equal(
    buildSpokenMedicineAnswer('Used for fever. Confirm dose with your doctor.', 'Confirm dose with your doctor.'),
    'Used for fever. Confirm dose with your doctor.'
  );
});

test('CHAT_VOICE_LANGUAGES includes Auto and requested Indian languages', () => {
  const ids = new Set(CHAT_VOICE_LANGUAGES.map((l) => l.id));
  for (const id of ['auto', 'en-IN', 'ta-IN', 'hi-IN', 'te-IN', 'ml-IN', 'kn-IN', 'bn-IN']) {
    assert.ok(ids.has(id), `Missing language ${id}`);
  }
  assert.equal(getChatVoiceLanguage('unknown').id, 'auto');
});
