import type { DecryptionResult, EncryptRequest, EncryptionResult } from './image-package';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

/**
 * The page's door to the crypto engine.
 *
 * `encryptImage` and `decryptImage` here look like ordinary async functions,
 * but the work happens in a Web Worker, so the interface never freezes while
 * megabytes of pixels are encrypted or the passphrase is stretched.
 */

type Settle = { resolve: (result: never) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextCallId = 1;
const pendingCalls = new Map<number, Settle>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./crypto.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const call = pendingCalls.get(response.id);
      if (!call) return;
      pendingCalls.delete(response.id);
      if (response.ok) call.resolve(response.result as never);
      else call.reject(new Error(response.error));
    });
  }
  return worker;
}

function callWorker<Result>(build: (id: number) => WorkerRequest): Promise<Result> {
  const id = nextCallId++;
  return new Promise<Result>((resolve, reject) => {
    pendingCalls.set(id, { resolve: resolve as Settle['resolve'], reject });
    getWorker().postMessage(build(id));
  });
}

export function encryptImage(request: EncryptRequest): Promise<EncryptionResult> {
  return callWorker(id => ({ id, kind: 'encrypt', request }));
}

export function decryptImage(packageJson: string, passphrase: string): Promise<DecryptionResult> {
  return callWorker(id => ({ id, kind: 'decrypt', packageJson, passphrase }));
}
