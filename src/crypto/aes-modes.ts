import CryptoJS from 'crypto-js';
import { standardCtrMode } from './ctr-mode';

/** The three confidentiality modes required by the course project. */
export type AesMode = 'ECB' | 'CBC' | 'CTR';
export type AesPadding = 'PKCS7' | 'NONE';

export const AES_KEY_BYTES = 32; // AES-256
export const AES_BLOCK_BYTES = 16; // AES block size, also the IV / counter size

export const AES_MODES: readonly AesMode[] = ['ECB', 'CBC', 'CTR'];

/** ECB has no IV. CBC needs an IV and CTR an initial counter, both 16 bytes. */
export function modeUsesIv(mode: AesMode): boolean {
  return mode !== 'ECB';
}

/** ECB and CBC work on whole blocks, so they pad. CTR is a stream: no padding. */
export function paddingFor(mode: AesMode): AesPadding {
  return mode === 'CTR' ? 'NONE' : 'PKCS7';
}

export function aesEncrypt(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, plaintext: Uint8Array): Uint8Array {
  const encrypted = CryptoJS.AES.encrypt(toWordArray(plaintext), toWordArray(key), cipherOptions(mode, iv));
  return fromWordArray(encrypted.ciphertext);
}

export function aesDecrypt(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, ciphertext: Uint8Array): Uint8Array {
  if (mode !== 'CTR' && ciphertext.byteLength % AES_BLOCK_BYTES !== 0) {
    throw new Error('The encrypted payload has an invalid block length.');
  }
  const params = CryptoJS.lib.CipherParams.create({ ciphertext: toWordArray(ciphertext) });
  const decrypted = CryptoJS.AES.decrypt(params, toWordArray(key), cipherOptions(mode, iv));
  return fromWordArray(decrypted);
}

/** One raw AES-256 block operation (16 bytes in, 16 bytes out). Used to explain the modes step by step. */
export function aesEncryptBlock(key: Uint8Array, block: Uint8Array): Uint8Array {
  if (block.byteLength !== AES_BLOCK_BYTES) throw new Error('A single AES block is exactly 16 bytes.');
  const options = { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding };
  return fromWordArray(CryptoJS.AES.encrypt(toWordArray(block), toWordArray(key), options).ciphertext);
}

function cipherOptions(mode: AesMode, iv: Uint8Array | null) {
  assertValidIv(mode, iv);
  switch (mode) {
    case 'ECB':
      return { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };
    case 'CBC':
      return { mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7, iv: toWordArray(iv!) };
    case 'CTR':
      return { mode: standardCtrMode, padding: CryptoJS.pad.NoPadding, iv: toWordArray(iv!) };
  }
}

function assertValidIv(mode: AesMode, iv: Uint8Array | null): void {
  if (!modeUsesIv(mode)) return;
  if (!iv || iv.byteLength !== AES_BLOCK_BYTES) {
    throw new Error(`${mode} requires a 16-byte ${mode === 'CBC' ? 'IV' : 'initial counter'}.`);
  }
}

// CryptoJS stores bytes as big-endian 32-bit words; these two convert both ways.

function toWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = [];
  for (let index = 0; index < bytes.length; index++) {
    words[index >>> 2] = (words[index >>> 2] ?? 0) | (bytes[index] << (24 - (index % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length);
}

function fromWordArray(value: CryptoJS.lib.WordArray): Uint8Array {
  const output = new Uint8Array(value.sigBytes);
  for (let index = 0; index < value.sigBytes; index++) {
    output[index] = (value.words[index >>> 2] >>> (24 - (index % 4) * 8)) & 0xff;
  }
  return output;
}
