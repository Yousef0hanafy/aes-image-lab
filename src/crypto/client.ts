import type { WorkerApi, WorkerMethod, WorkerRequest, WorkerResponse } from './worker-api';

/**
 * The page's door to the crypto engine.
 *
 *   const result = await cryptoWorker.encryptImage(request);
 *
 * Each call looks like an ordinary async function, but the work happens in a
 * Web Worker. The available functions are listed in `worker-api.ts`.
 */

type Asyncified<Api> = {
  [Method in keyof Api]: Api[Method] extends (...args: infer Args) => infer Result
    ? (...args: Args) => Promise<Awaited<Result>>
    : never;
};

type PendingCall = { resolve: (result: unknown) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextCallId = 1;
const pendingCalls = new Map<number, PendingCall>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./crypto.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const call = pendingCalls.get(response.id);
      if (!call) return;
      pendingCalls.delete(response.id);
      if (response.ok) call.resolve(response.result);
      else call.reject(new Error(response.error));
    });
  }
  return worker;
}

function callWorker(method: WorkerMethod, args: unknown[]): Promise<unknown> {
  const request: WorkerRequest = { id: nextCallId++, method, args };
  return new Promise((resolve, reject) => {
    pendingCalls.set(request.id, { resolve, reject });
    getWorker().postMessage(request);
  });
}

/** `cryptoWorker.anything(...)` forwards the call to the worker function of the same name. */
export const cryptoWorker = new Proxy({} as Asyncified<WorkerApi>, {
  get:
    (_target, method: string) =>
    (...args: unknown[]) =>
      callWorker(method as WorkerMethod, args)
});
