import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeBackendError } from './ai-utils.ts';

test('sanitizeBackendError redacts Gemini API keys, Bearer JWTs, and Supabase tokens', () => {
  const input =
    'Upstream failed with key AIzaSyD_1234567890abcdef and header Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc_123 plus sb_secret_xyz987 and sbp_abc12345';
  const out = sanitizeBackendError(input, 300);

  assert.equal(out.includes('AIza'), false);
  assert.equal(out.includes('eyJhbGci'), false);
  assert.equal(out.includes('sb_secret'), false);
  assert.equal(out.includes('sbp_abc'), false);
  assert.equal(out.includes('[REDACTED]'), true);
});

test('sanitizeBackendError trims and enforces maxLen', () => {
  const out = sanitizeBackendError('   hello world   ', 5);
  assert.equal(out, 'hello');
});
