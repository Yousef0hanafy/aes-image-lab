import { AES_BLOCK_BYTES, AES_KEY_BYTES, AesMode, aesDecrypt, aesEncrypt, modeUsesIv, paddingFor } from './aes-modes';
import { fromBase64, randomBytes, sha256Hex, toBase64 } from './bytes';
import { assertValidPassphrase, unwrapDataKey, wrapDataKey } from './key-envelope';
import { signPackage, verifyPackage } from './package-auth';
import {
  AUTH_SCHEME,
  AesPackage,
  COUNTER_FORMAT,
  ImageMetadata,
  PACKAGE_ALGORITHM,
  PACKAGE_FORMAT,
  PACKAGE_VERSION,
  RGB_CHANNELS,
  UnsignedAesPackage,
  buildMacInput,
  parsePackage
} from './package-format';

/** What the caller knows about the picture before encryption. */
export interface SourceImage {
  name: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface EncryptRequest {
  /** Raw RGB bytes, width × height × 3. */
  pixels: Uint8Array;
  image: SourceImage;
  mode: AesMode;
  passphrase: string;
  /** Optional IV / initial counter chosen in the UI. Random when omitted. */
  ivB64?: string | null;
}

export interface EncryptionResult {
  container: AesPackage;
  /** The text of the `.aes` file. */
  packageJson: string;
  ciphertext: Uint8Array;
}

export interface DecryptionResult {
  pixels: Uint8Array;
  image: ImageMetadata;
  mode: AesMode;
}

/**
 * Encrypts raw RGB pixels and builds the portable `.aes` package.
 *
 *   1. random AES-256 key (fresh for every image)
 *   2. AES-encrypt the pixels in the chosen mode
 *   3. wrap the key with the passphrase (PBKDF2 + AES-GCM)
 *   4. HMAC the header and ciphertext
 */
export async function encryptImage(request: EncryptRequest): Promise<EncryptionResult> {
  const { pixels, image, mode, passphrase } = request;
  assertValidPassphrase(passphrase);
  if (pixels.byteLength !== image.width * image.height * RGB_CHANNELS) {
    throw new Error('Image pixel buffer does not match its width and height.');
  }

  const iv = resolveIv(mode, request.ivB64);
  const dataKey = randomBytes(AES_KEY_BYTES);
  try {
    const ciphertext = aesEncrypt(mode, dataKey, iv, pixels);

    const unsigned: UnsignedAesPackage = {
      format: PACKAGE_FORMAT,
      version: PACKAGE_VERSION,
      algorithm: PACKAGE_ALGORITHM,
      mode,
      padding: paddingFor(mode),
      counterFormat: COUNTER_FORMAT,
      image: {
        ...image,
        channels: RGB_CHANNELS,
        pixelFormat: 'RGB8',
        originalSize: pixels.byteLength,
        sha256: await sha256Hex(pixels)
      },
      ivB64: iv ? toBase64(iv) : null,
      ciphertextB64: toBase64(ciphertext),
      keyEnvelope: await wrapDataKey(dataKey, passphrase)
    };
    const tagB64 = await signPackage(dataKey, buildMacInput(unsigned, ciphertext));
    const container: AesPackage = { ...unsigned, authentication: { scheme: AUTH_SCHEME, tagB64 } };

    return { container, packageJson: JSON.stringify(container, null, 2), ciphertext };
  } finally {
    dataKey.fill(0); // do not leave the raw key in memory longer than needed
  }
}

/** A parsed package with its key unlocked. The caller must wipe `dataKey` when done. */
export interface OpenedPackage {
  container: AesPackage;
  ciphertext: Uint8Array;
  iv: Uint8Array | null;
  dataKey: Uint8Array;
}

/** Parses a `.aes` file and unlocks its AES key with the passphrase. Does not check the HMAC. */
export async function openPackage(packageJson: string, passphrase: string): Promise<OpenedPackage> {
  const container = parsePackage(packageJson);
  assertValidPassphrase(passphrase);
  return {
    container,
    ciphertext: fromBase64(container.ciphertextB64),
    iv: container.ivB64 ? fromBase64(container.ivB64) : null,
    dataKey: await unwrapDataKey(container.keyEnvelope, passphrase)
  };
}

/**
 * Decrypts a `.aes` package. Order matters: unlock the key, verify the HMAC,
 * and only then decrypt. Tampered data is rejected before AES ever runs.
 */
export async function decryptImage(packageJson: string, passphrase: string): Promise<DecryptionResult> {
  const { container, ciphertext, iv, dataKey } = await openPackage(packageJson, passphrase);
  try {
    const authentic = await verifyPackage(
      dataKey,
      buildMacInput(container, ciphertext),
      container.authentication.tagB64
    );
    if (!authentic) {
      throw new Error('Integrity check failed. The package was modified after it was created.');
    }

    const pixels = aesDecrypt(container.mode, dataKey, iv, ciphertext);

    if (pixels.byteLength !== container.image.originalSize) {
      throw new Error('Damaged pixel data: recovered byte length does not match.');
    }
    if ((await sha256Hex(pixels)) !== container.image.sha256) {
      throw new Error('Recovered image digest does not match. Decryption was rejected.');
    }
    return { pixels, image: container.image, mode: container.mode };
  } finally {
    dataKey.fill(0);
  }
}

/** A fresh random IV / counter as Base64, or null for ECB. */
export function generateIvBase64(mode: AesMode): string | null {
  return modeUsesIv(mode) ? toBase64(randomBytes(AES_BLOCK_BYTES)) : null;
}

function resolveIv(mode: AesMode, ivB64: string | null | undefined): Uint8Array | null {
  if (!modeUsesIv(mode)) return null;
  const iv = ivB64 ? fromBase64(ivB64) : randomBytes(AES_BLOCK_BYTES);
  if (iv.byteLength !== AES_BLOCK_BYTES) {
    throw new Error('CBC/CTR requires a 16-byte IV or initial counter value.');
  }
  return iv;
}
