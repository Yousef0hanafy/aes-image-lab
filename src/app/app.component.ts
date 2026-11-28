import { Component, computed, inject, signal } from '@angular/core';
import { AesCryptoService } from './core/aes-crypto.service';
import { AesMode, AesPackage, fromBase64, parsePackage, sha256Hex } from './core/crypto';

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
  setMode(value: AesMode): void { this.mode.set(value); this.modeIvB64.set(this.aes.generateIv(value)); this.notice.set(null); }
  onIvInput(event: Event): void { this.modeIvB64.set((event.target as HTMLInputElement).value); }
  generateIv(): void { this.modeIvB64.set(this.aes.generateIv(this.mode())); }
  onPasswordInput(event: Event): void { this.password.set((event.target as HTMLInputElement).value); }
  onDecryptPasswordInput(event: Event): void { this.decryptPassword.set((event.target as HTMLInputElement).value); }
  togglePassword(): void { this.revealPassword.update(value => !value); }
  toggleDecryptPassword(): void { this.revealDecryptPassword.update(value => !value); }

  generatePassphrase(): void {
    const generated = this.aes.generatePassphrase();
    this.password.set(generated);
    this.decryptPassword.set(generated);
    this.revealPassword.set(true);
    this.notify('success', 'Generated a strong random transfer passphrase. Save it safely and share it separately from the .aes file.');
  }

  async loadInstructorImage(which: 1 | 2): Promise<void> {
    try {
      const response = await fetch(`samples/${which === 1 ? "tux-penguin" : "alice"}.png`);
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
    if (this.mode() !== 'ECB') {
      try {
        if (fromBase64(this.modeIvB64() ?? '').byteLength !== 16) {
          this.notify('error', 'The IV / initial counter must be valid Base64 encoding exactly 16 bytes. Use Generate for a fresh value.');
          return;
        }
      } catch {
        this.notify('error', 'The IV / initial counter must be valid Base64 encoding exactly 16 bytes. Use Generate for a fresh value.');
        return;
      }
    }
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
      this.originalDigest.set(await sha256Hex(rgb));
      this.stage.set('blocks'); await this.pause(420); this.progress.set(32);
      this.stage.set('rounds'); await this.pause(500); this.progress.set(54);
      const encrypted = await this.aes.encrypt({
        pixels: rgb,
        image: { name: file.name, mimeType: file.type || 'image/png', width, height },
        mode: this.mode(),
        passphrase: this.password(),
        ivB64: this.modeIvB64()
      });
      const packageBlob = new Blob([encrypted.packageJson], { type: 'application/json' });
      this.stage.set('cipher'); this.progress.set(75); await this.pause(360);
      this.cipherUrl.set(this.renderRgb(encrypted.ciphertext, width, height));
      this.stage.set('wrapping'); await this.pause(240);
      this.packageFile.set(new File([packageBlob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}-${this.mode().toLowerCase()}.aes`, { type: 'application/json' }));
      this.decryptPassword.set(this.password());
      this.packageUrl.set(URL.createObjectURL(packageBlob));
      this.parsedPackage.set(encrypted.container);
      this.cipherBytes.set(encrypted.ciphertext.byteLength);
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
      const pkg = parsePackage(text);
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
      const restored = await this.aes.decrypt(await file.text(), this.decryptPassword());
      this.progress.set(75); await this.pause(250);
      this.recoveredUrl.set(this.renderRgb(restored.pixels, restored.image.width, restored.image.height));
      this.recoveredDigest.set(await sha256Hex(restored.pixels));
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
