import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import * as Crypto from 'expo-crypto';

import { deriveNativePbkdf2Sha256 } from '@/sos/native-sos-bridge';
import type { SecretAccessConfig } from '@/types';

const PBKDF2_ITERATIONS = 50_000;
const PBKDF2_KEY_LEN = 32;
const MAX_PASSWORD_LENGTH = 128;

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function generateSalt(): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(16);
  return bytesToHex(bytes);
}

export async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  // Use native Android SecretKeyFactory when available (sub-5ms vs multi-second JS loop)
  const nativeDerived = await deriveNativePbkdf2Sha256(
    password,
    saltHex,
    iterations
  );
  if (nativeDerived && nativeDerived.length === PBKDF2_KEY_LEN * 2) {
    return nativeDerived;
  }

  const saltBytes = hexToBytes(saltHex);
  const derived = await pbkdf2Async(sha256, password, saltBytes, {
    c: iterations,
    dkLen: PBKDF2_KEY_LEN,
  });
  return bytesToHex(derived);
}

export async function createSecretAccessConfig(
  triggerItemKey: string,
  gestureType: 'double_tap' | 'long_press',
  password: string
): Promise<SecretAccessConfig> {
  if (!password.trim() || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error('Passcode must be non-empty and at most 128 characters.');
  }
  const salt = await generateSalt();
  const passwordHash = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);
  return {
    triggerItemKey,
    gestureType,
    passwordHash,
    passwordSalt: salt,
    kdf: 'pbkdf2-sha256',
    iterations: PBKDF2_ITERATIONS,
  };
}

export async function verifySosPassword(
  inputPassword: string,
  config: SecretAccessConfig
): Promise<boolean> {
  if (
    !inputPassword ||
    inputPassword.length > MAX_PASSWORD_LENGTH ||
    !config.passwordHash ||
    !config.passwordSalt
  ) {
    return false;
  }
  if (config.kdf === 'pbkdf2-sha256') {
    const computed = await derivePasswordHash(
      inputPassword,
      config.passwordSalt,
      config.iterations ?? PBKDF2_ITERATIONS
    );
    return constantTimeEqual(computed, config.passwordHash);
  }
  // Legacy Phase 2 pre-audit SHA-256 fallback for existing stored configs
  const legacyHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${config.passwordSalt}:${inputPassword}`
  );
  return constantTimeEqual(legacyHash, config.passwordHash);
}
