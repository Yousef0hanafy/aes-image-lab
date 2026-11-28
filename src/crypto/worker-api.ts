import { packageToPng, pngToPackage } from './cipher-image';
import { encryptForPreview, exportForOpenSsl, tamperWithPackage } from './demos';
import { decryptImage, encryptImage } from './image-package';
import { analyzeBytes } from './stats';

/**
 * Every function listed here can be called from the page and runs inside the
 * Web Worker. To add one: write it as a normal function and add it below.
 */
export const workerApi = {
  encryptImage,
  decryptImage,
  packageToPng,
  pngToPackage,
  encryptForPreview,
  analyzeBytes,
  tamperWithPackage,
  exportForOpenSsl
};

export type WorkerApi = typeof workerApi;
export type WorkerMethod = keyof WorkerApi;

export interface WorkerRequest {
  id: number;
  method: WorkerMethod;
  args: unknown[];
}

export type WorkerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
