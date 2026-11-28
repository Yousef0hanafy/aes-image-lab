import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';

export type AesMode = 'ECB' | 'CBC' | 'CTR';

export interface ImageMetadata {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  channels: 3;
  pixelFormat: 'RGB8';
  originalSize: number;
  sha256: string;
}

export interface KeyEnvelope {
  scheme: 'PBKDF2-HMAC-SHA256+A256GCM';
  iterations: number;
  saltB64: string;
  nonceB64: string;
  aad: 'SCE422E-KEY-WRAP-v1';
  wrappedKeyB64: string;
}

export interface AesPackage {
  format: 'SCE422E-AES-IMAGE';
  version: 2;
  algorithm: 'AES-256';
  mode: AesMode;
  padding: 'PKCS7' | 'NONE';
  counterFormat: '128-bit big-endian';
  image: ImageMetadata;
  ivB64: string | null;
  ciphertextB64: string;
  keyEnvelope: KeyEnvelope;
  authentication: {
    scheme: 'HKDF-SHA256 + HMAC-SHA256';
    tagB64: string;
  };
}

export interface EncryptionResult {
  container: AesPackage;
  packageBlob: Blob;
  ciphertextBytes: Uint8Array;
  cipherSize: number;
}

export interface DecryptionResult {
  pixelBytes: Uint8Array;
  image: ImageMetadata;
  mode: AesMode;
}

@Injectable({ providedIn: 'root' })
export class AesCryptoService {
  private readonly encoder = new TextEncoder();
  private readonly keyBytesLength = 32;
  private readonly ivBytesLength = 16;
  private readonly pbkdf2Iterations = 600_000;
  private readonly keyWrapAad = 'SCE422E-KEY-WRAP-v1';
  private readonly hkdfSalt = this.encoder.encode('SCE422E-AES-IMAGE-V2');
  private readonly hkdfInfo = this.encoder.encode('HMAC-SHA256');

  generateDataKey(): Uint8Array {
    return this.randomBytes(this.keyBytesLength);
  }

  generatePassword(): string {
    const bytes = this.randomBytes(24);
    return this.toBase64Url(bytes);
  }

  generateIvBase64(mode: AesMode): string | null {
    return mode === 'ECB' ? null : this.bytesToBase64(this.randomBytes(this.ivBytesLength));
  }

  async encryptPixels(
    pixels: Uint8Array,
    image: Omit<ImageMetadata, 'originalSize' | 'sha256' | 'channels' | 'pixelFormat'>,
    mode: AesMode,
    password: string,
    preparedIvB64: string | null = null
  ): Promise<EncryptionResult> {
    this.validatePassword(password);
    if (pixels.byteLength !== image.width * image.height * 3) {
      throw new Error('Image pixel buffer does not match its width and height.');
    }

    const dataKey = this.generateDataKey();
    const iv = mode === 'ECB' ? null : preparedIvB64 ? this.fromBase64(preparedIvB64) : this.randomBytes(this.ivBytesLength);
    if (iv && iv.byteLength !== this.ivBytesLength) throw new Error('CBC/CTR requires a 16-byte IV or initial counter value.');
    const config = this.encryptConfig(mode, dataKey, iv);
    const encrypted = CryptoJS.AES.encrypt(this.bytesToWordArray(pixels), this.bytesToWordArray(dataKey), config);
    const ciphertextBytes = this.wordArrayToBytes(encrypted.ciphertext);
    const imageMetadata: ImageMetadata = {
      ...image,
      channels: 3,
      pixelFormat: 'RGB8',
      originalSize: pixels.byteLength,
      sha256: await this.sha256(pixels)
    };

    const keyEnvelope = await this.wrapDataKey(dataKey, password);
    const packageWithoutMac: Omit<AesPackage, 'authentication'> = {
      format: 'SCE422E-AES-IMAGE',
      version: 2,
      algorithm: 'AES-256',
      mode,
      padding: mode === 'CTR' ? 'NONE' : 'PKCS7',
      counterFormat: '128-bit big-endian',
      image: imageMetadata,
      ivB64: iv ? this.bytesToBase64(iv) : null,
      ciphertextB64: this.bytesToBase64(ciphertextBytes),
      keyEnvelope
    };
    const macKey = await this.deriveMacKey(dataKey);
    const macInput = this.macInput(packageWithoutMac, ciphertextBytes);
    const tag = new Uint8Array(await crypto.subtle.sign('HMAC', macKey, this.toArrayBuffer(macInput)));
    const container: AesPackage = {
      ...packageWithoutMac,
      authentication: { scheme: 'HKDF-SHA256 + HMAC-SHA256', tagB64: this.bytesToBase64(tag) }
    };
    const packageBlob = new Blob([JSON.stringify(container, null, 2)], { type: 'application/json' });
    dataKey.fill(0);
    return { container, packageBlob, ciphertextBytes, cipherSize: ciphertextBytes.byteLength };
  }

