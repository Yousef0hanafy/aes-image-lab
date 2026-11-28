import { describe, expect, it } from 'vitest';
import { aesEncrypt } from './aes-modes';
import { randomBytes } from './bytes';
import { incrementCounter } from './ctr-mode';
import { hexToBytes, referenceEncrypt } from './testing';

describe('128-bit big-endian counter', () => {
  it('increments the lowest word', () => {
    const counter = [0, 0, 0, 1];
    incrementCounter(counter);
    expect(counter).toEqual([0, 0, 0, 2]);
  });

  it('carries into the next word when the low 32 bits overflow', () => {
    const counter = [0, 0, 7, 0xffffffff | 0];
    incrementCounter(counter);
    expect(counter).toEqual([0, 0, 8, 0]);
  });

  it('wraps to zero only after all 128 bits overflow', () => {
    const counter = [-1, -1, -1, -1];
    incrementCounter(counter);
    expect(counter).toEqual([0, 0, 0, 0]);
  });
});

describe('CTR stays compatible with OpenSSL across counter overflow', () => {
  // The stock CryptoJS CTR mode fails every case below except the first.
  const startingCounters = {
    'no overflow': '000102030405060708090a0b00000001',
    'low 32 bits overflow': '000102030405060708090a0bffffffff',
    'low 64 bits overflow': '0001020304050607ffffffffffffffff',
    'all 128 bits overflow': 'ffffffffffffffffffffffffffffffff'
  };

  for (const [name, counterHex] of Object.entries(startingCounters)) {
    it(name, () => {
      const key = randomBytes(32);
      const counter = hexToBytes(counterHex);
      const plaintext = randomBytes(80); // five blocks, so the counter is incremented past the edge

      expect(aesEncrypt('CTR', key, counter, plaintext)).toEqual(referenceEncrypt('CTR', key, counter, plaintext));
    });
  }
});
