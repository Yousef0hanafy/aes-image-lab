import type { DecryptionResult, EncryptRequest, EncryptionResult } from './image-package';

/** Messages exchanged between the page and the crypto Web Worker. */

export type WorkerRequest =
  | { id: number; kind: 'encrypt'; request: EncryptRequest }
  | { id: number; kind: 'decrypt'; packageJson: string; passphrase: string };

export type WorkerResponse =
  | { id: number; ok: true; result: EncryptionResult | DecryptionResult }
  | { id: number; ok: false; error: string };
