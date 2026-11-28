import { describe, expect, it } from 'vitest';
import { AES_MODES, aesDecrypt, aesEncrypt, modeUsesIv } from './aes-modes';
import { randomBytes } from './bytes';
import { hexToBytes, referenceEncrypt } from './testing';

describe('AES modes match OpenSSL', () => {
  // Lengths chosen around the 16-byte block boundary.
  const lengths = [1, 15, 16, 17, 64, 1000];

  for (const mode of AES_MODES) {
    it(`${mode}: same ciphertext as OpenSSL and decrypts back`, () => {
      for (const length of lengths) {
        const key = randomBytes(32);
        const iv = modeUsesIv(mode) ? randomBytes(16) : null;
        const plaintext = randomBytes(length);

        const ciphertext = aesEncrypt(mode, key, iv, plaintext);

        expect(ciphertext).toEqual(referenceEncrypt(mode, key, iv, plaintext));
        expect(aesDecrypt(mode, key, iv, ciphertext)).toEqual(plaintext);
      }
    });
  }

  it('NIST SP 800-38A F.5.5: CTR-AES256 known answer', () => {
    const key = hexToBytes('603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4');
    const counter = hexToBytes('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff');
    const plaintext = hexToBytes('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51');
    const expected = hexToBytes('601ec313775789a5b7a7f504bbf3d228f443e3ca4d62b59aca84e990cacaf5c5');

    expect(aesEncrypt('CTR', key, counter, plaintext)).toEqual(expected);
  });
});

describe('ECB leaks patterns, CBC and CTR do not', () => {
  const key = randomBytes(32);
  const twoIdenticalBlocks = new Uint8Array(32).fill(0xff);
  const firstBlock = (bytes: Uint8Array) => Array.from(bytes.slice(0, 16));
  const secondBlock = (bytes: Uint8Array) => Array.from(bytes.slice(16, 32));

  it('ECB: identical plaintext blocks give identical ciphertext blocks', () => {
    const ciphertext = aesEncrypt('ECB', key, null, twoIdenticalBlocks);
    expect(firstBlock(ciphertext)).toEqual(secondBlock(ciphertext));
  });

  it('CBC and CTR: identical plaintext blocks give different ciphertext blocks', () => {
    for (const mode of ['CBC', 'CTR'] as const) {
      const ciphertext = aesEncrypt(mode, key, randomBytes(16), twoIdenticalBlocks);
      expect(firstBlock(ciphertext)).not.toEqual(secondBlock(ciphertext));
    }
  });
});

describe('IV validation', () => {
  it('rejects a missing or wrongly sized IV for CBC and CTR', () => {
    const key = randomBytes(32);
    const data = randomBytes(32);
    expect(() => aesEncrypt('CBC', key, null, data)).toThrow(/16-byte IV/);
    expect(() => aesEncrypt('CTR', key, randomBytes(8), data)).toThrow(/16-byte initial counter/);
  });
});
