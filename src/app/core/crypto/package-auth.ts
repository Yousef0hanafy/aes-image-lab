import { fromBase64, toArrayBuffer, toBase64, utf8 } from './bytes';

/**
 * Encrypt-then-MAC. ECB, CBC and CTR give confidentiality only: anyone can
 * flip ciphertext bits unnoticed. We therefore authenticate the package with
 * HMAC-SHA256, using a separate key derived from the image key with HKDF so
 * the same key is never used for two purposes.
 */

const HKDF_SALT = utf8('SCE422E-AES-IMAGE-V2');
const HKDF_INFO = utf8('HMAC-SHA256');

export async function signPackage(dataKey: Uint8Array, macInput: Uint8Array): Promise<string> {
  const macKey = await deriveMacKey(dataKey);
  const tag = await crypto.subtle.sign('HMAC', macKey, toArrayBuffer(macInput));
  return toBase64(new Uint8Array(tag));
}

/** Constant-time comparison is done by Web Crypto inside `verify`. */
export async function verifyPackage(dataKey: Uint8Array, macInput: Uint8Array, tagB64: string): Promise<boolean> {
  const macKey = await deriveMacKey(dataKey);
  return crypto.subtle.verify('HMAC', macKey, toArrayBuffer(fromBase64(tagB64)), toArrayBuffer(macInput));
}

async function deriveMacKey(dataKey: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', toArrayBuffer(dataKey), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: toArrayBuffer(HKDF_SALT), info: toArrayBuffer(HKDF_INFO) },
    material,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign', 'verify']
  );
}
