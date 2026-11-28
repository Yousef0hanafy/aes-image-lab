import * as CryptoJS from 'crypto-js';

/**
 * Standard AES-CTR for CryptoJS.
 *
 * Why this file exists: the CTR mode that ships with CryptoJS only increments
 * the last 32 bits of the counter block and silently wraps. NIST SP 800-38A
 * style implementations (OpenSSL, Python `cryptography`, Web Crypto with
 * length = 128, Java, .NET) treat the whole 16-byte block as one big-endian
 * number and carry into the upper bytes. With a random initial counter the two
 * behaviours disagree as soon as the low 32 bits overflow, and the receiver
 * recovers garbage. This mode carries across all four 32-bit words, so the
 * output is byte-for-byte what every standard tool produces.
 */

const WORDS_PER_BLOCK = 4;

/** Adds one to a 128-bit big-endian counter stored as four 32-bit words. */
export function incrementCounter(counter: number[]): void {
  for (let index = WORDS_PER_BLOCK - 1; index >= 0; index--) {
    counter[index] = (counter[index] + 1) | 0;
    // A word that did not wrap to zero means there is no carry left.
    if (counter[index] !== 0) return;
  }
}

// CryptoJS modes are built with its own prototype-based `extend` helper, which
// the type definitions do not describe. The `any` is confined to this block.
/* eslint-disable @typescript-eslint/no-explicit-any */
const lib = CryptoJS.lib as any;

const StandardCtr = lib.BlockCipherMode.extend();

const Encryptor = StandardCtr.extend({
  processBlock(this: any, words: number[], offset: number): void {
    const cipher = this._cipher;

    // First block: start from the caller's initial counter value.
    if (this._iv) {
      this._counter = this._iv.slice(0);
      this._iv = undefined;
    }

    // keystream = AES(counter)
    const keystream: number[] = this._counter.slice(0);
    cipher.encryptBlock(keystream, 0);
    incrementCounter(this._counter);

    // ciphertext = plaintext XOR keystream (the same operation decrypts).
    for (let index = 0; index < cipher.blockSize; index++) {
      words[offset + index] ^= keystream[index];
    }
  }
});

StandardCtr.Encryptor = Encryptor;
StandardCtr.Decryptor = Encryptor;
/* eslint-enable @typescript-eslint/no-explicit-any */

export const standardCtrMode = StandardCtr as typeof CryptoJS.mode.CTR;