  async decryptPackage(source: string, password: string): Promise<DecryptionResult> {
    const container = this.parsePackage(source);
    this.validatePassword(password);
    const ciphertextBytes = this.fromBase64(container.ciphertextB64);
    const dataKey = await this.unwrapDataKey(container.keyEnvelope, password);
    try {
      const macKey = await this.deriveMacKey(dataKey);
      const macInput = this.macInput(container, ciphertextBytes);
      const validMac = await crypto.subtle.verify(
        'HMAC', macKey,
        this.toArrayBuffer(this.fromBase64(container.authentication.tagB64)),
        this.toArrayBuffer(macInput)
      );
      if (!validMac) throw new Error('Integrity check failed. The package was modified or the password/key is not valid.');

      const iv = container.ivB64 ? this.fromBase64(container.ivB64) : null;
      if (container.mode !== 'ECB' && (!iv || iv.byteLength !== this.ivBytesLength)) {
        throw new Error('The encrypted package contains an invalid IV/counter.');
      }
      if ((container.mode === 'ECB' || container.mode === 'CBC') && ciphertextBytes.byteLength % 16 !== 0) {
        throw new Error('The encrypted payload has an invalid block length.');
      }
      const params = CryptoJS.lib.CipherParams.create({ ciphertext: this.bytesToWordArray(ciphertextBytes) });
      const decrypted = CryptoJS.AES.decrypt(
        params,
        this.bytesToWordArray(dataKey),
        this.decryptConfig(container.mode, dataKey, iv)
      );
      const pixels = this.wordArrayToBytes(decrypted);
      if (pixels.byteLength !== container.image.originalSize) {
        throw new Error('Wrong password or damaged pixel data: recovered byte length does not match.');
      }
      const hash = await this.sha256(pixels);
      if (hash !== container.image.sha256) {
        throw new Error('Recovered image digest does not match. Decryption was rejected.');
      }
      return { pixelBytes: pixels, image: container.image, mode: container.mode };
    } finally {
      dataKey.fill(0);
    }
  }

  parsePackage(source: string): AesPackage {
    let value: unknown;
    try { value = JSON.parse(source); }
    catch { throw new Error('Invalid AES package. Choose a .aes file generated by AES Image Lab 2.0.'); }
    if (!value || typeof value !== 'object') throw new Error('Invalid package structure.');
    const item = value as Partial<AesPackage>;
    if (item.format !== 'SCE422E-AES-IMAGE' || item.version !== 2 || item.algorithm !== 'AES-256') {
      throw new Error('Unsupported package. This application expects SCE422E-AES-IMAGE version 2.');
    }
    if (!['ECB', 'CBC', 'CTR'].includes(String(item.mode))) throw new Error('Unsupported AES mode.');
    if (item.padding !== (item.mode === 'CTR' ? 'NONE' : 'PKCS7') || item.counterFormat !== '128-bit big-endian') throw new Error('Unsupported padding or counter format.');
    if (!item.image || !Number.isInteger(item.image.width) || !Number.isInteger(item.image.height) || item.image.width! < 1 || item.image.height! < 1) {
      throw new Error('Image metadata is missing or invalid.');
    }
    if (item.image.channels !== 3 || item.image.pixelFormat !== 'RGB8' || item.image.originalSize !== item.image.width * item.image.height * 3) {
      throw new Error('Unsupported image pixel format or dimensions.');
    }
    if (typeof item.image.name !== 'string' || typeof item.image.mimeType !== 'string' || typeof item.image.sha256 !== 'string') {
      throw new Error('Invalid image metadata.');
    }
    if (typeof item.ciphertextB64 !== 'string' || !item.keyEnvelope || !item.authentication) throw new Error('Encrypted package is incomplete.');
    if (item.keyEnvelope.scheme !== 'PBKDF2-HMAC-SHA256+A256GCM' || item.keyEnvelope.iterations !== this.pbkdf2Iterations || item.keyEnvelope.aad !== this.keyWrapAad) {
      throw new Error('Unsupported encrypted-key envelope.');
    }
    if (item.authentication.scheme !== 'HKDF-SHA256 + HMAC-SHA256' || typeof item.authentication.tagB64 !== 'string') {
      throw new Error('Missing package authentication tag.');
    }
    if (item.mode === 'ECB' && item.ivB64 !== null) throw new Error('ECB packages must not contain an IV.');
    if (item.mode !== 'ECB' && typeof item.ivB64 !== 'string') throw new Error('CBC/CTR packages must contain an IV/counter.');
    return item as AesPackage;
  }

