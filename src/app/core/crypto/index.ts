/** Public surface of the crypto core. UI code imports from here only. */
export { AES_BLOCK_BYTES, AES_KEY_BYTES, AES_MODES, modeUsesIv, paddingFor } from './aes-modes';
export type { AesMode, AesPadding } from './aes-modes';
export { fromBase64, randomBytes, sha256Hex, toBase64, toBase64Url, toHex } from './bytes';
export { decryptImage, encryptImage, generateIvBase64 } from './image-package';
export type { DecryptionResult, EncryptRequest, EncryptionResult, SourceImage } from './image-package';
export { MAX_PASSPHRASE_LENGTH, MIN_PASSPHRASE_LENGTH, PBKDF2_ITERATIONS } from './key-envelope';
export type { KeyEnvelope } from './key-envelope';
export { parsePackage } from './package-format';
export type { AesPackage, ImageMetadata } from './package-format';
