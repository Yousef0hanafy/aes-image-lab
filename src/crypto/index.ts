/**
 * Public surface of the crypto engine for code that runs on the page.
 * Heavy operations are not exported here: call them through `cryptoWorker`.
 */
export { AES_BLOCK_BYTES, AES_KEY_BYTES, AES_MODES, modeUsesIv, paddingFor } from './aes-modes';
export type { AesMode, AesPadding } from './aes-modes';
export { fromBase64, fromHex, randomBytes, sha256Hex, toBase64, toBase64Url, toHex } from './bytes';
export { cryptoWorker } from './client';
export type { OpenSslExport, TamperResult } from './demos';
export { generateIvBase64 } from './image-package';
export type { DecryptionResult, EncryptRequest, EncryptionResult, SourceImage } from './image-package';
export { MAX_PASSPHRASE_LENGTH, MIN_PASSPHRASE_LENGTH, PBKDF2_ITERATIONS } from './key-envelope';
export type { KeyEnvelope } from './key-envelope';
export { parsePackage } from './package-format';
export { isPng } from './png';
export type { AesPackage, ImageMetadata } from './package-format';
export type { ByteStats } from './stats';
export { traceMode } from './trace';
export type { BlockTrace } from './trace';
