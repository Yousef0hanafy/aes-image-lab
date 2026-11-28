import { Injectable, OnDestroy } from '@angular/core';
import {
  AesMode,
  DecryptionResult,
  EncryptRequest,
  EncryptionResult,
  decryptImage,
  encryptImage,
  generateIvBase64,
  randomBytes,
  toBase64Url
} from './crypto';
import type { WorkerRequest, WorkerResponse } from './crypto/worker-protocol';

type PendingCall = { resolve: (value: never) => void; reject: (reason: Error) => void };
type WorkerCall = WorkerRequest extends infer Request ? (Request extends { id: number } ? Omit<Request, 'id'> : never) : never;

/**
 * Angular entry point to the crypto core.
 *
 * The service holds no cryptographic logic: it forwards work to a Web Worker
 * and falls back to running on the main thread where workers are unavailable.
 * All algorithms live in `./crypto` as plain, framework-free TypeScript.
 */
@Injectable({ providedIn: 'root' })
export class AesCryptoService implements OnDestroy {
  private readonly worker = this.createWorker();
  private readonly pending = new Map<number, PendingCall>();
  private nextCallId = 1;

  encrypt(request: EncryptRequest): Promise<EncryptionResult> {
    if (!this.worker) return encryptImage(request);
    return this.callWorker<EncryptionResult>({ kind: 'encrypt', request });
  }

  decrypt(packageJson: string, passphrase: string): Promise<DecryptionResult> {
    if (!this.worker) return decryptImage(packageJson, passphrase);
    return this.callWorker<DecryptionResult>({ kind: 'decrypt', packageJson, passphrase });
  }

  /** A fresh random IV (CBC) or initial counter (CTR); null for ECB. */
  generateIv(mode: AesMode): string | null {
    return generateIvBase64(mode);
  }

  /** 24 random bytes as URL-safe text: about 192 bits of entropy. */
  generatePassphrase(): string {
    return toBase64Url(randomBytes(24));
  }

  ngOnDestroy(): void {
    this.worker?.terminate();
  }

  private createWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    const worker = new Worker(new URL('./crypto/crypto.worker', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => this.settle(event.data));
    return worker;
  }

  private callWorker<Result>(call: WorkerCall): Promise<Result> {
    const id = this.nextCallId++;
    return new Promise<Result>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as PendingCall['resolve'], reject });
      this.worker!.postMessage({ id, ...call } as WorkerRequest);
    });
  }

  private settle(response: WorkerResponse): void {
    const call = this.pending.get(response.id);
    if (!call) return;
    this.pending.delete(response.id);
    if (response.ok) call.resolve(response.result as never);
    else call.reject(new Error(response.error));
  }
}
