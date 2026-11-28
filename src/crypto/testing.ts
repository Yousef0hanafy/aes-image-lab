import { createCipheriv } from 'node:crypto';
import type { AesMode } from './aes-modes';

/** Test helpers. Node's OpenSSL-backed crypto is the independent reference. */

const OPENSSL_NAME: Record<AesMode, string> = { ECB: 'aes-256-ecb', CBC: 'aes-256-cbc', CTR: 'aes-256-ctr' };

export function referenceEncrypt(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, data: Uint8Array): Uint8Array {
  const cipher = createCipheriv(OPENSSL_NAME[mode], key, iv);
  return new Uint8Array(Buffer.concat([cipher.update(data), cipher.final()]));
}

export function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(Buffer.from(hex, 'hex'));
}

/** Deterministic picture: a white background with a coloured square, like Tux. */
export function sampleImage(width = 64, height = 48) {
  const pixels = new Uint8Array(width * height * 3).fill(255);
  for (let y = 12; y < 36; y++) {
    for (let x = 20; x < 44; x++) {
      pixels.set([30, 90 + x, 200 - y], (y * width + x) * 3);
    }
  }
  return { pixels, image: { name: 'sample.png', mimeType: 'image/png', width, height } };
}
