import { describe, expect, it } from 'vitest';
import { AES_MODES } from './aes-modes';
import { fromBase64, toBase64 } from './bytes';
import { decryptImage, encryptImage } from './image-package';
import type { AesPackage } from './package-format';
import { sampleImage } from './testing';

const PASSPHRASE = 'correct horse battery staple';

function edit(packageJson: string, change: (container: AesPackage) => void): string {
  const container = JSON.parse(packageJson) as AesPackage;
  change(container);
  return JSON.stringify(container);
}

describe('encrypt → decrypt round trip', () => {
  for (const mode of AES_MODES) {
    it(`${mode}: recovers the exact pixels`, async () => {
      const { pixels, image } = sampleImage();
      const original = pixels.slice();

      const { packageJson, container } = await encryptImage({ pixels, image, mode, passphrase: PASSPHRASE });
      const restored = await decryptImage(packageJson, PASSPHRASE);

      expect(restored.pixels).toEqual(original);
      expect(restored.mode).toBe(mode);
      expect(container.ivB64 === null).toBe(mode === 'ECB');
    });
  }

  it('uses the IV supplied by the caller', async () => {
    const ivB64 = toBase64(new Uint8Array(16).fill(7));
    const { container } = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE, ivB64 });
    expect(container.ivB64).toBe(ivB64);
  });

  it('generates a new key and IV every time', async () => {
    const first = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE });
    const second = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE });
    expect(first.container.ivB64).not.toBe(second.container.ivB64);
    expect(first.container.ciphertextB64).not.toBe(second.container.ciphertextB64);
  });
});

describe('the raw AES key never leaves the package unprotected', () => {
  it('stores only the wrapped key (32-byte key + 16-byte GCM tag)', async () => {
    const { container } = await encryptImage({ ...sampleImage(), mode: 'CTR', passphrase: PASSPHRASE });
    expect(fromBase64(container.keyEnvelope.wrappedKeyB64).byteLength).toBe(48);
  });
});

describe('rejects bad input', () => {
  it('wrong passphrase', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE });
    await expect(decryptImage(packageJson, 'a different passphrase')).rejects.toThrow(/Could not unlock the AES key/);
  });

  it('short passphrase', async () => {
    await expect(encryptImage({ ...sampleImage(), mode: 'ECB', passphrase: 'short' })).rejects.toThrow(/at least 12/);
  });

  it('one flipped ciphertext bit', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(), mode: 'CTR', passphrase: PASSPHRASE });
    const tampered = edit(packageJson, container => {
      const ciphertext = fromBase64(container.ciphertextB64);
      ciphertext[100] ^= 0x01;
      container.ciphertextB64 = toBase64(ciphertext);
    });
    await expect(decryptImage(tampered, PASSPHRASE)).rejects.toThrow(/Integrity check failed/);
  });

  it('a changed IV', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE });
    const tampered = edit(packageJson, container => {
      container.ivB64 = toBase64(new Uint8Array(16));
    });
    await expect(decryptImage(tampered, PASSPHRASE)).rejects.toThrow(/Integrity check failed/);
  });

  it('changed image dimensions', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(64, 48), mode: 'CBC', passphrase: PASSPHRASE });
    const tampered = edit(packageJson, container => {
      container.image.width = 48;
      container.image.height = 64;
    });
    await expect(decryptImage(tampered, PASSPHRASE)).rejects.toThrow(/Integrity check failed/);
  });

  it('a file that is not a package', async () => {
    await expect(decryptImage('not json', PASSPHRASE)).rejects.toThrow(/not an encrypted image or .aes file/);
    await expect(decryptImage('{"format":"other"}', PASSPHRASE)).rejects.toThrow(/Unsupported package/);
  });
});
