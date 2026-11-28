# Program Listing

The following listing contains the main source files of the SCE 422e AES Image Lab. The same files are available in the `src/` directory.


## AES crypto service — `src/app/core/aes-crypto.service.ts`

```typescript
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

  private encryptConfig(mode: AesMode, key: Uint8Array, iv: Uint8Array | null): CryptoJS.CipherOption {
    if (mode === 'ECB') return { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };
    return mode === 'CBC'
      ? { mode: CryptoJS.mode.CBC, iv: this.bytesToWordArray(iv!), padding: CryptoJS.pad.Pkcs7 }
      : { mode: CryptoJS.mode.CTR, iv: this.bytesToWordArray(iv!), padding: CryptoJS.pad.NoPadding };
  }

  private decryptConfig(mode: AesMode, key: Uint8Array, iv: Uint8Array | null): CryptoJS.CipherOption {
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

```


## Angular component logic — `src/app/app.component.ts`

```typescript
import { Component, computed, inject, signal } from '@angular/core';
import { AesCryptoService, AesMode, AesPackage } from './core/aes-crypto.service';

type View = 'studio' | 'circuits' | 'interoperability';
type Stage = 'idle' | 'read' | 'blocks' | 'rounds' | 'cipher' | 'wrapping' | 'verify' | 'done';
type NoticeKind = 'success' | 'error' | 'info';

interface Activity {
  id: number;
  action: 'Encrypted' | 'Decrypted';
  file: string;
  mode: AesMode;
  time: string;
  status: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  private readonly aes = inject(AesCryptoService);
  readonly activeView = signal<View>('studio');
  readonly mode = signal<AesMode>('ECB');
  readonly modeIvB64 = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly packageFile = signal<File | null>(null);
  readonly parsedPackage = signal<AesPackage | null>(null);
  readonly originalUrl = signal<string | null>(null);
  readonly cipherUrl = signal<string | null>(null);
  readonly recoveredUrl = signal<string | null>(null);
  readonly password = signal('');
  readonly decryptPassword = signal('');
  readonly revealPassword = signal(false);
  readonly revealDecryptPassword = signal(false);
  readonly busy = signal(false);
  readonly dragOver = signal(false);
  readonly stage = signal<Stage>('idle');
  readonly progress = signal(0);
  readonly notice = signal<{ kind: NoticeKind; text: string } | null>(null);
  readonly activity = signal<Activity[]>([]);
  readonly result = signal(false);
  readonly verified = signal(false);
  readonly keyProtected = signal(false);
  readonly imageWidth = signal(0);
  readonly imageHeight = signal(0);
  readonly originalBytes = signal(0);
  readonly cipherBytes = signal(0);
  readonly originalDigest = signal('');
  readonly recoveredDigest = signal('');
  readonly packageUrl = signal<string | null>(null);
  readonly packageName = computed(() => this.packageFile()?.name ?? 'No .aes package loaded');
  readonly currentStageText = computed(() => ({
    idle: 'Ready to transform your image',
    read: 'Reading image pixels into RGB bytes',
    blocks: this.mode() === 'ECB' ? 'Dividing the pixel stream into 128-bit blocks' : this.mode() === 'CBC' ? 'XOR with IV / previous ciphertext block' : 'Building the counter sequence',
    rounds: 'AES-256: SubBytes · ShiftRows · MixColumns · AddRoundKey',
    cipher: 'Writing ciphertext bytes into the visual canvas',
    wrapping: 'Encrypting the AES key with your passphrase',
    verify: 'Authenticating the package and checking recovery',
    done: 'Complete — encrypted package is ready'
  } as Record<Stage, string>)[this.stage()]);
  readonly modeNarrative = computed(() => ({
    ECB: 'Each 128-bit block is encrypted independently. Repeated pixel blocks create repeated ciphertext blocks — the classic penguin-pattern leak.',
    CBC: 'Each plaintext block is XORed with the previous ciphertext block. The first block uses a fresh 128-bit IV. This hides repeated-block patterns.',
    CTR: 'AES encrypts a changing 128-bit counter to make a keystream. The stream is XORed with the pixels; no padding is needed.'
  } as Record<AesMode, string>)[this.mode()]);
  readonly modes: { id: AesMode; name: string; tag: string; detail: string }[] = [
    { id: 'ECB', name: 'Electronic Codebook', tag: 'PATTERN LEAK', detail: 'Independent blocks' },
    { id: 'CBC', name: 'Cipher Block Chaining', tag: 'RANDOM IV', detail: 'Block chaining' },
    { id: 'CTR', name: 'Counter Mode', tag: 'NO PADDING', detail: 'Keystream + XOR' }
  ];

  setView(view: View): void { this.activeView.set(view); this.notice.set(null); }
  setMode(value: AesMode): void { this.mode.set(value); this.modeIvB64.set(this.aes.generateIvBase64(value)); this.notice.set(null); }
  onPasswordInput(event: Event): void { this.password.set((event.target as HTMLInputElement).value); }
  onDecryptPasswordInput(event: Event): void { this.decryptPassword.set((event.target as HTMLInputElement).value); }
  togglePassword(): void { this.revealPassword.update(value => !value); }
  toggleDecryptPassword(): void { this.revealDecryptPassword.update(value => !value); }

  generatePassphrase(): void {
    const generated = this.aes.generatePassword();
    this.password.set(generated);
    this.decryptPassword.set(generated);
    this.revealPassword.set(true);
    this.notify('success', 'Generated a strong random transfer passphrase. Save it safely and share it separately from the .aes file.');
  }

  async loadInstructorImage(which: 1 | 2): Promise<void> {
    try {
      const response = await fetch(`assets/instructor-images/image${which}.png`);
      if (!response.ok) throw new Error('Could not load the instructor sample image.');
      const blob = await response.blob();
      const file = new File([blob], which === 1 ? 'tux-penguin.png' : 'alice.png', { type: 'image/png' });
      this.useImage(file);
      this.notify('success', `Loaded the instructor's ${which === 1 ? 'penguin' : 'Alice'} sample image from the assignment.`);
    } catch (error) { this.notify('error', this.errorMessage(error)); }
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.useImage(file);
  }

  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragOver.set(true); }
  onDragLeave(event: DragEvent): void { event.preventDefault(); this.dragOver.set(false); }
  onDrop(event: DragEvent): void {
    event.preventDefault(); this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.useImage(file);
  }

  private useImage(file: File): void {
    if (!file.type.startsWith('image/')) { this.notify('error', 'Choose a supported image file.'); return; }
    if (file.size > 25 * 1024 * 1024) { this.notify('error', 'Please select an image smaller than 25 MB for browser-based processing.'); return; }
    this.selectedFile.set(file);
    this.originalUrl.set(URL.createObjectURL(file));
    this.cipherUrl.set(null); this.recoveredUrl.set(null); this.packageUrl.set(null);
    this.packageFile.set(null); this.parsedPackage.set(null);
    this.result.set(false); this.verified.set(false); this.keyProtected.set(false);
    this.originalBytes.set(file.size); this.cipherBytes.set(0);
    this.originalDigest.set(''); this.recoveredDigest.set('');
    this.notify('info', `${file.name} selected. Select a mode and set a passphrase to protect the AES key.`);
  }

  async encrypt(): Promise<void> {
    const file = this.selectedFile();
    if (!file) { this.notify('error', 'Select an image first.'); return; }
    if (this.password().length < 12) { this.notify('error', 'Enter a transfer passphrase with at least 12 characters, or generate one.'); return; }
    this.modeIvB64.set(this.aes.generateIvBase64(this.mode()));
    this.busy.set(true); this.notice.set(null); this.progress.set(0); this.stage.set('read');
    try {
      await this.pause(360); this.progress.set(14);
      const bitmap = await createImageBitmap(file);
      const width = bitmap.width; const height = bitmap.height;
      if (width * height > 12_000_000) throw new Error('This image is too large to safely process as raw pixels. Try an image below 12 megapixels.');
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Could not access the browser canvas.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0); bitmap.close();
      const rgba = context.getImageData(0, 0, width, height).data;
      const rgb = new Uint8Array(width * height * 3);
      for (let source = 0, target = 0; target < rgb.length; source += 4, target += 3) {
        rgb[target] = rgba[source]; rgb[target + 1] = rgba[source + 1]; rgb[target + 2] = rgba[source + 2];
      }
      this.imageWidth.set(width); this.imageHeight.set(height);
      this.originalBytes.set(rgb.byteLength);
      this.originalDigest.set(await this.aes.sha256(rgb));
      this.stage.set('blocks'); await this.pause(420); this.progress.set(32);
      this.stage.set('rounds'); await this.pause(500); this.progress.set(54);
      const encrypted = await this.aes.encryptPixels(rgb, {
        name: file.name,
        mimeType: file.type || 'image/png',
        width,
        height
      }, this.mode(), this.password(), this.modeIvB64());
      this.stage.set('cipher'); this.progress.set(75); await this.pause(360);
      this.cipherUrl.set(this.renderRgb(encrypted.ciphertextBytes, width, height));
      this.stage.set('wrapping'); await this.pause(240);
      this.packageFile.set(new File([encrypted.packageBlob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}-${this.mode().toLowerCase()}.aes`, { type: 'application/json' }));
      this.decryptPassword.set(this.password());
      this.packageUrl.set(URL.createObjectURL(encrypted.packageBlob));
      this.parsedPackage.set(encrypted.container);
      this.cipherBytes.set(encrypted.cipherSize);
      this.keyProtected.set(true); this.result.set(true); this.verified.set(false);
      this.addActivity('Encrypted', file.name, this.mode(), 'AES key wrapped + HMAC');
      this.progress.set(100); this.stage.set('done');
      this.notify('success', `AES-256-${this.mode()} completed. The image pixels are encrypted, the AES key is password-wrapped, and the package is authenticated.`);
    } catch (error) {
      this.stage.set('idle'); this.progress.set(0); this.notify('error', this.errorMessage(error));
    } finally { this.busy.set(false); }
  }

  async onPackageSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) return;
    this.busy.set(true); this.notice.set(null);
    try {
      const text = await file.text();
      const pkg = this.aes.parsePackage(text);
      this.packageFile.set(file); this.parsedPackage.set(pkg); this.mode.set(pkg.mode); this.modeIvB64.set(pkg.ivB64);
      this.decryptPassword.set(''); this.recoveredUrl.set(null); this.verified.set(false);
      this.notify('success', `Package loaded: AES-256-${pkg.mode}, ${pkg.image.width} × ${pkg.image.height} pixels. Enter its transfer passphrase to unlock and decrypt.`);
    } catch (error) { this.notify('error', this.errorMessage(error)); }
    finally { this.busy.set(false); }
  }

  async decrypt(): Promise<void> {
    const file = this.packageFile();
    if (!file) { this.notify('error', 'Select a .aes package first.'); return; }
    if (this.decryptPassword().length < 12) { this.notify('error', 'Enter the package passphrase (at least 12 characters).'); return; }
    this.busy.set(true); this.notice.set(null); this.stage.set('verify'); this.progress.set(12);
    try {
      const restored = await this.aes.decryptPackage(await file.text(), this.decryptPassword());
      this.progress.set(75); await this.pause(250);
      this.recoveredUrl.set(this.renderRgb(restored.pixelBytes, restored.image.width, restored.image.height));
      this.recoveredDigest.set(await this.aes.sha256(restored.pixelBytes));
      this.verified.set(true); this.result.set(true);
      this.imageWidth.set(restored.image.width); this.imageHeight.set(restored.image.height);
      this.originalBytes.set(restored.image.originalSize);
      this.originalDigest.set(restored.image.sha256);
      this.addActivity('Decrypted', restored.image.name, restored.mode, 'HMAC verified · SHA-256 matched');
      this.progress.set(100); this.stage.set('done');
      this.notify('success', 'Package authenticated, AES key unlocked, image decrypted, and SHA-256 verified successfully.');
    } catch (error) {
      this.stage.set('idle'); this.progress.set(0); this.verified.set(false); this.recoveredUrl.set(null);
      this.notify('error', this.errorMessage(error));
    } finally { this.busy.set(false); }
  }

  downloadPackage(): void {
    const url = this.packageUrl(); const file = this.packageFile();
    if (!url || !file) return;
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name; anchor.click();
  }

  downloadCipherPreview(): void {
    const url = this.cipherUrl(); if (!url) return;
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `ciphertext-${(this.parsedPackage()?.mode ?? this.mode()).toLowerCase()}-visual.png`; anchor.click();
  }

  downloadRecovered(): void {
    const url = this.recoveredUrl(); if (!url) return;
    const name = this.parsedPackage()?.image.name ?? 'recovered-image';
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${name.replace(/\.[^.]+$/, '')}-recovered.png`; anchor.click();
  }

  reset(): void {
    this.selectedFile.set(null); this.packageFile.set(null); this.parsedPackage.set(null);
    this.originalUrl.set(null); this.cipherUrl.set(null); this.recoveredUrl.set(null); this.packageUrl.set(null);
    this.result.set(false); this.verified.set(false); this.keyProtected.set(false);
    this.password.set(''); this.decryptPassword.set(''); this.progress.set(0); this.stage.set('idle'); this.notice.set(null);
    this.originalBytes.set(0); this.cipherBytes.set(0); this.originalDigest.set(''); this.recoveredDigest.set('');
  }

  formatBytes(bytes: number): string {
    if (!bytes) return '0 B';
    const unit = ['B', 'KB', 'MB', 'GB'][Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3)];
    const index = ['B', 'KB', 'MB', 'GB'].indexOf(unit);
    return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 2)} ${unit}`;
  }

  shortHash(value: string): string { return value ? `${value.slice(0, 12)}…${value.slice(-8)}` : '—'; }
  async copyPassword(): Promise<void> {
    try { await navigator.clipboard.writeText(this.password()); this.notify('success', 'Transfer passphrase copied. Send it through a separate secure channel.'); }
    catch { this.notify('error', 'Clipboard is unavailable. Select and copy the passphrase manually.'); }
  }

  async copyPackageValue(value: string | null | undefined, label: string): Promise<void> {
    if (!value) return;
    try { await navigator.clipboard.writeText(value); this.notify('success', `${label} copied to clipboard.`); }
    catch { this.notify('error', 'Clipboard is unavailable. Select and copy the value manually.'); }
  }

  private renderRgb(bytes: Uint8Array, width: number, height: number): string {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not render the image preview.');
    const image = context.createImageData(width, height);
    for (let pixel = 0, source = 0, target = 0; pixel < width * height; pixel++, source += 3, target += 4) {
      image.data[target] = bytes[source % bytes.length] ?? 0;
      image.data[target + 1] = bytes[(source + 1) % bytes.length] ?? 0;
      image.data[target + 2] = bytes[(source + 2) % bytes.length] ?? 0;
      image.data[target + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  }

  private addActivity(action: Activity['action'], file: string, mode: AesMode, status: string): void {
    this.activity.update(items => [{ id: Date.now(), action, file, mode, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status }, ...items].slice(0, 7));
  }
  private async pause(ms: number): Promise<void> { await new Promise(resolve => setTimeout(resolve, ms)); }
  private notify(kind: NoticeKind, text: string): void { this.notice.set({ kind, text }); }
  private errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Unexpected cryptographic or browser error.'; }
}

```


