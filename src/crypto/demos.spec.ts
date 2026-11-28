import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AES_MODES, aesEncrypt, modeUsesIv } from './aes-modes';
import { randomBytes } from './bytes';
import { encryptForPreview, exportForOpenSsl, tamperWithPackage } from './demos';
import { encryptImage } from './image-package';
import { analyzeBytes } from './stats';
import { sampleImage } from './testing';
import { traceMode } from './trace';

const PASSPHRASE = 'correct horse battery staple';

describe('tamper experiment', () => {
  // One flipped ciphertext bit damages a different amount of the picture in each mode.
  const expectedDamage = { ECB: [1, 16], CBC: [2, 17], CTR: [1, 1] } as const;

  for (const mode of AES_MODES) {
    it(`${mode}: the HMAC rejects the change, and AES alone would not notice`, async () => {
      const { packageJson } = await encryptImage({ ...sampleImage(), mode, passphrase: PASSPHRASE });
      const result = await tamperWithPackage(packageJson, PASSPHRASE);
      const [minimum, maximum] = expectedDamage[mode];

      expect(result.rejectedByHmac).toBe(true);
      expect(result.damagedBytes).toBeGreaterThanOrEqual(minimum);
      expect(result.damagedBytes).toBeLessThanOrEqual(maximum);
      expect(result.firstDamagedByte).toBeGreaterThan(0);
    });
  }
});

describe('statistics', () => {
  const { pixels } = sampleImage(128, 96);

  it('a flat picture has low entropy and many repeated blocks', () => {
    const stats = analyzeBytes(pixels);
    expect(stats.entropyBitsPerByte).toBeLessThan(4);
    expect(stats.repeatedBlockRatio).toBeGreaterThan(0.5);
  });

  it('ECB keeps the repeated blocks, CBC and CTR remove them', () => {
    expect(analyzeBytes(encryptForPreview('ECB', pixels)).repeatedBlockRatio).toBeGreaterThan(0.5);
    for (const mode of ['CBC', 'CTR'] as const) {
      const stats = analyzeBytes(encryptForPreview(mode, pixels));
      expect(stats.repeatedBlockRatio).toBe(0);
      expect(stats.entropyBitsPerByte).toBeGreaterThan(7.9);
    }
  });
});

describe('block trace', () => {
  for (const mode of AES_MODES) {
    it(`${mode}: the traced ciphertext equals the real engine output`, () => {
      const key = randomBytes(32);
      const iv = modeUsesIv(mode) ? randomBytes(16) : null;
      const plaintext = randomBytes(48);

      const traced = traceMode(mode, key, iv, plaintext).flatMap(block => Array.from(block.ciphertext));
      // The real engine appends a padding block in ECB/CBC; compare the first three blocks.
      const real = Array.from(aesEncrypt(mode, key, iv, plaintext).slice(0, 48));

      expect(traced).toEqual(real);
    });
  }
});

const opensslReady = spawnSync('openssl', ['version']).status === 0;

describe.skipIf(!opensslReady)('OpenSSL export', () => {
  for (const mode of AES_MODES) {
    it(`${mode}: the generated openssl command recovers the exact pixels`, async () => {
      const { pixels, image } = sampleImage();
      const { packageJson } = await encryptImage({ pixels, image, mode, passphrase: PASSPHRASE });
      const exported = await exportForOpenSsl(packageJson, PASSPHRASE, 'image.bin');

      const folder = mkdtempSync(join(tmpdir(), 'aes-openssl-'));
      writeFileSync(join(folder, 'image.bin'), exported.ciphertext);
      const [program, ...args] = exported.command.split(' ');
      execFileSync(program, args, { cwd: folder });

      expect(new Uint8Array(readFileSync(join(folder, 'pixels.rgb')))).toEqual(pixels);
    });
  }
});
