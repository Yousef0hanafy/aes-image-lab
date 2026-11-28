import { describe, expect, it } from 'vitest';
import { AES_MODES } from './aes-modes';
import { fromBase64, randomBytes } from './bytes';
import { packageToPng, pngToPackage } from './cipher-image';
import { decryptImage, encryptImage } from './image-package';
import { decodePng, encodePng } from './png';
import { sampleImage } from './testing';

const PASSPHRASE = 'correct horse battery staple';

describe('PNG reader and writer', () => {
  it('round-trips random pixels and text exactly', async () => {
    const image = { width: 37, height: 11, rgb: randomBytes(37 * 11 * 3), text: { note: 'hello' } };
    expect(await decodePng(await encodePng(image))).toEqual(image);
  });

  it('rejects a file that is not a PNG', async () => {
    await expect(decodePng(randomBytes(64))).rejects.toThrow(/Not a PNG/);
  });
});

describe('encrypted image as a PNG', () => {
  for (const mode of AES_MODES) {
    it(`${mode}: the PNG decrypts back to the exact pixels`, async () => {
      const { pixels, image } = sampleImage();
      const { packageJson } = await encryptImage({ pixels, image, mode, passphrase: PASSPHRASE });

      const png = await packageToPng(packageJson);
      const restored = await decryptImage(await pngToPackage(png), PASSPHRASE);

      expect(restored.pixels).toEqual(pixels);
    });
  }

  it('the PNG pixels are the ciphertext itself', async () => {
    const { packageJson, container } = await encryptImage({ ...sampleImage(), mode: 'CTR', passphrase: PASSPHRASE });
    const png = await decodePng(await packageToPng(packageJson));
    expect(png.rgb).toEqual(fromBase64(container.ciphertextB64));
  });

  it('a changed pixel is rejected by the HMAC', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: PASSPHRASE });
    const png = await decodePng(await packageToPng(packageJson));
    png.rgb[300] ^= 0x01;

    const tampered = await pngToPackage(await encodePng(png));
    await expect(decryptImage(tampered, PASSPHRASE)).rejects.toThrow(/Integrity check failed/);
  });

  it('an ordinary PNG is refused with a clear message', async () => {
    const ordinary = await encodePng({ width: 2, height: 2, rgb: new Uint8Array(12), text: {} });
    await expect(pngToPackage(ordinary)).rejects.toThrow(/not an encrypted image/);
  });
});
