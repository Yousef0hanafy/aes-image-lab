/// <reference lib="webworker" />
import { workerApi, type WorkerRequest, type WorkerResponse } from './worker-api';

/**
 * Runs the heavy work (AES over megabytes of pixels, 600,000 PBKDF2 rounds)
 * off the main thread so the interface stays responsive.
 */
addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const { id, method, args } = event.data;
  let response: WorkerResponse;
  try {
    const run = workerApi[method] as (...parameters: unknown[]) => unknown;
    response = { id, ok: true, result: await run(...args) };
  } catch (error) {
    response = { id, ok: false, error: error instanceof Error ? error.message : 'Unexpected cryptographic error.' };
  }
  postMessage(response);
});
