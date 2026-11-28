import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AES_MODES } from './aes-modes';
import { toBase64 } from './bytes';
import { packageToPng } from './cipher-image';
import { encryptImage } from './image-package';
import { hexToBytes, sampleImage } from './testing';

/**
 * Cross-tool proof: packages written by THIS application's code are decrypted
 * by the independent Python receiver (`cryptography` library, no shared code).
 * Skipped automatically when Python or its two libraries are not installed.
 */

const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
const RECEIVER = resolve('public/interop/decrypt_aes_image.py');
const PASSPHRASE = 'SCE422e-Interop-Test-2026';

const pythonReady = spawnSync(PYTHON, ['-c', 'import cryptography, PIL']).status === 0;

/** Asks Python to decrypt the package and return the recovered RGB bytes. */
function decryptWithPython(packageFile: string | Uint8Array): Uint8Array {
  const folder = mkdtempSync(join(tmpdir(), 'aes-interop-'));
  const packagePath = join(folder, typeof packageFile === 'string' ? 'image.aes' : 'image.png');
  const pngPath = join(folder, 'recovered.png');
  const rgbPath = join(folder, 'recovered.rgb');
  writeFileSync(packagePath, packageFile);

  execFileSync(PYTHON, [RECEIVER, packagePath, '--password', PASSPHRASE, '--output', pngPath]);
  execFileSync(PYTHON, [
    '-c',
    'import sys; from PIL import Image; open(sys.argv[2], "wb").write(Image.open(sys.argv[1]).convert("RGB").tobytes())',
    pngPath,
    rgbPath
  ]);
  return new Uint8Array(readFileSync(rgbPath));
}

describe.skipIf(!pythonReady)('Angular app → Python receiver', () => {
  for (const mode of AES_MODES) {
    it(`${mode}: Python recovers the exact pixels`, async () => {
      const { pixels, image } = sampleImage();
      const { packageJson } = await encryptImage({ pixels, image, mode, passphrase: PASSPHRASE });

      expect(decryptWithPython(packageJson)).toEqual(pixels);
    });
  }

  for (const mode of AES_MODES) {
    it(`${mode}: Python decrypts the encrypted PNG`, async () => {
      const { pixels, image } = sampleImage();
      const { packageJson } = await encryptImage({ pixels, image, mode, passphrase: PASSPHRASE });

      expect(decryptWithPython(await packageToPng(packageJson))).toEqual(pixels);
    });
  }

  it('CTR: still compatible when the initial counter overflows its low 32 bits', async () => {
    const { pixels, image } = sampleImage();
    const ivB64 = toBase64(hexToBytes('000102030405060708090a0bfffffff0'));
    const { packageJson } = await encryptImage({ pixels, image, mode: 'CTR', passphrase: PASSPHRASE, ivB64 });

    expect(decryptWithPython(packageJson)).toEqual(pixels);
  });

  it('Python refuses a wrong passphrase', async () => {
    const { packageJson } = await encryptImage({ ...sampleImage(), mode: 'CBC', passphrase: 'another passphrase 123' });
    expect(() => decryptWithPython(packageJson)).toThrow();
  });
});