  async sha256(bytes: Uint8Array): Promise<string> {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', this.toArrayBuffer(bytes)));
    return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    const chunk = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunk) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
    }
    return btoa(binary);
  }

  fromBase64(encoded: string): Uint8Array {
    const binary = atob(encoded);
    const output = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) output[index] = binary.charCodeAt(index);
    return output;
  }

  private async wrapDataKey(dataKey: Uint8Array, password: string): Promise<KeyEnvelope> {
    const salt = this.randomBytes(16);
    const nonce = this.randomBytes(12);
    const wrappingKey = await this.derivePasswordKey(password, salt, ['encrypt']);
    const wrapped = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: this.toArrayBuffer(nonce), additionalData: this.encoder.encode(this.keyWrapAad), tagLength: 128 },
      wrappingKey,
      this.toArrayBuffer(dataKey)
    ));
    return {
      scheme: 'PBKDF2-HMAC-SHA256+A256GCM',
      iterations: this.pbkdf2Iterations,
      saltB64: this.bytesToBase64(salt),
      nonceB64: this.bytesToBase64(nonce),
      aad: this.keyWrapAad,
      wrappedKeyB64: this.bytesToBase64(wrapped)
    };
  }

  private async unwrapDataKey(envelope: KeyEnvelope, password: string): Promise<Uint8Array> {
    try {
      const salt = this.fromBase64(envelope.saltB64);
      const nonce = this.fromBase64(envelope.nonceB64);
      if (salt.byteLength !== 16 || nonce.byteLength !== 12) throw new Error('Invalid key envelope parameters.');
      const wrappingKey = await this.derivePasswordKey(password, salt, ['decrypt']);
      const raw = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: this.toArrayBuffer(nonce), additionalData: this.encoder.encode(this.keyWrapAad), tagLength: 128 },
        wrappingKey,
        this.toArrayBuffer(this.fromBase64(envelope.wrappedKeyB64))
      );
      const key = new Uint8Array(raw);
      if (key.byteLength !== this.keyBytesLength) throw new Error('Unwrapped key is not AES-256.');
      return key;
    } catch {
      throw new Error('Could not unlock the AES key. Check the package password.');
    }
  }

  private async derivePasswordKey(password: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey('raw', this.encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: this.toArrayBuffer(salt), iterations: this.pbkdf2Iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      usage
    );
  }

  private async deriveMacKey(dataKey: Uint8Array): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey('raw', this.toArrayBuffer(dataKey), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: this.toArrayBuffer(this.hkdfSalt), info: this.toArrayBuffer(this.hkdfInfo) },
      material,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign', 'verify']
    );
  }

  private macInput(container: Omit<AesPackage, 'authentication'> | AesPackage, ciphertext: Uint8Array): Uint8Array {
    const image = container.image;
    const envelope = container.keyEnvelope;
    const nameB64 = this.bytesToBase64(this.encoder.encode(image.name));
    const mimeB64 = this.bytesToBase64(this.encoder.encode(image.mimeType));
    const header = [
      'SCE422E-AES-IMAGE', '2', 'AES-256', container.mode, container.padding, container.counterFormat,
      container.ivB64 ?? '-', String(image.width), String(image.height),
      nameB64, mimeB64, String(image.originalSize), image.sha256,
      String(envelope.iterations), envelope.saltB64, envelope.nonceB64, envelope.wrappedKeyB64
    ].join('|') + '\n';
    const prefix = this.encoder.encode(header);
    const joined = new Uint8Array(prefix.byteLength + ciphertext.byteLength);
    joined.set(prefix, 0);
    joined.set(ciphertext, prefix.byteLength);
    return joined;
  }

  private encryptConfig(
    mode: AesMode,
    key: Uint8Array,
    iv: Uint8Array | null
  ): NonNullable<Parameters<typeof CryptoJS.AES.encrypt>[2]> {
    if (mode === 'ECB') return { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };
    return mode === 'CBC'
      ? { mode: CryptoJS.mode.CBC, iv: this.bytesToWordArray(iv!), padding: CryptoJS.pad.Pkcs7 }
      : { mode: CryptoJS.mode.CTR, iv: this.bytesToWordArray(iv!), padding: CryptoJS.pad.NoPadding };
  }

  private decryptConfig(
    mode: AesMode,
    key: Uint8Array,
    iv: Uint8Array | null
  ): NonNullable<Parameters<typeof CryptoJS.AES.encrypt>[2]> {
    return this.encryptConfig(mode, key, iv);
  }

  private validatePassword(password: string): void {
    if (password.length < 12) throw new Error('Use a passphrase of at least 12 characters to protect the AES key.');
    if (password.length > 256) throw new Error('Passphrase is too long (maximum 256 characters).');
  }

  private randomBytes(length: number): Uint8Array {
    const output = new Uint8Array(length);
    crypto.getRandomValues(output);
    return output;
  }

  private bytesToWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
    const words: number[] = [];
    for (let i = 0; i < bytes.length; i++) words[i >>> 2] = (words[i >>> 2] ?? 0) | (bytes[i] << (24 - (i % 4) * 8));
    return CryptoJS.lib.WordArray.create(words, bytes.length);
  }

  private wordArrayToBytes(value: CryptoJS.lib.WordArray): Uint8Array {
    const output = new Uint8Array(value.sigBytes);
    for (let i = 0; i < value.sigBytes; i++) output[i] = (value.words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
    return output;
  }

  private toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy.buffer;
  }

  private toBase64Url(bytes: Uint8Array): string {
    return this.bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
}
