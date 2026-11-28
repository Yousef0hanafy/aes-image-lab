/// <reference lib="webworker" />
import { decryptImage, encryptImage } from './image-package';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

/**
 * Runs the heavy work (AES over megabytes of pixels, 600k PBKDF2 rounds) off
 * the main thread so the interface keeps animating while an image is processed.
 */
addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  try {
    if (message.kind === 'encrypt') {
      const result = await encryptImage(message.request);
      // Transfer the ciphertext buffer instead of copying it back.
      reply({ id: message.id, ok: true, result }, [result.ciphertext.buffer]);
    } else {
      const result = await decryptImage(message.packageJson, message.passphrase);
      reply({ id: message.id, ok: true, result }, [result.pixels.buffer]);
    }
  } catch (error) {
    reply({ id: message.id, ok: false, error: error instanceof Error ? error.message : 'Unexpected cryptographic error.' });
  }
});

function reply(response: WorkerResponse, transfer: Transferable[] = []): void {
  postMessage(response, transfer);
}
