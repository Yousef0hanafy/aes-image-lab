import { AES_KEY_BYTES } from './aes-modes';
import { fromBase64, randomBytes, toArrayBuffer, toBase64, utf8 } from './bytes';

/**
 * Key envelope: the random AES-256 image key is never stored in the clear.
 *
 *   passphrase --PBKDF2-HMAC-SHA256 (600k iterations, random salt)--> wrapping key
 *   image key  --AES-256-GCM (random nonce, fixed AAD)-------------> wrappedKey
 *
 * A wrong passphrase fails the GCM tag check, so it is detected before any
 * image data is touched.
 */

export const KEY_WRAP_SCHEME = 'PBKDF2-HMAC-SHA256+A256GCM';
export const KEY_WRAP_AAD = 'SCE422E-KEY-WRAP-v1';
export const PBKDF2_ITERATIONS = 600_000;

export const MIN_PASSPHRASE_LENGTH = 12;
export const MAX_PASSPHRASE_LENGTH = 256;

const SALT_BYTES = 16;
const GCM_NONCE_BYTES = 12;
const GCM_TAG_BITS = 128;

export interface KeyEnvelope {
  scheme: typeof KEY_WRAP_SCHEME;
  iterations: number;
  saltB64: string;
  nonceB64: string;
  aad: typeof KEY_WRAP_AAD;
  wrappedKeyB64: string;
}

export function assertValidPassphrase(passphrase: string): void {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`Use a passphrase of at least ${MIN_PASSPHRASE_LENGTH} characters to protect the AES key.`);
  }
  if (passphrase.length > MAX_PASSPHRASE_LENGTH) {
    throw new Error(`Passphrase is too long (maximum ${MAX_PASSPHRASE_LENGTH} characters).`);
  }
}

export async function wrapDataKey(dataKey: Uint8Array, passphrase: string): Promise<KeyEnvelope> {
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(GCM_NONCE_BYTES);
  const wrappingKey = await deriveWrappingKey(passphrase, salt, 'encrypt');
  const wrapped = await crypto.subtle.encrypt(gcmParams(nonce), wrappingKey, toArrayBuffer(dataKey));
  return {
    scheme: KEY_WRAP_SCHEME,
    iterations: PBKDF2_ITERATIONS,
    saltB64: toBase64(salt),
    nonceB64: toBase64(nonce),
    aad: KEY_WRAP_AAD,
    wrappedKeyB64: toBase64(new Uint8Array(wrapped))
  };
}

export async function unwrapDataKey(envelope: KeyEnvelope, passphrase: string): Promise<Uint8Array> {
  try {
    const salt = fromBase64(envelope.saltB64);
    const nonce = fromBase64(envelope.nonceB64);
    if (salt.byteLength !== SALT_BYTES || nonce.byteLength !== GCM_NONCE_BYTES) {
      throw new Error('Invalid key envelope parameters.');
    }
    const wrappingKey = await deriveWrappingKey(passphrase, salt, 'decrypt');
    const raw = await crypto.subtle.decrypt(
      gcmParams(nonce),
      wrappingKey,
      toArrayBuffer(fromBase64(envelope.wrappedKeyB64))
    );
    const dataKey = new Uint8Array(raw);
    if (dataKey.byteLength !== AES_KEY_BYTES) throw new Error('Unwrapped key is not AES-256.');
    return dataKey;
  } catch {
    // One message for every failure: do not tell an attacker which step failed.
    throw new Error('Could not unlock the AES key. Check the package passphrase.');
  }
}

function gcmParams(nonce: Uint8Array): AesGcmParams {
  return {
    name: 'AES-GCM',
    iv: toArrayBuffer(nonce),
    additionalData: toArrayBuffer(utf8(KEY_WRAP_AAD)),
    tagLength: GCM_TAG_BITS
  };
}

async function deriveWrappingKey(
  passphrase: string,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', toArrayBuffer(utf8(passphrase)), 'PBKDF2', false, [
    'deriveKey'
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}
