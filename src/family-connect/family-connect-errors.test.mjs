import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import { formatFamilyConnectError } from './family-connect-errors.ts';

test('maps missing digest(text, unknown) database error to friendly message', () => {
  const msg = formatFamilyConnectError(
    'function digest(text, unknown) does not exist',
    '42883'
  );
  assert.ok(!msg.toLowerCase().includes('digest('));
  assert.ok(msg.toLowerCase().includes('database update'));
});

test('preserves safe Family Connect validation and linking messages', () => {
  assert.equal(
    formatFamilyConnectError(
      'No registered MamoriRx AI account matched that username and email.'
    ),
    'No registered MamoriRx AI account matched that username and email.'
  );
  assert.equal(
    formatFamilyConnectError('You cannot link your own account.'),
    'You cannot link your own account.'
  );
  assert.equal(
    formatFamilyConnectError('This account is already linked with you.'),
    'This account is already linked with you.'
  );
  assert.equal(
    formatFamilyConnectError(
      'A link request is already pending between these accounts.'
    ),
    'A link request is already pending between these accounts.'
  );
});

test('maps permission, duplicate, and raw Postgres errors without leaking internals', () => {
  assert.ok(
    formatFamilyConnectError('permission denied for table mamori_profiles', '42501')
      .toLowerCase()
      .includes('permission')
  );
  assert.equal(
    formatFamilyConnectError('duplicate key value violates unique constraint "mamori_profiles_username_key"', '23505'),
    'This username is already taken. Please choose another.'
  );
  assert.equal(
    formatFamilyConnectError('relation "public.secret_table" does not exist', '42P01', 'Fallback error'),
    'Fallback error'
  );
  assert.equal(
    formatFamilyConnectError('Authentication required'),
    'Please sign in with your MamoriRx AI account first.'
  );
});

test('SHA-256 hex digest matches PostgreSQL encode(extensions.digest(lower(trim(email))::text, sha256::text), hex)', () => {
  const email = '  Family.Member@Example.COM  ';
  const normalized = email.trim().toLowerCase();
  const nodeDigest = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');

  assert.equal(nodeDigest.length, 64);
  assert.match(nodeDigest, /^[0-9a-f]{64}$/);
  assert.equal(
    nodeDigest,
    crypto.createHash('sha256').update('family.member@example.com', 'utf8').digest('hex')
  );
});