## Angular component template — `src/app/app.component.html`

```html
<div class="shell">
  <aside class="sidebar">
    <div class="brand" (click)="setView('studio')"><span class="brand-logo"><i></i><i></i><i></i><i></i></span><div><b>cipher<span>lab</span></b><small>SCE 422e · IMAGE SECURITY</small></div></div>
    <div class="nav-caption">LABORATORY</div>
    <nav>
      <button [class.active]="activeView() === 'studio'" (click)="setView('studio')"><span class="nav-icon">◈</span> Image studio <b>01</b></button>
      <button [class.active]="activeView() === 'circuits'" (click)="setView('circuits')"><span class="nav-icon">⌘</span> AES circuits <b>02</b></button>
      <button [class.active]="activeView() === 'interoperability'" (click)="setView('interoperability')"><span class="nav-icon">⇄</span> Share & decrypt <b>03</b></button>
    </nav>
    <div class="side-spacer"></div>
    <div class="sidebar-callout"><div class="callout-glyph">✳</div><b>See the cipher.<br>Understand the leak.</b><p>Watch the bytes move through each AES mode and see what ECB reveals.</p><button (click)="setView('circuits')">Explore circuits <span>↗</span></button></div>
    <div class="side-status"><span class="pulse-dot"></span> CRYPTO OPERATIONS · LOCAL <small>v2.0</small></div>
  </aside>

  <main class="main">
    <header class="topbar"><div class="crumb">SCE 422e <span>/</span> <b>{{ activeView() === 'studio' ? 'Image studio' : activeView() === 'circuits' ? 'AES circuits' : 'Share & decrypt' }}</b></div><div class="top-right"><span class="secure"><i></i> Browser-side processing</span><span class="term-chip">COURSE PROJECT <b>2025 / 2026</b></span></div></header>

    @if (activeView() === 'studio') {
      <div class="page">
        <section class="hero">
          <div class="hero-copy"><div class="eyebrow"><span></span> INTERACTIVE CRYPTOGRAPHY LAB <b>•</b> AES-256</div><h1>Make the invisible<br><em>visible.</em></h1><p>Encrypt image pixels, observe ECB's pattern leak, follow CBC chaining and CTR counters — then send a portable, password-protected package to anyone.</p><div class="hero-tags"><span>ECB</span><span>CBC</span><span>CTR</span><span class="tag-green">AES-256 + HMAC</span></div></div>
          <div class="hero-art" aria-label="Animated AES encryption circuit illustration"><div class="hero-orbit orbit-a"></div><div class="hero-orbit orbit-b"></div><div class="hero-chip"><span>⌑</span><b>AES</b><small>256 BIT</small></div><div class="hero-node node-a">128-bit blocks</div><div class="hero-node node-b">IV / CTR</div><div class="hero-node node-c">HMAC ✓</div><div class="hero-trace trace-a"></div><div class="hero-trace trace-b"></div></div>
        </section>

        @if (notice(); as note) { <div class="notice" [class.error]="note.kind === 'error'" [class.success]="note.kind === 'success'" [class.info]="note.kind === 'info'"><span>{{ note.kind === 'error' ? '!' : note.kind === 'success' ? '✓' : 'i' }}</span><p>{{ note.text }}</p><button (click)="notice.set(null)">×</button></div> }

        <section class="stats">
          <div><span class="stat-icon mint">◈</span><p><b>03</b><small>REQUIRED AES MODES</small></p></div>
          <div><span class="stat-icon violet">⌑</span><p><b>256-bit</b><small>DATA ENCRYPTION KEY</small></p></div>
          <div><span class="stat-icon gold">⛨</span><p><b>AES-GCM</b><small>PASSWORD-ENCRYPTED KEY</small></p></div>
          <div><span class="stat-icon blue">✓</span><p><b>HMAC + SHA-256</b><small>PACKAGE AUTHENTICATION</small></p></div>
        </section>

        <section class="section-head"><div><label>01 / INPUT</label><h2>Choose your plaintext image</h2><p>Use the exact sample images embedded in the instructor's assignment.</p></div><button class="quiet-btn" (click)="reset()">↻ Reset lab</button></section>
        <section class="sample-row">
          <button class="sample-card" (click)="loadInstructorImage(1)"><img src="assets/instructor-images/image1.png" alt="Instructor sample: Tux penguin"><span><b>01 · Tux penguin</b><small>Instructor sample · PNG</small></span><i>LOAD ↗</i></button>
          <button class="sample-card" (click)="loadInstructorImage(2)"><img src="assets/instructor-images/image2.png" alt="Instructor sample: Alice in Wonderland illustration"><span><b>02 · Alice</b><small>Instructor sample · PNG</small></span><i>LOAD ↗</i></button>
          <label class="sample-card custom-upload" for="imageFile"><span class="upload-plus">＋</span><span><b>Use your own image</b><small>PNG · JPG · WEBP · BMP</small></span><i>BROWSE ↗</i><input id="imageFile" type="file" accept="image/*" (change)="onImageSelected($event)"></label>
        </section>

        <section class="workspace-grid">
          <article class="panel image-panel">
            <div class="panel-title"><div><span class="step">A</span><div><h3>Plaintext image</h3><small>Decoded to RGB pixel bytes</small></div></div><span class="panel-tag">INPUT</span></div>
            @if (selectedFile() && originalUrl()) {
              <div class="photo-stage"><img [src]="originalUrl()" [alt]="selectedFile()?.name"></div>
              <div class="file-info"><b>{{ selectedFile()?.name }}</b><span>{{ formatBytes(originalBytes()) }} · {{ imageWidth() || '—' }} × {{ imageHeight() || '—' }}</span></div>
            } @else {
              <div class="empty-preview"><div class="empty-img">▧</div><b>Your image appears here</b><small>Pick Tux, Alice, or upload your own image.</small></div>
            }
            <div class="image-foot"><span class="tiny-green-dot"></span> Transparent pixels are composited onto white before RGB conversion.</div>
          </article>

          <article class="panel config-panel">
            <div class="panel-title"><div><span class="step">B</span><div><h3>Encryption controls</h3><small>Choose the mode and protect the key</small></div></div><span class="aes-badge">AES-256</span></div>
            <label class="field-label">ENCRYPTION MODE <small>SELECT ONE</small></label>
            <div class="mode-picker">
              @for (item of modes; track item.id) {
                <button [class.chosen]="mode() === item.id" (click)="setMode(item.id)"><span class="radio"><i></i></span><span class="mode-name"><b>{{ item.id }}</b><small>{{ item.name }}</small></span><span class="mode-tag" [class.warn]="item.id === 'ECB'">{{ item.tag }}</span></button>
              }
            </div>
            <div class="mode-summary"><span class="info-dot">i</span>{{ modeNarrative() }}</div>
            <div class="mode-parameter"><div><label>{{ mode() === 'ECB' ? 'INITIALIZATION VECTOR' : mode() === 'CBC' ? 'CBC INITIALIZATION VECTOR' : 'CTR INITIAL COUNTER' }}</label><code>{{ mode() === 'ECB' ? 'Not used in ECB' : modeIvB64() || 'A fresh 128-bit value is generated before encryption' }}</code></div><button [disabled]="!modeIvB64()" (click)="copyPackageValue(modeIvB64(), 'IV / Counter')">COPY</button></div>
            <div class="label-row"><label class="field-label" for="protectPassword">KEY-PROTECTION PASSPHRASE <small>12+ CHARACTERS</small></label><button class="generate-pass" (click)="generatePassphrase()">✧ Generate strong</button></div>
            <div class="password-box"><input id="protectPassword" [type]="revealPassword() ? 'text' : 'password'" [value]="password()" (input)="onPasswordInput($event)" placeholder="Create a private transfer passphrase"><button (click)="togglePassword()">{{ revealPassword() ? 'HIDE' : 'SHOW' }}</button><button (click)="copyPassword()" aria-label="Copy passphrase">▢</button></div>
            <div class="key-protect-note"><span>⛨</span> Your random AES key is encrypted with PBKDF2 + AES-256-GCM. The raw key is never exported.</div>
            <button class="primary-action" [disabled]="!selectedFile() || busy() || password().length < 12" (click)="encrypt()"><span>{{ busy() ? 'PROCESSING…' : 'Encrypt image & protect key' }}</span><b>↗</b></button>
            <div class="secure-caption">● All image and key operations run locally in your browser</div>
          </article>
        </section>

        <section class="circuit-panel panel">
          <div class="circuit-head"><div><label>LIVE AES FLOW / {{ mode() }}</label><h2>Watch the blocks travel</h2><p>{{ currentStageText() }}</p></div><span class="flow-status" [class.running]="busy()"><i></i>{{ busy() ? 'LIVE SIMULATION' : 'READY' }}</span></div>
          <div class="progress-track"><span [style.width.%]="progress()"></span></div>
          @if (mode() === 'ECB') {
            <div class="circuit-flow ecb-flow" [class.flow-running]="busy()"><div class="flow-column"><small>PLAIN PIXEL BLOCKS</small><span class="block pblock">P₁</span><span class="block pblock">P₂</span><span class="block pblock">P₃</span></div><div class="flow-arrows"><i>→</i><i>→</i><i>→</i></div><div class="flow-column aes-column"><small>AES-256 CORE</small><span class="aes-block">AES</span><span class="aes-block">AES</span><span class="aes-block">AES</span></div><div class="flow-arrows"><i>→</i><i>→</i><i>→</i></div><div class="flow-column"><small>CIPHERTEXT BLOCKS</small><span class="block cblock">C₁</span><span class="block cblock">C₂</span><span class="block cblock">C₃</span></div><div class="leak-stamp">⚠ SAME BLOCK → SAME OUTPUT</div></div>
          } @else if (mode() === 'CBC') {
            <div class="circuit-flow cbc-flow" [class.flow-running]="busy()"><div class="flow-column"><small>PLAINTEXT BLOCKS</small><span class="block pblock">P₁</span><span class="block pblock">P₂</span><span class="block pblock">P₃</span></div><div class="xor-column"><small>CHAIN / XOR</small><span class="xor-node">⊕ <small>IV</small></span><span class="xor-node">⊕ <small>C₁</small></span><span class="xor-node">⊕ <small>C₂</small></span></div><div class="flow-column aes-column"><small>AES-256 CORE</small><span class="aes-block">AES</span><span class="aes-block">AES</span><span class="aes-block">AES</span></div><div class="flow-column"><small>CIPHERTEXT</small><span class="block cblock">C₁</span><span class="block cblock">C₂</span><span class="block cblock">C₃</span></div><div class="iv-callout"><b>IV · 128 bit</b><small>Fresh random value for each encryption</small></div></div>
          } @else {
            <div class="circuit-flow ctr-flow" [class.flow-running]="busy()"><div class="flow-column"><small>COUNTER BLOCKS</small><span class="block counter">CTR₁</span><span class="block counter">CTR₂</span><span class="block counter">CTR₃</span></div><div class="flow-arrows"><i>→</i><i>→</i><i>→</i></div><div class="flow-column aes-column"><small>AES-256 CORE</small><span class="aes-block">AES</span><span class="aes-block">AES</span><span class="aes-block">AES</span></div><div class="flow-arrows"><i>→</i><i>→</i><i>→</i></div><div class="flow-column"><small>KEYSTREAM</small><span class="block stream">KS₁</span><span class="block stream">KS₂</span><span class="block stream">KS₃</span></div><div class="flow-arrows"><i>⊕</i><i>⊕</i><i>⊕</i></div><div class="flow-column"><small>CIPHERTEXT</small><span class="block cblock">C₁</span><span class="block cblock">C₂</span><span class="block cblock">C₃</span></div><div class="iv-callout"><b>Initial counter · 128 bit</b><small>Big-endian counter; incremented per block</small></div></div>
          }
          <div class="round-strip"><small>INSIDE THE AES-256 ROUND</small><div><span [class.round-active]="stage() === 'rounds'">01 <b>SubBytes</b></span><i>→</i><span [class.round-active]="stage() === 'rounds'">02 <b>ShiftRows</b></span><i>→</i><span [class.round-active]="stage() === 'rounds'">03 <b>MixColumns</b></span><i>→</i><span [class.round-active]="stage() === 'rounds'">04 <b>AddRoundKey</b></span></div></div>
          <div class="circuit-legend"><span><i class="legend-plain"></i> Plaintext</span><span><i class="legend-aes"></i> AES transform</span><span><i class="legend-cipher"></i> Ciphertext</span><span><i class="legend-iv"></i> IV / Counter</span></div>
        </section>

        @if (cipherUrl() && result() && packageFile()) {
          <section class="section-head result-heading"><div><label>02 / RESULTS</label><h2>Encryption result & visual inspection</h2><p>The encrypted preview is made from the actual ciphertext bytes, not a decorative placeholder.</p></div><span class="ok-chip"><i></i> AUTHENTICATED PACKAGE</span></section>
          <section class="result-grid">
            <article class="result-card"><div class="result-title"><b>01 · ORIGINAL</b><span>RGB PIXELS</span></div><div class="result-image"><img [src]="originalUrl()" alt="Original image"></div><div class="result-meta"><b>{{ selectedFile()?.name }}</b><small>{{ imageWidth() }} × {{ imageHeight() }} px</small></div></article>
            <article class="result-card cipher-card"><div class="result-title"><b>02 · ENCRYPTED</b><span>{{ parsedPackage()?.mode }} CIPHERTEXT</span></div><div class="result-image"><img [src]="cipherUrl()" alt="Ciphertext pixel visualization"><label>{{ mode() }} BYTE MAP</label></div><div class="result-meta"><b>Raw ciphertext byte map</b><button (click)="downloadCipherPreview()">↓ Save PNG</button></div></article>
            <article class="result-card"><div class="result-title"><b>03 · RECOVERED</b><span>{{ verified() ? 'SHA-256 MATCH' : 'WAITING' }}</span></div><div class="result-image recovered-image">@if (recoveredUrl()) { <img [src]="recoveredUrl()" alt="Recovered image"> } @else { <div class="awaiting"><b>↙</b><small>Decrypt the .aes package below</small></div> }</div><div class="result-meta"><b>{{ verified() ? 'Pixels recovered exactly' : 'Awaiting decryption' }}</b><small>{{ verified() ? 'Visual restoration verified' : 'No recovered image yet' }}</small></div></article>
          </section>

          <section class="transfer-panel panel"><div class="transfer-intro"><span class="transfer-icon">⇄</span><div><label>PORTABLE ENCRYPTED PACKAGE</label><h3>Send it to another person</h3><p>This file contains the image ciphertext, AES mode, IV/counter, dimensions, and the password-encrypted AES key envelope.</p></div></div><div class="transfer-file"><span class="file-type-icon">AES</span><div><b>{{ packageFile()?.name }}</b><small>{{ formatBytes(packageFile()?.size ?? 0) }} · JSON interoperable container · v2</small></div><button (click)="downloadPackage()">↓ DOWNLOAD .AES</button></div><div class="transfer-foot"><span>✓ HMAC-SHA256 protects the package metadata and ciphertext</span><span>✦ Passphrase is NOT stored inside the file</span></div>
          <details class="crypto-parameters"><summary>Inspect generated cryptographic parameters <span>OPEN PARAMETERS ↗</span></summary>
            <div class="parameter-grid"><div><label>MODE IV / COUNTER</label><code>{{ parsedPackage()?.ivB64 ?? 'NONE — ECB mode does not use an IV' }}</code><button [disabled]="!parsedPackage()?.ivB64" (click)="copyPackageValue(parsedPackage()?.ivB64, 'IV / Counter')">COPY VALUE</button></div><div><label>KEY WRAPPING</label><code>PBKDF2-HMAC-SHA256 · {{ parsedPackage()?.keyEnvelope?.iterations }} iterations → AES-256-GCM</code></div><div><label>PBKDF2 SALT · BASE64</label><code>{{ parsedPackage()?.keyEnvelope?.saltB64 }}</code></div><div><label>GCM NONCE · BASE64</label><code>{{ parsedPackage()?.keyEnvelope?.nonceB64 }}</code></div><div class="wide-parameter"><label>ENCRYPTED AES KEY ENVELOPE · BASE64</label><code>{{ parsedPackage()?.keyEnvelope?.wrappedKeyB64 }}</code></div><div><label>AUTHENTICATION</label><code>HKDF-SHA256 + HMAC-SHA256</code></div><div class="wide-parameter"><label>RGB SHA-256 DIGEST</label><code>{{ parsedPackage()?.image?.sha256 }}</code></div></div>
          </details><div class="share-warning"><b>SECURE SHARING TIP</b><p>Send the <strong>.aes file</strong> and its <strong>passphrase</strong> through two different channels (for example: file by email, passphrase by phone).</p></div></section>
        }

        <section class="decrypt-panel panel"><div class="decrypt-heading"><div><label>03 / DECRYPT</label><h2>Receive a package. Recover the pixels.</h2><p>Open any v2 package generated by this lab, unlock its AES key, authenticate, then decrypt.</p></div><div class="decrypt-emblem">⌑</div></div><div class="decrypt-grid"><label class="package-drop" for="packageInput"><input id="packageInput" type="file" accept=".aes,application/json" (change)="onPackageSelected($event)"><span class="package-upload-icon">⇧</span><b>{{ packageName() }}</b><small>{{ parsedPackage() ? 'Detected AES-256-' + parsedPackage()!.mode + ' · ' + parsedPackage()!.image.width + '×' + parsedPackage()!.image.height : 'Drop or choose a .aes package from your friend' }}</small><i>CHOOSE FILE ↗</i></label><div class="decrypt-controls"><label class="field-label" for="unlockPassword">PACKAGE PASSPHRASE</label><div class="password-box"><input id="unlockPassword" [type]="revealDecryptPassword() ? 'text' : 'password'" [value]="decryptPassword()" (input)="onDecryptPasswordInput($event)" placeholder="Enter the passphrase shared by the sender"><button (click)="toggleDecryptPassword()">{{ revealDecryptPassword() ? 'HIDE' : 'SHOW' }}</button></div><button class="secondary-action" [disabled]="!packageFile() || busy() || decryptPassword().length < 12" (click)="decrypt()">Unlock key · Decrypt · Verify <b>↙</b></button></div></div>
          @if (parsedPackage()) { <div class="package-details"><span>MODE <b>{{ parsedPackage()?.mode }}</b></span><span>PIXEL FORMAT <b>RGB8</b></span><span>IMAGE <b>{{ parsedPackage()?.image?.width }} × {{ parsedPackage()?.image?.height }}</b></span><span>KEY ENVELOPE <b>PBKDF2 + AES-GCM</b></span></div> }
          @if (verified() && recoveredUrl()) { <div class="decrypted-preview"><img [src]="recoveredUrl()" alt="Recovered image"><div><b>{{ parsedPackage()?.image?.name }} · recovered</b><small>{{ parsedPackage()?.image?.width }} × {{ parsedPackage()?.image?.height }} px · HMAC verified · SHA-256 matched</small></div><button (click)="downloadRecovered()">↓ SAVE PNG</button></div> }
          @if (verified()) { <div class="verified-banner"><span>✓</span><div><b>Authenticated and decrypted successfully</b><small>The unwrapped AES key, package HMAC, pixel length and SHA-256 digest all passed.</small></div></div> }
        </section>

        @if (notice(); as note) { <div class="notice bottom-notice" [class.error]="note.kind === 'error'" [class.success]="note.kind === 'success'" [class.info]="note.kind === 'info'"><span>{{ note.kind === 'error' ? '!' : note.kind === 'success' ? '✓' : 'i' }}</span><p>{{ note.text }}</p><button (click)="notice.set(null)">×</button></div> }

        <section class="activity-block"><div class="section-head"><div><label>SESSION ACTIVITY</label><h2>Recent operations</h2></div><span>{{ activity().length }} EVENTS</span></div>@if (activity().length) { <div class="activity-table"><div class="activity-header"><span>FILE</span><span>ACTION</span><span>MODE</span><span>TIME</span><span>RESULT</span></div>@for (item of activity(); track item.id) { <div class="activity-row"><b>{{ item.file }}</b><span>{{ item.action }}</span><span class="mode-pill">{{ item.mode }}</span><span>{{ item.time }}</span><small>{{ item.status }}</small></div> }</div> } @else { <div class="no-activity">◷ Your cryptographic operations will appear here.</div> }</section>
        <footer class="footer"><span>SCE 422e · AES ENCRYPTION & DECRYPTION</span><span>DESIGNED FOR UNDERSTANDING <b>✳</b></span></footer>
      </div>
    }

    @if (activeView() === 'circuits') {
      <div class="page alternate-page"><div class="eyebrow"><span></span> VISUAL CRYPTOGRAPHY <b>•</b> MODE ANATOMY</div><h1>Three modes.<br><em>Three circuits.</em></h1><p class="alt-lead">AES always has the same 128-bit block cipher at its centre. The mode controls how plaintext blocks are prepared and how ciphertext is produced.</p>
        <div class="mode-anatomies">
          <article class="anatomy-card ecb-anatomy"><header><small>01 / NO IV</small><b class="risk-label">PATTERN LEAK</b></header><h2>ECB</h2><p>Electronic Codebook</p><div class="anatomy-diagram"><div class="mini-stack"><i>P₁</i><i>P₂</i><i>P₃</i></div><span>→</span><div class="mini-stack aes-mini"><i>AES</i><i>AES</i><i>AES</i></div><span>→</span><div class="mini-stack cipher-mini"><i>C₁</i><i>C₂</i><i>C₃</i></div></div><div class="equation">Cᵢ = AESₖ(Pᵢ)</div><p class="anatomy-copy">Identical 128-bit plaintext blocks produce identical ciphertext blocks. In a raw-pixel image, the repeated white background can turn into repeated encrypted tiles — revealing the penguin's outline.</p><div class="anatomy-note danger-note">⚠ Never use ECB for sensitive images.</div></article>
          <article class="anatomy-card cbc-anatomy"><header><small>02 / RANDOM IV</small><b class="safe-label">CHAINED BLOCKS</b></header><h2>CBC</h2><p>Cipher Block Chaining</p><div class="anatomy-diagram"><div class="mini-stack"><i>P₁</i><i>P₂</i><i>P₃</i></div><span>→</span><div class="mini-stack xor-mini"><i>⊕ IV</i><i>⊕ C₁</i><i>⊕ C₂</i></div><span>→</span><div class="mini-stack cipher-mini"><i>C₁</i><i>C₂</i><i>C₃</i></div></div><div class="equation">Cᵢ = AESₖ(Pᵢ ⊕ Cᵢ₋₁)</div><p class="anatomy-copy">The first block is mixed with a random IV. Each later block is mixed with the previous ciphertext block. The dependency breaks the repeated-block pattern.</p><div class="anatomy-note">IV = fresh random 128-bit value · PKCS#7 padding</div></article>
          <article class="anatomy-card ctr-anatomy"><header><small>03 / COUNTER</small><b class="fast-label">STREAM-LIKE</b></header><h2>CTR</h2><p>Counter Mode</p><div class="anatomy-diagram"><div class="mini-stack count-mini"><i>CTR₁</i><i>CTR₂</i><i>CTR₃</i></div><span>→</span><div class="mini-stack aes-mini"><i>AES</i><i>AES</i><i>AES</i></div><span>→</span><div class="mini-stack cipher-mini"><i>KS₁ ⊕ P₁</i><i>KS₂ ⊕ P₂</i><i>KS₃ ⊕ P₃</i></div></div><div class="equation">Cᵢ = Pᵢ ⊕ AESₖ(CTRᵢ)</div><p class="anatomy-copy">AES encrypts a different counter block to create a keystream. XOR combines it with each pixel block. No padding is required, and blocks can be processed independently.</p><div class="anatomy-note">Unique initial 128-bit counter · no padding</div></article>
        </div>
        <section class="panel penguin-lesson"><div class="penguin-lesson-image"><img src="assets/instructor-images/image1.png" alt="Tux penguin test sample"></div><div class="penguin-lesson-copy"><label>THE FAMOUS ECB PENGUIN EFFECT</label><h2>Why does ECB reveal the picture?</h2><p>Look at the white background: large areas contain many repeated pixel groups. ECB encrypts the same 16-byte group into the same 16-byte ciphertext. When those bytes are visualized in their original positions, the overall block pattern remains statistically visible.</p><div class="lesson-equation"><span>Same 128-bit plaintext block</span><b>↓ AES with same key</b><span>Same ciphertext block</span></div><small>CBC and CTR use fresh per-encryption IV/counter values and do not produce that same repeated-block outline.</small></div></section>
        <section class="panel aes-rounds"><div><label>INSIDE THE AES BLOCK CIPHER</label><h2>What happens inside one AES round?</h2><p>AES-256 uses 14 rounds. Each round transforms the 128-bit state using these operations (the final round omits MixColumns).</p></div><div class="round-tiles"><span><b>01</b><strong>SubBytes</strong><small>Non-linear byte substitution</small></span><i>→</i><span><b>02</b><strong>ShiftRows</strong><small>Rotate the state rows</small></span><i>→</i><span><b>03</b><strong>MixColumns</strong><small>Mix each column</small></span><i>→</i><span><b>04</b><strong>AddRoundKey</strong><small>XOR round-key bytes</small></span></div></section>
        <div class="security-warning"><b>SECURITY REALITY CHECK</b><p>ECB, CBC and CTR are confidentiality modes, not authenticated-encryption modes. This updated package adds encrypt-then-MAC (HMAC-SHA256) for data and AES-GCM to protect the AES key with a passphrase. For new production designs, prefer an authenticated mode such as AES-GCM for the image data itself.</p></div>
      </div>
    }

    @if (activeView() === 'interoperability') {
      <div class="page alternate-page"><div class="eyebrow"><span></span> OPEN FORMAT · CROSS-TOOL COMPATIBILITY</div><h1>One file.<br><em>Any compatible tool.</em></h1><p class="alt-lead">Your friend does not need Angular or this website. The .aes file is a documented JSON container; independent Python code can unlock the key, authenticate the package, and decrypt the image.</p>
        <section class="interop-hero"><div class="interop-icon">⇄</div><div><label>TRANSFER FORMAT / VERSION 2</label><h2>SCE422E-AES-IMAGE</h2><p>Algorithm: AES-256 · Modes: ECB / CBC / CTR · Pixel data: RGB8 · Key protection: PBKDF2-HMAC-SHA256 + AES-256-GCM · Integrity: HKDF + HMAC-SHA256</p></div><span class="version-pill">V2</span></section>
        <section class="share-steps"><article><span>01</span><b>Sender</b><p>Encrypt the image, set a passphrase, and download the .aes package.</p></article><article><span>02</span><b>Transfer</b><p>Send the .aes file. Share its passphrase separately, never inside the same message.</p></article><article><span>03</span><b>Receiver</b><p>Use this lab or the independent Python script to verify and decrypt it.</p></article></section>
        <section class="panel interop-code"><div class="code-head"><div><label>INDEPENDENT PYTHON RECEIVER</label><h2>Decrypt outside Angular</h2></div><span>PYTHON 3.10+</span></div><pre><code>python -m pip install cryptography
python interop/decrypt_aes_image.py friend-image.aes --output recovered.png</code></pre><div class="code-foot"><span>✓ Uses Python cryptography (AES, PBKDF2, HKDF, HMAC)</span><a href="assets/interop/decrypt_aes_image.py" download>↓ Download Python decryptor</a></div></section>
        <section class="panel format-list"><div class="section-head"><div><label>WHAT IS INSIDE THE .AES FILE?</label><h2>Portable package fields</h2></div></div><div class="format-row"><code>format / version</code><span>Container identifier and schema version (2).</span></div><div class="format-row"><code>mode / padding</code><span>ECB, CBC or CTR; PKCS7 for ECB/CBC, none for CTR.</span></div><div class="format-row"><code>image</code><span>UTF-8 filename, MIME type, width, height, RGB8 size and SHA-256.</span></div><div class="format-row"><code>ivB64</code><span>Null for ECB; 16-byte IV/initial counter for CBC/CTR.</span></div><div class="format-row"><code>ciphertextB64</code><span>The actual AES-encrypted RGB pixel bytes.</span></div><div class="format-row"><code>keyEnvelope</code><span>Salt, nonce, PBKDF2 parameters and AES-GCM-wrapped 32-byte AES key.</span></div><div class="format-row"><code>authentication</code><span>HMAC-SHA256 tag over the canonical package header and ciphertext.</span></div></section>
        <section class="independent-note"><b>Important interoperability note</b><p>Any independent program can decrypt this format by following <code>docs/INTEROPERABILITY.md</code>. AES-CTR uses a 128-bit big-endian initial counter; the current images are far below the 2³²-block wrap limit. The passphrase is intentionally not stored in the .aes file.</p></section>
      </div>
    }
  </main>
</div>

```


