import { AES_MODES, AesMode, AesPadding, paddingFor } from './aes-modes';
import { concatBytes, toBase64, utf8 } from './bytes';
import { NOT_A_PACKAGE } from './messages';
import { KEY_WRAP_AAD, KEY_WRAP_SCHEME, KeyEnvelope, PBKDF2_ITERATIONS } from './key-envelope';

/**
 * The `.aes` file: a documented JSON container (see docs/INTEROPERABILITY.md).
 * Everything a receiver needs except the passphrase is inside it.
 */

export const PACKAGE_FORMAT = 'SCE422E-AES-IMAGE';
export const PACKAGE_VERSION = 2;
export const PACKAGE_ALGORITHM = 'AES-256';
export const COUNTER_FORMAT = '128-bit big-endian';
export const AUTH_SCHEME = 'HKDF-SHA256 + HMAC-SHA256';

/** Images are encrypted as raw RGB pixels: 3 bytes per pixel, row by row. */
export const RGB_CHANNELS = 3;

export interface ImageMetadata {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  channels: typeof RGB_CHANNELS;
  pixelFormat: 'RGB8';
  /** Number of RGB bytes before encryption (width × height × 3). */
  originalSize: number;
  /** SHA-256 of the RGB bytes, hex. Lets the receiver prove exact recovery. */
  sha256: string;
}

export interface AesPackage {
  format: typeof PACKAGE_FORMAT;
  version: typeof PACKAGE_VERSION;
  algorithm: typeof PACKAGE_ALGORITHM;
  mode: AesMode;
  padding: AesPadding;
  counterFormat: typeof COUNTER_FORMAT;
  image: ImageMetadata;
  /** Null for ECB; 16-byte IV (CBC) or initial counter (CTR) otherwise. */
  ivB64: string | null;
  ciphertextB64: string;
  keyEnvelope: KeyEnvelope;
  authentication: { scheme: typeof AUTH_SCHEME; tagB64: string };
}

export type UnsignedAesPackage = Omit<AesPackage, 'authentication'>;

/**
 * The exact bytes covered by the HMAC: one canonical header line followed by
 * the raw ciphertext. Every field that influences decryption is in the header,
 * so changing any of them (mode, IV, dimensions, wrapped key...) breaks the tag.
 */
export function buildMacInput(container: UnsignedAesPackage, ciphertext: Uint8Array): Uint8Array {
  const { image, keyEnvelope } = container;
  const header = [
    PACKAGE_FORMAT,
    String(PACKAGE_VERSION),
    PACKAGE_ALGORITHM,
    container.mode,
    container.padding,
    container.counterFormat,
    container.ivB64 ?? '-',
    String(image.width),
    String(image.height),
    toBase64(utf8(image.name)),
    toBase64(utf8(image.mimeType)),
    String(image.originalSize),
    image.sha256,
    String(keyEnvelope.iterations),
    keyEnvelope.saltB64,
    keyEnvelope.nonceB64,
    keyEnvelope.wrappedKeyB64
  ].join('|');
  return concatBytes(utf8(header + '\n'), ciphertext);
}

/** Parses and validates the text of a `.aes` file. Throws a readable error. */
export function parsePackage(source: string): AesPackage {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error(NOT_A_PACKAGE);
  }
  if (!value || typeof value !== 'object') throw new Error('Invalid package structure.');
  const item = value as Partial<AesPackage>;

  if (item.format !== PACKAGE_FORMAT || item.version !== PACKAGE_VERSION || item.algorithm !== PACKAGE_ALGORITHM) {
    throw new Error(`Unsupported package. This application expects ${PACKAGE_FORMAT} version ${PACKAGE_VERSION}.`);
  }
  if (!AES_MODES.includes(item.mode as AesMode)) throw new Error('Unsupported AES mode.');
  const mode = item.mode as AesMode;
  if (item.padding !== paddingFor(mode) || item.counterFormat !== COUNTER_FORMAT) {
    throw new Error('Unsupported padding or counter format.');
  }

  assertValidImage(item.image);

  if (typeof item.ciphertextB64 !== 'string' || !item.keyEnvelope || !item.authentication) {
    throw new Error('Encrypted package is incomplete.');
  }
  const envelope = item.keyEnvelope;
  if (
    envelope.scheme !== KEY_WRAP_SCHEME ||
    envelope.iterations !== PBKDF2_ITERATIONS ||
    envelope.aad !== KEY_WRAP_AAD
  ) {
    throw new Error('Unsupported encrypted-key envelope.');
  }
  if (item.authentication.scheme !== AUTH_SCHEME || typeof item.authentication.tagB64 !== 'string') {
    throw new Error('Missing package authentication tag.');
  }
  if (mode === 'ECB' && item.ivB64 !== null) throw new Error('ECB packages must not contain an IV.');
  if (mode !== 'ECB' && typeof item.ivB64 !== 'string') throw new Error('CBC/CTR packages must contain an IV/counter.');

  return item as AesPackage;
}

function assertValidImage(image: Partial<ImageMetadata> | undefined): asserts image is ImageMetadata {
  if (!image || !isPositiveInteger(image.width) || !isPositiveInteger(image.height)) {
    throw new Error('Image metadata is missing or invalid.');
  }
  const expectedSize = image.width * image.height * RGB_CHANNELS;
  if (image.channels !== RGB_CHANNELS || image.pixelFormat !== 'RGB8' || image.originalSize !== expectedSize) {
    throw new Error('Unsupported image pixel format or dimensions.');
  }
  if (typeof image.name !== 'string' || typeof image.mimeType !== 'string' || typeof image.sha256 !== 'string') {
    throw new Error('Invalid image metadata.');
  }
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1;
}