## Angular component styles — `src/app/app.component.scss`

```scss
:host{display:block;min-height:100vh}.shell{min-height:100vh;display:flex;background:#f4f7fa;color:#172e47}.sidebar{width:250px;flex:0 0 250px;height:100vh;position:sticky;top:0;display:flex;flex-direction:column;padding:27px 18px 18px;background:#071b32;color:#dce7f0;overflow:auto}.brand{display:flex;align-items:center;gap:12px;padding:0 9px 36px;cursor:pointer}.brand-logo{width:34px;height:34px;border:1px solid #42d6ae88;border-radius:10px;padding:7px;display:grid;grid-template-columns:repeat(2,1fr);gap:3px;transform:rotate(-7deg)}.brand-logo i{background:#42d6ae;border-radius:2px}.brand-logo i:nth-child(2){opacity:.62}.brand-logo i:nth-child(3){opacity:.42}.brand>div{display:grid;gap:3px}.brand b{font-size:20px;letter-spacing:-.8px;color:#fff}.brand b span{color:#42d6ae}.brand small{font-size:8px;letter-spacing:1.05px;color:#8296aa;font-family:ui-monospace,monospace}.nav-caption{padding:0 10px 12px;color:#61778d;font:9px ui-monospace,monospace;letter-spacing:1.7px}.sidebar nav{display:grid;gap:6px}.sidebar nav button{border:0;background:transparent;color:#9eb0c1;padding:0 12px;height:45px;border-radius:8px;display:flex;align-items:center;gap:11px;text-align:left;font-size:12px;font-weight:650;transition:.18s}.sidebar nav button:hover{background:#ffffff0c;color:#fff}.sidebar nav button.active{background:#42d6ae1c;color:#61dfbb;box-shadow:inset 2px 0 #42d6ae}.sidebar nav button b{margin-left:auto;font:9px ui-monospace,monospace;color:#71869b}.sidebar nav button.active b{color:#42d6ae}.nav-icon{font-size:18px;width:19px;text-align:center}.side-spacer{flex:1;min-height:38px}.sidebar-callout{padding:16px 14px;background:#ffffff0a;border:1px solid #ffffff12;border-radius:11px;margin:0 1px 21px}.callout-glyph{width:27px;height:27px;border-radius:8px;display:grid;place-items:center;background:#42d6ae20;color:#5adab8;margin-bottom:12px}.sidebar-callout>b{font:700 12px/1.5 system-ui,sans-serif;color:#f1f7fa}.sidebar-callout p{font-size:10px;line-height:1.7;color:#91a5b8;margin:7px 0 13px}.sidebar-callout button{border:0;background:none;color:#5adbb8;font-size:10px;font-weight:750;padding:0}.sidebar-callout button span{margin-left:5px}.side-status{font:8px ui-monospace,monospace;letter-spacing:.55px;color:#7990a5;display:flex;align-items:center;gap:8px}.side-status small{margin-left:auto;color:#536d84}.pulse-dot,.secure i,.ok-chip i,.tiny-green-dot{width:7px;height:7px;border-radius:50%;background:#42d6ae;display:inline-block;box-shadow:0 0 0 4px #42d6ae18}.main{min-width:0;flex:1}.topbar{height:67px;background:#fff;border-bottom:1px solid #e8edf2;padding:0 46px;display:flex;justify-content:space-between;align-items:center}.crumb{font-size:11px;color:#8a9aab}.crumb span{padding:0 8px;color:#bec8d1}.crumb b{color:#314960}.top-right{display:flex;align-items:center;gap:20px}.secure{display:flex;align-items:center;gap:8px;font-size:10px;color:#8495a5}.secure i{width:6px;height:6px;box-shadow:none}.term-chip{background:#f4f7f9;border:1px solid #e7edf1;border-radius:5px;padding:8px 10px;font:8px ui-monospace,monospace;letter-spacing:.65px;color:#71849a}.term-chip b{color:#a7b3bf;font-weight:500;margin-left:5px}.page{max-width:1530px;margin:0 auto;padding:40px 46px 26px}.hero{display:flex;align-items:center;justify-content:space-between;min-height:183px}.eyebrow{display:flex;align-items:center;gap:9px;color:#8293a5;font:9px ui-monospace,monospace;letter-spacing:1.4px}.eyebrow>span{width:22px;height:1px;background:#32c69d}.eyebrow>b{color:#37c49b}.hero h1,.alternate-page h1{font-size:clamp(39px,4.2vw,53px);line-height:1.04;letter-spacing:-2.8px;color:#122b45;margin:15px 0 12px;font-weight:820}.hero h1 em,.alternate-page h1 em{font-style:normal;color:#159c79}.hero-copy>p{max-width:610px;color:#8293a4;font-size:12px;line-height:1.85;margin:0}.hero-tags{display:flex;gap:6px;margin-top:16px}.hero-tags span{font:8px ui-monospace,monospace;padding:5px 8px;background:#eaf0f4;color:#60768b;border-radius:4px}.hero-tags .tag-green{background:#e8f8f2;color:#159d7a}.hero-art{position:relative;width:275px;height:185px;flex:0 0 275px;margin-right:28px}.hero-orbit{position:absolute;border:1px solid #20b78f26;border-radius:50%;transform:rotate(-24deg)}.orbit-a{width:230px;height:120px;left:15px;top:32px}.orbit-b{width:160px;height:187px;left:50px;top:0;transform:rotate(53deg);border-color:#8d82ee2e}.hero-chip{position:absolute;left:96px;top:49px;width:86px;height:86px;border-radius:24px;background:linear-gradient(145deg,#124b68,#071b32);box-shadow:0 18px 36px #071b3240,inset 1px 1px #ffffff30;color:#5bdfbb;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-8deg);animation:chipFloat 4s ease-in-out infinite}.hero-chip>span{font-size:32px;line-height:28px}.hero-chip>b{font-size:10px;letter-spacing:2px}.hero-chip>small{font:7px ui-monospace,monospace;opacity:.7}.hero-node{position:absolute;background:#fff;border:1px solid #e6edf1;box-shadow:0 8px 24px #102e4710;border-radius:6px;padding:6px 8px;color:#70849a;font:8px ui-monospace,monospace}.node-a{left:0;top:42px}.node-b{right:0;top:91px;color:#149a78}.node-c{left:70px;bottom:1px;color:#8a80db}.hero-trace{position:absolute;border-top:1px dashed #44cba6;opacity:.8}.trace-a{width:28px;left:65px;top:70px;transform:rotate(18deg)}.trace-b{width:28px;right:43px;top:106px;transform:rotate(-18deg)}@keyframes chipFloat{0%,100%{transform:translateY(0) rotate(-8deg)}50%{transform:translateY(-7px) rotate(-5deg)}}.notice{display:flex;align-items:center;gap:10px;padding:10px 13px;border:1px solid #dfece7;background:#f2fbf6;border-radius:8px;color:#3d806c;margin:12px 0 16px}.notice>span{width:19px;height:19px;border-radius:50%;background:#dff5e9;display:grid;place-items:center;font-size:11px;font-weight:800}.notice p{font-size:10px;margin:0;line-height:1.5}.notice button{margin-left:auto;border:0;background:none;color:inherit;font-size:17px}.notice.error{background:#fff5f4;border-color:#f0d8d6;color:#a75050}.notice.error>span{background:#f9e3e1}.notice.info{background:#f1f8fc;border-color:#dbeaf3;color:#4b7890}.notice.info>span{background:#e0f0f7}.stats{display:grid;grid-template-columns:repeat(4,1fr);margin:18px 0 36px;background:#fff;border:1px solid #e7edf2;border-radius:10px;box-shadow:0 5px 18px #102e4707}.stats>div{display:flex;align-items:center;gap:12px;padding:17px 19px;border-right:1px solid #edf1f4}.stats>div:last-child{border:0}.stat-icon{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:17px}.stat-icon.mint{background:#e8f8f2;color:#14a17c}.stat-icon.violet{background:#f0efff;color:#877fe0}.stat-icon.gold{background:#fff5e7;color:#c58d3f}.stat-icon.blue{background:#eaf3fa;color:#5d8aac}.stats p{margin:0;display:grid;gap:4px}.stats p b{font-size:15px;letter-spacing:-.4px;color:#1b344f}.stats p small{font:8px ui-monospace,monospace;letter-spacing:.65px;color:#96a5b3}.section-head{display:flex;justify-content:space-between;align-items:end;margin:0 0 15px}.section-head label,.circuit-head label,.decrypt-heading label,.transfer-intro label,.interop-hero label,.code-head label,.penguin-lesson-copy label,.aes-rounds label{font:9px ui-monospace,monospace;color:#19a27d;letter-spacing:1.35px}.section-head h2,.circuit-head h2,.decrypt-heading h2{font-size:21px;letter-spacing:-.7px;margin:5px 0 0;color:#1a334d}.section-head p,.decrypt-heading p{font-size:10px;color:#91a0af;margin:5px 0 0}.quiet-btn{border:0;background:none;color:#8c9aaa;font-size:10px;font-weight:650;padding:7px}.quiet-btn:hover{color:#159d7a}.sample-row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:11px;margin-bottom:17px}.sample-card{height:76px;border:1px solid #e6edf2;background:#fff;border-radius:8px;padding:8px 11px;display:flex;align-items:center;gap:11px;text-align:left;transition:.18s;min-width:0}.sample-card:hover{border-color:#91dbc4;transform:translateY(-1px);box-shadow:0 8px 20px #1a87681a}.sample-card>img{width:48px;height:57px;object-fit:contain;background:#f7f9fa;border-radius:5px;padding:2px}.sample-card>span:not(.upload-plus){display:grid;gap:5px;min-width:0}.sample-card span b{font-size:10px;color:#344d65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sample-card span small{font-size:8px;color:#9aa8b5}.sample-card>i{font:8px ui-monospace,monospace;font-style:normal;color:#1aa07c;margin-left:auto;white-space:nowrap}.custom-upload{cursor:pointer;border-style:dashed;background:#fbfcfd}.custom-upload input{display:none}.upload-plus{width:43px;height:43px;border-radius:10px;background:#edf8f4;display:grid;place-items:center;color:#19a17d;font-size:25px;flex:0 0 auto}.workspace-grid{display:grid;grid-template-columns:1fr 1.08fr;gap:14px}.panel{background:#fff;border:1px solid #e7edf2;border-radius:10px;box-shadow:0 5px 18px #102e4707}.image-panel,.config-panel{padding:18px 19px;min-width:0}.panel-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}.panel-title>div{display:flex;align-items:center;gap:10px}.step{width:27px;height:27px;display:grid;place-items:center;background:#e8f8f2;border-radius:7px;color:#159c78;font:10px ui-monospace,monospace}.panel-title h3{margin:0 0 3px;color:#28435d;font-size:12px}.panel-title small{font-size:9px;color:#99a7b4}.panel-tag{font:8px ui-monospace,monospace;color:#a3b0bb;letter-spacing:.7px}.aes-badge{font:8px ui-monospace,monospace;color:#159c78;background:#effaf5;border:1px solid #d5f0e5;border-radius:4px;padding:6px 8px}.photo-stage{height:232px;background:#f3f6f8;border-radius:7px;display:grid;place-items:center;overflow:hidden}.photo-stage img{width:100%;height:100%;object-fit:contain}.file-info{display:flex;justify-content:space-between;gap:10px;margin-top:9px;font-size:9px;color:#8899a9}.file-info b{font-weight:650;color:#536b81;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.image-foot{display:flex;align-items:center;gap:7px;border-top:1px solid #eef2f5;margin-top:12px;padding-top:10px;color:#96a5b1;font-size:8px}.tiny-green-dot{width:5px;height:5px;box-shadow:none}.empty-preview{height:232px;border:1px dashed #d6e0e7;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fafcfd}.empty-img{width:47px;height:47px;border-radius:13px;background:#edf7f3;color:#20a37f;display:grid;place-items:center;font-size:22px;margin-bottom:9px}.empty-preview>b{font-size:11px;color:#536a80}.empty-preview>small{font-size:9px;color:#a0acb7;margin-top:5px}.field-label{font:8px ui-monospace,monospace;letter-spacing:.85px;color:#73879a;display:flex;justify-content:space-between;margin-bottom:8px}.field-label small{font-size:7px;color:#acb8c2}.mode-picker{display:grid;gap:6px}.mode-picker>button{width:100%;display:flex;align-items:center;gap:9px;text-align:left;padding:8px 10px;border:1px solid #e8edf1;border-radius:6px;background:#fff;transition:.15s}.mode-picker>button:hover{border-color:#b9e8d9}.mode-picker>button.chosen{border-color:#43caa3;background:#f4fcf8;box-shadow:inset 0 0 0 1px #42d6ae20}.radio{width:13px;height:13px;border:1px solid #c7d2dc;border-radius:50%;display:grid;place-items:center;flex:0 0 auto}.radio i{width:6px;height:6px;border-radius:50%;background:#16a37f;opacity:0}.chosen .radio{border-color:#16a37f}.chosen .radio i{opacity:1}.mode-name{display:grid;gap:2px}.mode-name b{font:700 10px ui-monospace,monospace;color:#304c66}.mode-name small{font-size:8px;color:#99a7b4}.mode-tag{margin-left:auto;color:#99a7b4;font:7px ui-monospace,monospace;background:#f3f6f8;border-radius:4px;padding:5px 6px}.mode-picker .chosen .mode-tag{background:#e4f7ee;color:#169c78}.mode-tag.warn{background:#fff4ea;color:#c68c48}.mode-summary{min-height:39px;display:flex;gap:7px;margin:9px 0 12px;color:#8798a8;font-size:8px;line-height:1.55}.info-dot{width:13px;height:13px;flex:0 0 auto;border:1px solid #c6d3dd;border-radius:50%;display:grid;place-items:center;font:9px Georgia;color:#8798a8}.label-row{display:flex;justify-content:space-between;align-items:center}.generate-pass{border:0;background:none;color:#159c78;font-size:8px;font-weight:750;padding:0 0 8px}.password-box{height:36px;border:1px solid #e2eaf0;border-radius:6px;display:flex;align-items:center;padding:0 5px 0 9px;background:#fbfcfd}.password-box input{flex:1;min-width:0;border:0;outline:none!important;background:transparent;font:10px ui-monospace,monospace;color:#526b80}.password-box input::placeholder{font:9px system-ui;color:#b1bcc6}.password-box button{border:0;background:none;color:#8193a5;font:8px ui-monospace,monospace;padding:7px}.key-protect-note{display:flex;align-items:center;gap:7px;color:#82998f;font-size:8px;margin:8px 0 12px;line-height:1.4}.key-protect-note span{color:#16a17c;font-size:12px}.primary-action{width:100%;height:40px;border:0;border-radius:6px;background:linear-gradient(100deg,#49d9b0,#2dc49b);color:#082e35;display:flex;justify-content:center;align-items:center;gap:12px;font-size:10px;font-weight:800;box-shadow:0 7px 16px #2ac49b26;transition:.2s}.primary-action:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 10px 18px #2ac49b38}.primary-action:disabled,.secondary-action:disabled{opacity:.45;cursor:not-allowed}.primary-action b{font-size:15px}.secure-caption{text-align:center;color:#9fadb9;font-size:7px;margin-top:8px}.secure-caption:first-letter{color:#1aab82}.circuit-panel{padding:19px 21px;margin-top:17px;overflow:hidden}.circuit-head{display:flex;justify-content:space-between;align-items:start}.circuit-head h2{font-size:18px}.circuit-head p{font-size:9px;color:#8a9baa;margin:4px 0 0}.flow-status{font:8px ui-monospace,monospace;color:#94a3b1;display:flex;align-items:center;gap:7px;padding:6px 8px;border:1px solid #e9eef2;border-radius:30px}.flow-status i{width:6px;height:6px;background:#bdc8d0;border-radius:50%}.flow-status.running{color:#159d7a;border-color:#cfeee2;background:#f3fcf8}.flow-status.running i{background:#2bbf95;box-shadow:0 0 0 4px #42d6ae22;animation:pulse 1s infinite}@keyframes pulse{50%{box-shadow:0 0 0 7px #42d6ae0b}}.progress-track{height:3px;background:#edf2f5;border-radius:4px;margin:13px 0 16px;overflow:hidden}.progress-track span{height:100%;display:block;background:linear-gradient(90deg,#29bc91,#8ce5c7);transition:width .35s ease}.circuit-flow{display:flex;justify-content:center;align-items:center;gap:20px;min-height:155px;position:relative;padding:0 10px 12px}.flow-column{display:flex;flex-direction:column;align-items:center;gap:7px;min-width:76px}.flow-column>small,.xor-column>small{font:7px ui-monospace,monospace;letter-spacing:.65px;color:#99a9b6;margin-bottom:1px;white-space:nowrap}.block,.aes-block,.xor-node{width:54px;height:25px;border:1px solid #dbe5eb;border-radius:5px;display:grid;place-items:center;font:10px ui-monospace,monospace;position:relative;transition:.25s}.pblock{background:#f1f5fa;color:#607c96}.cblock{background:#e5f8f0;color:#139b77;border-color:#c4eadb}.aes-block{width:60px;height:25px;background:#0d3451;color:#69e0bd;border-color:#17445e;box-shadow:0 4px 10px #0e345114}.flow-arrows{display:flex;flex-direction:column;gap:10px;color:#9eb0bf;font-size:15px}.flow-arrows i{font-style:normal;line-height:25px}.flow-running .pblock{animation:moveBlock 1.25s ease-in-out infinite}.flow-running .pblock:nth-of-type(3){animation-delay:.15s}.flow-running .pblock:nth-of-type(4){animation-delay:.3s}.flow-running .aes-block{animation:aesGlow 1.4s ease-in-out infinite}.flow-running .cblock{animation:cipherGlow 1.4s ease-in-out infinite .35s}@keyframes moveBlock{0%,100%{transform:translateX(0);box-shadow:none}45%{transform:translateX(8px);box-shadow:0 5px 12px #42d6ae30}}@keyframes aesGlow{0%,100%{box-shadow:0 0 0 #42d6ae00}50%{box-shadow:0 0 18px #42d6ae55;border-color:#42d6ae}}@keyframes cipherGlow{0%,100%{transform:scale(1)}50%{transform:scale(1.07);background:#c9f3e4}}.leak-stamp{position:absolute;right:8px;bottom:0;color:#bd7b39;background:#fff6e8;border:1px solid #f4e3c9;border-radius:4px;padding:5px 7px;font:7px ui-monospace,monospace;letter-spacing:.5px}.cbc-flow{gap:15px}.xor-column{display:flex;flex-direction:column;align-items:center;gap:7px}.xor-node{background:#fff8e9;color:#b88740;border-color:#f1e0c3;width:58px}.xor-node small{font:7px ui-monospace,monospace}.iv-callout{position:absolute;bottom:0;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;white-space:nowrap}.iv-callout b{font:7px ui-monospace,monospace;color:#b58a48}.iv-callout small{font-size:7px;color:#a5b1bc}.counter{background:#f3efff;color:#837bd3;border-color:#e0dbff}.stream{background:#eef5ff;color:#5283aa;border-color:#dceaf7}.ctr-flow{gap:12px}.round-strip{border-top:1px solid #edf1f4;padding:12px 4px 4px;display:flex;align-items:center;gap:22px}.round-strip>small{font:7px ui-monospace,monospace;letter-spacing:.65px;color:#9ba9b5;white-space:nowrap}.round-strip>div{display:flex;align-items:center;gap:11px;flex-wrap:wrap}.round-strip span{font:7px ui-monospace,monospace;color:#a4b0ba;border:1px solid #e9eef2;border-radius:4px;padding:5px 7px}.round-strip span b{font:700 8px system-ui;color:#71879a;margin-left:4px}.round-strip span.round-active{background:#e9f9f2;border-color:#bdebd9;color:#159d78;box-shadow:0 0 12px #42d6ae22}.round-strip span.round-active b{color:#128b6c}.round-strip i{font-style:normal;color:#bdc8d0;font-size:10px}.circuit-legend{display:flex;gap:16px;justify-content:flex-end;margin-top:10px}.circuit-legend span{font-size:7px;color:#9ba9b5;display:flex;align-items:center;gap:5px}.circuit-legend i{width:7px;height:7px;border-radius:2px}.legend-plain{background:#91a8bf}.legend-aes{background:#0d3451}.legend-cipher{background:#44c99f}.legend-iv{background:#e5bb6e}.result-heading{margin-top:33px}.ok-chip{font:7px ui-monospace,monospace;color:#199b78;background:#effaf5;border-radius:30px;padding:7px 9px;display:flex;gap:6px;align-items:center}.ok-chip i{width:5px;height:5px;box-shadow:none}.result-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.result-card{background:#fff;border:1px solid #e6edf2;border-radius:9px;padding:11px;min-width:0}.result-title{display:flex;justify-content:space-between;align-items:center;margin-bottom:9px}.result-title b{font:8px ui-monospace,monospace;color:#526a80;letter-spacing:.4px}.result-title span{font:7px ui-monospace,monospace;color:#9eacb8}.result-image{height:183px;border-radius:6px;background:#f0f3f6;display:grid;place-items:center;overflow:hidden;position:relative}.result-image img{width:100%;height:100%;object-fit:contain}.cipher-card .result-image{background:#13263a}.cipher-card .result-image img{image-rendering:pixelated}.result-image>label{position:absolute;left:8px;bottom:8px;background:#071b32cc;color:#77e1c2;border-radius:3px;padding:5px 6px;font:7px ui-monospace,monospace;letter-spacing:.6px}.recovered-image{border:1px dashed #bee6d6;background:#f4fbf7}.awaiting{display:flex;flex-direction:column;align-items:center;gap:8px;color:#9bb2a8}.awaiting b{font-size:26px;color:#28a984}.awaiting small{font-size:8px}.result-meta{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:9px;font-size:8px;color:#8799aa}.result-meta b{font-weight:650;color:#4d647a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.result-meta button{border:0;background:none;padding:0;color:#159d7a;font:8px ui-monospace,monospace;white-space:nowrap}.transfer-panel{padding:17px 18px;margin-top:13px}.transfer-intro{display:flex;gap:11px;align-items:start}.transfer-icon{width:34px;height:34px;border-radius:9px;background:#ebf8f3;color:#159d7a;display:grid;place-items:center;font-size:21px;flex:0 0 auto}.transfer-intro h3{font-size:13px;color:#2d4962;margin:4px 0}.transfer-intro p{font-size:9px;line-height:1.6;color:#8a9bab;margin:0;max-width:750px}.transfer-file{display:flex;align-items:center;gap:11px;background:#f8fafb;border:1px solid #edf1f3;border-radius:7px;padding:9px;margin-top:13px}.file-type-icon{width:36px;height:38px;border-radius:6px;display:grid;place-items:center;background:#e5f7ef;color:#159b77;font:9px ui-monospace,monospace}.transfer-file>div{min-width:0;flex:1;display:grid;gap:4px}.transfer-file>div b{font-size:9px;color:#435d73;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.transfer-file>div small{font-size:8px;color:#9eabb7}.transfer-file button{border:1px solid #bde8d9;background:#eef9f4;color:#159b78;border-radius:5px;padding:8px 10px;font:8px ui-monospace,monospace;white-space:nowrap}.transfer-foot{display:flex;justify-content:space-between;gap:8px;margin-top:9px;color:#689985;font-size:8px}.transfer-foot span:last-child{color:#9eabb7}.share-warning{margin-top:12px;padding:10px 12px;background:#fff8eb;border:1px solid #f2e7d4;border-radius:6px}.share-warning b{font:7px ui-monospace,monospace;color:#ae8549;letter-spacing:.6px}.share-warning p{margin:4px 0 0;font-size:8px;color:#a18b68;line-height:1.6}.share-warning strong{color:#8f713f}.decrypt-panel{padding:20px;margin-top:30px}.decrypt-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:15px}.decrypt-heading h2{font-size:19px}.decrypt-emblem{width:43px;height:43px;border-radius:13px;background:#eef8f4;color:#1aa17d;display:grid;place-items:center;font-size:25px}.decrypt-grid{display:grid;grid-template-columns:1fr 1fr;gap:13px}.package-drop{min-height:109px;border:1px dashed #cbd9e2;border-radius:7px;background:#fafcfd;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;cursor:pointer}.package-drop:hover{border-color:#50cba6;background:#f5fcf8}.package-drop input{display:none}.package-upload-icon{font-size:22px;color:#1aa17d}.package-drop b{max-width:85%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;color:#506981}.package-drop small{font-size:8px;color:#9cabb8}.package-drop i{font:7px ui-monospace,monospace;color:#159b77;font-style:normal;margin-top:3px}.decrypt-controls{display:flex;flex-direction:column;justify-content:center}.decrypt-controls .field-label{margin-bottom:7px}.secondary-action{height:36px;margin-top:9px;border:0;border-radius:6px;background:#102e4c;color:#fff;font-size:9px;font-weight:750}.secondary-action:hover:not(:disabled){background:#174567}.secondary-action b{margin-left:8px;font-size:14px}.package-details{display:flex;flex-wrap:wrap;gap:19px;border-top:1px solid #edf1f4;margin-top:14px;padding-top:12px}.package-details span{font:7px ui-monospace,monospace;color:#9eabb8}.package-details b{color:#60798e;margin-left:5px}.verified-banner{display:flex;align-items:center;gap:11px;background:#effaf5;border:1px solid #d2eee2;border-radius:7px;padding:10px 12px;margin-top:13px}.verified-banner>span{width:27px;height:27px;display:grid;place-items:center;background:#d9f4e8;color:#159b77;border-radius:50%;font-weight:800}.verified-banner div{flex:1;display:grid;gap:3px}.verified-banner div b{font-size:9px;color:#28775f}.verified-banner div small{font-size:8px;color:#7a9c8d}.verified-banner button{border:0;background:transparent;color:#159b77;font:8px ui-monospace,monospace;white-space:nowrap}.bottom-notice{margin-top:14px}.activity-block{margin-top:30px}.activity-block>.section-head{align-items:center}.activity-block>.section-head>span{font:8px ui-monospace,monospace;color:#9caab6}.activity-table{border:1px solid #e7edf2;border-radius:8px;background:#fff;overflow:hidden}.activity-header,.activity-row{display:grid;grid-template-columns:2fr .85fr .6fr .65fr 1.4fr;gap:12px;align-items:center;padding:10px 14px}.activity-header{background:#fafcfd;border-bottom:1px solid #edf1f4;font:7px ui-monospace,monospace;color:#9eabb7;letter-spacing:.7px}.activity-row{border-bottom:1px solid #f0f3f5;font-size:8px;color:#7d8fa1}.activity-row:last-child{border:0}.activity-row>b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#435d74;font-size:9px}.activity-row small{color:#189b77;font-size:8px}.mode-pill{padding:4px 6px;border-radius:4px;background:#eef4f7;color:#56738a;font:7px ui-monospace,monospace;width:max-content}.no-activity{height:65px;display:grid;place-items:center;background:#fff;border:1px dashed #dfe7ed;border-radius:8px;color:#9caab6;font-size:9px}.footer{display:flex;justify-content:space-between;border-top:1px solid #e5ebf0;margin-top:35px;padding-top:16px;color:#a1aeb9;font:7px ui-monospace,monospace;letter-spacing:.6px}.footer b{color:#29bd91;margin-left:4px;font-size:11px}
/* Secondary views */
.alternate-page{padding-top:51px}.alternate-page h1{margin-top:17px}.alt-lead{font-size:12px;line-height:1.8;color:#8394a5;max-width:760px;margin:0 0 25px}.mode-anatomies{display:grid;grid-template-columns:repeat(3,1fr);gap:13px}.anatomy-card{background:#fff;border:1px solid #e7edf2;border-radius:10px;padding:18px;box-shadow:0 5px 18px #102e4707}.anatomy-card header{display:flex;justify-content:space-between;align-items:center}.anatomy-card header small{font:8px ui-monospace,monospace;color:#9aa9b6}.anatomy-card header b{font:7px ui-monospace,monospace;padding:5px 6px;border-radius:4px}.risk-label{background:#fff1e9;color:#c27d4c}.safe-label{background:#eaf8f1;color:#159b78}.fast-label{background:#f0efff;color:#8178ce}.anatomy-card h2{font-size:26px;letter-spacing:-1px;color:#1c3650;margin:15px 0 0}.anatomy-card>p{font-size:9px;color:#91a0af;margin:2px 0 14px}.anatomy-diagram{display:flex;align-items:center;justify-content:center;gap:8px;background:#f7fafb;border:1px solid #edf2f5;border-radius:7px;padding:12px 6px}.anatomy-diagram>span{color:#a4b2be;font-size:13px}.mini-stack{display:grid;gap:4px}.mini-stack i{width:54px;height:22px;display:grid;place-items:center;background:#e9f0f6;color:#627c94;border:1px solid #dce5ec;border-radius:4px;font:8px ui-monospace,monospace;font-style:normal}.aes-mini i{background:#103753;color:#73ddbc;border-color:#204d69}.cipher-mini i{background:#e4f7ee;color:#159b77;border-color:#c9ecdc}.xor-mini i{background:#fff7e8;color:#ad8446;border-color:#f0e2c7}.count-mini i{background:#f0efff;color:#8178ce;border-color:#e0ddff}.equation{font:9px ui-monospace,monospace;color:#425f78;padding:9px 0;border-bottom:1px solid #edf1f4;margin-bottom:9px}.anatomy-copy{font-size:9px!important;line-height:1.75;color:#8798a8!important;min-height:94px}.anatomy-note{font-size:8px;color:#789487;background:#f0faf5;padding:8px;border-radius:5px}.danger-note{background:#fff6ef;color:#b77d4e}.penguin-lesson{display:grid;grid-template-columns:180px 1fr;gap:23px;padding:20px;margin-top:18px;align-items:center}.penguin-lesson-image{height:190px;background:#f2f5f7;border-radius:7px;display:grid;place-items:center;overflow:hidden}.penguin-lesson-image img{height:100%;max-width:100%;object-fit:contain}.penguin-lesson-copy h2,.aes-rounds h2,.interop-hero h2,.code-head h2{font-size:19px;color:#1b3550;letter-spacing:-.6px;margin:6px 0}.penguin-lesson-copy>p{font-size:10px;line-height:1.8;color:#8798a8;margin:0}.lesson-equation{display:flex;align-items:center;gap:12px;margin:12px 0}.lesson-equation span{font:8px ui-monospace,monospace;padding:7px 9px;border-radius:4px;background:#edf3f7;color:#59748c}.lesson-equation b{font-size:8px;color:#a8b4bf}.penguin-lesson-copy>small{font-size:8px;color:#9baab6}.aes-rounds{padding:20px;margin-top:17px}.aes-rounds>div:first-child>p{font-size:9px;color:#8d9dac;margin:5px 0 15px}.round-tiles{display:flex;align-items:stretch;gap:9px}.round-tiles>span{flex:1;display:grid;gap:5px;padding:11px;background:#f8fafb;border:1px solid #eaf0f3;border-radius:6px}.round-tiles>span>b,.round-tiles>span>b{font:8px ui-monospace,monospace;color:#159d79}.round-tiles strong{font-size:9px;color:#49637b}.round-tiles small{font-size:7px;color:#99a8b6}.round-tiles>i{align-self:center;color:#b1bdc6;font-style:normal}.security-warning,.independent-note{background:#fff7eb;border:1px solid #f1e4ce;border-radius:8px;margin-top:16px;padding:13px 15px}.security-warning>b,.independent-note>b{font:8px ui-monospace,monospace;color:#a47c3d;letter-spacing:.6px}.security-warning p,.independent-note p{font-size:9px;line-height:1.75;color:#9d8967;margin:5px 0 0}.interop-hero{display:flex;align-items:center;gap:15px;background:#0c2947;color:#d8e6ef;border-radius:11px;padding:21px;position:relative;overflow:hidden}.interop-hero:after{content:'AES';position:absolute;right:40px;top:-35px;font-size:120px;font-weight:900;color:#ffffff08;pointer-events:none}.interop-icon{width:49px;height:49px;display:grid;place-items:center;background:#42d6ae20;border:1px solid #42d6ae50;color:#57dfbb;border-radius:13px;font-size:26px}.interop-hero>div:nth-child(2){flex:1;position:relative;z-index:1}.interop-hero label{color:#61d9b7}.interop-hero h2{color:#fff;font-size:20px;margin:5px 0}.interop-hero p{font-size:9px;color:#a8bac9;line-height:1.7;margin:0;max-width:760px}.version-pill{position:absolute;right:20px;top:17px;font:8px ui-monospace,monospace;color:#5bdbb7;border:1px solid #42d6ae66;border-radius:4px;padding:5px}.share-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:11px;margin:14px 0}.share-steps article{background:#fff;border:1px solid #e7edf2;border-radius:8px;padding:14px}.share-steps article>span{font:9px ui-monospace,monospace;color:#1ba27d}.share-steps article>b{display:block;font-size:11px;color:#3d5871;margin:7px 0 4px}.share-steps article>p{font-size:9px;line-height:1.7;color:#8d9cab;margin:0}.interop-code{padding:19px}.code-head{display:flex;justify-content:space-between;align-items:center}.code-head h2{font-size:17px}.code-head>span{font:8px ui-monospace,monospace;color:#8c9eac;background:#f4f7f9;padding:6px 8px;border-radius:4px}.interop-code pre{background:#071b32;color:#b9f1dc;border-radius:7px;padding:16px;overflow:auto;font:10px/1.8 ui-monospace,monospace;margin:12px 0 0}.code-foot{display:flex;justify-content:space-between;gap:8px;margin-top:10px;font-size:8px;color:#7b9b8e}.code-foot a{color:#159b78;text-decoration:none;font-weight:750}.format-list{padding:18px;margin-top:14px}.format-list .section-head{margin-bottom:10px}.format-list .section-head h2{font-size:18px}.format-row{display:grid;grid-template-columns:160px 1fr;gap:14px;padding:10px 4px;border-top:1px solid #edf1f4;align-items:center}.format-row code{font:8px ui-monospace,monospace;color:#159c79}.format-row span{font-size:9px;color:#8495a5}.independent-note{background:#f1f9fd;border-color:#dcebf3}.independent-note>b{color:#4b7f99}.independent-note p{color:#7d97a7}.independent-note code{font:8px ui-monospace,monospace}
@media(max-width:1180px){.sidebar{width:220px;flex-basis:220px}.page{padding-left:28px;padding-right:28px}.topbar{padding:0 28px}.hero-art{margin-right:0;transform:scale(.88);transform-origin:right center;margin-left:-25px}.stats>div{padding:14px 12px}.workspace-grid{gap:10px}.image-panel,.config-panel{padding:15px}.circuit-flow{gap:12px}.anatomy-card{padding:14px}}
@media(max-width:900px){.sidebar{width:68px;flex-basis:68px;padding:22px 9px 15px}.brand{padding:0 8px 34px}.brand>div,.nav-caption,.sidebar nav button:not(.active) b,.sidebar nav button b,.sidebar nav button{font-size:0}.sidebar nav button{justify-content:center;padding:0}.sidebar nav button .nav-icon{font-size:19px}.sidebar nav button.active{font-size:0}.sidebar-callout,.side-status small{display:none}.side-status{justify-content:center}.hero-art{transform:scale(.78);margin-left:-52px}.stats{grid-template-columns:repeat(2,1fr)}.stats>div:nth-child(2){border-right:0}.stats>div:nth-child(-n+2){border-bottom:1px solid #edf1f4}.workspace-grid{grid-template-columns:1fr}.photo-stage,.empty-preview{height:210px}.mode-anatomies{grid-template-columns:1fr}.anatomy-copy{min-height:0}.mode-anatomies .anatomy-card{padding:18px}.anatomy-diagram{max-width:440px}.penguin-lesson{grid-template-columns:145px 1fr}.round-tiles{flex-wrap:wrap}.round-tiles>span{min-width:40%}}
@media(max-width:680px){.topbar{height:56px;padding:0 14px}.secure{display:none}.term-chip{font-size:7px}.page{padding:27px 14px 22px}.hero{min-height:0}.hero h1,.alternate-page h1{font-size:37px;letter-spacing:-1.9px}.hero-copy>p{font-size:11px}.hero-art{display:none}.stats{margin:19px 0 28px}.stats>div{padding:12px 9px;gap:8px}.stat-icon{width:29px;height:29px}.stats p b{font-size:12px}.stats p small{font-size:6px;letter-spacing:.35px}.section-head h2,.circuit-head h2{font-size:18px}.section-head p{font-size:8px}.sample-row{grid-template-columns:1fr 1fr}.sample-card{height:68px;padding:6px}.sample-card>img{width:39px;height:53px}.sample-card span b{font-size:8px}.sample-card span small{font-size:7px}.sample-card>i{font-size:7px}.custom-upload{grid-column:1/3}.workspace-grid{grid-template-columns:1fr}.config-panel,.image-panel{padding:14px}.photo-stage,.empty-preview{height:190px}.circuit-panel{padding:14px 10px}.circuit-head h2{font-size:16px}.circuit-head p{font-size:8px}.circuit-flow{gap:5px;padding-left:0;padding-right:0;min-height:140px}.flow-column{min-width:50px;gap:6px}.flow-column>small,.xor-column>small{font-size:6px;letter-spacing:0}.block,.aes-block,.xor-node{width:42px;height:22px;font-size:8px}.flow-arrows{font-size:11px;gap:8px}.leak-stamp{font-size:6px;right:0}.cbc-flow{gap:4px}.xor-node{width:48px}.iv-callout small{display:none}.ctr-flow{gap:3px}.ctr-flow .flow-column{min-width:46px}.round-strip{gap:8px;display:block}.round-strip>small{display:block;margin-bottom:8px}.round-strip>div{gap:5px}.round-strip span{font-size:6px;padding:4px}.round-strip span b{font-size:6px}.circuit-legend{gap:9px;flex-wrap:wrap;justify-content:center}.circuit-legend span{font-size:6px}.result-grid{grid-template-columns:1fr}.result-image{height:220px}.transfer-panel{padding:14px}.transfer-file{flex-wrap:wrap}.transfer-file>div{min-width:calc(100% - 60px)}.transfer-file button{margin-left:47px}.transfer-foot{flex-direction:column;gap:5px}.decrypt-panel{padding:15px}.decrypt-heading h2{font-size:17px}.decrypt-grid{grid-template-columns:1fr}.package-drop{min-height:100px}.package-details{gap:10px}.verified-banner{flex-wrap:wrap}.verified-banner button{margin-left:38px}.activity-header{display:none}.activity-row{grid-template-columns:minmax(80px,1fr) .7fr .5fr;gap:6px;padding:9px}.activity-row>span:nth-child(4),.activity-row>small{display:none}.footer{font-size:6px;gap:8px}.footer span:last-child{white-space:nowrap}.alternate-page{padding-top:36px}.alt-lead{font-size:10px}.mode-anatomies{grid-template-columns:1fr}.penguin-lesson{grid-template-columns:1fr;padding:14px;gap:13px}.penguin-lesson-image{height:150px}.round-tiles{gap:6px}.round-tiles>span{min-width:42%;padding:8px}.round-tiles>i{display:none}.interop-hero{padding:15px;gap:9px}.interop-icon{width:38px;height:38px;font-size:20px}.interop-hero h2{font-size:14px}.interop-hero p{font-size:8px;max-width:90%}.version-pill{right:10px;top:9px}.share-steps{grid-template-columns:1fr}.share-steps article{padding:11px}.interop-code{padding:13px}.interop-code pre{font-size:8px;padding:12px}.code-foot{flex-direction:column}.format-row{grid-template-columns:100px 1fr;gap:8px}.format-row span{font-size:8px}.format-row code{font-size:7px}.security-warning p,.independent-note p{font-size:8px}}
.crypto-parameters{margin-top:11px;border:1px solid #e8eef2;border-radius:6px;padding:9px 10px;background:#fcfdfd}.crypto-parameters summary{cursor:pointer;list-style:none;color:#577188;font-size:8px;font-weight:750}.crypto-parameters summary::-webkit-details-marker{display:none}.crypto-parameters summary:after{content:'＋';float:right;color:#159b77}.crypto-parameters[open] summary:after{content:'−'}.crypto-parameters summary span{float:right;margin-right:12px;color:#169b78;font:7px ui-monospace,monospace}.parameter-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-top:12px}.parameter-grid>div{min-width:0;display:grid;gap:5px}.parameter-grid .wide-parameter{grid-column:1/3}.parameter-grid label{font:7px ui-monospace,monospace;color:#8da0af;letter-spacing:.5px}.parameter-grid code{font:7px/1.55 ui-monospace,monospace;color:#526e83;overflow-wrap:anywhere;max-height:58px;overflow:auto}.parameter-grid button{justify-self:start;border:0;background:#edf8f3;color:#159b78;font:7px ui-monospace,monospace;padding:4px 6px;border-radius:3px}.parameter-grid button:disabled{opacity:.4;cursor:not-allowed}
@media(max-width:680px){.parameter-grid{grid-template-columns:1fr}.parameter-grid .wide-parameter{grid-column:auto}.crypto-parameters summary span{float:none;margin-left:9px}}
.crypto-parameters{margin-top:11px;border:1px solid #e8eef2;border-radius:6px;padding:9px 10px;background:#fcfdfd}.crypto-parameters summary{cursor:pointer;list-style:none;color:#577188;font-size:8px;font-weight:750}.crypto-parameters summary::-webkit-details-marker{display:none}.crypto-parameters summary:after{content:'＋';float:right;color:#159b77}.crypto-parameters[open] summary:after{content:'−'}.crypto-parameters summary span{float:right;margin-right:12px;color:#169b78;font:7px ui-monospace,monospace}.parameter-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-top:12px}.parameter-grid>div{min-width:0;display:grid;gap:5px}.parameter-grid .wide-parameter{grid-column:1/3}.parameter-grid label{font:7px ui-monospace,monospace;color:#8da0af;letter-spacing:.5px}.parameter-grid code{font:7px/1.55 ui-monospace,monospace;color:#526e83;overflow-wrap:anywhere;max-height:58px;overflow:auto}.parameter-grid button{justify-self:start;border:0;background:#edf8f3;color:#159b78;font:7px ui-monospace,monospace;padding:4px 6px;border-radius:3px}.parameter-grid button:disabled{opacity:.4;cursor:not-allowed}
@media(max-width:680px){.parameter-grid{grid-template-columns:1fr}.parameter-grid .wide-parameter{grid-column:auto}.crypto-parameters summary span{float:none;margin-left:9px}}
.mode-parameter{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 9px;margin:-4px 0 11px;background:#f8fafb;border:1px solid #edf1f4;border-radius:5px}.mode-parameter>div{min-width:0;display:grid;gap:4px}.mode-parameter label{font:7px ui-monospace,monospace;color:#93a3b1;letter-spacing:.55px}.mode-parameter code{font:8px ui-monospace,monospace;color:#527087;overflow-wrap:anywhere;max-height:34px;overflow:auto}.mode-parameter button{border:0;background:#eaf8f2;color:#159b77;border-radius:3px;padding:5px 6px;font:7px ui-monospace,monospace;white-space:nowrap}.mode-parameter button:disabled{opacity:.35;cursor:not-allowed}
.decrypted-preview{display:flex;align-items:center;gap:11px;padding:10px;background:#f4faf7;border:1px solid #dcefe6;border-radius:7px;margin-top:13px}.decrypted-preview img{width:63px;height:53px;object-fit:contain;background:#eaf1ed;border-radius:4px}.decrypted-preview div{min-width:0;flex:1;display:grid;gap:4px}.decrypted-preview div b{font-size:9px;color:#3d5d50;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.decrypted-preview div small{font-size:8px;color:#7a9c8c}.decrypted-preview button{border:1px solid #bde8d9;background:#fff;color:#159b77;border-radius:4px;padding:7px 8px;font:7px ui-monospace,monospace;white-space:nowrap}

```


## Global styles — `src/styles.scss`

```scss
:root{color-scheme:light;--navy:#071b32;--navy2:#0e2947;--mint:#42d6ae;--mint-dark:#139b78;--ink:#172e47;--muted:#75879a;--line:#e4ebf1;--paper:#f4f7fa;--white:#fff;--amber:#eab765;--violet:#8d82ee;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-synthesis:none;text-rendering:optimizeLegibility}*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:var(--paper)}body{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}button,input{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible{outline:3px solid #42d6ae55;outline-offset:2px}::selection{background:#42d6ae55}

```


## Application bootstrap — `src/main.ts`

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent).catch((error: unknown) => console.error(error));

```
