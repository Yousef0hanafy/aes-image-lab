/** Turning image files into raw RGB bytes and back. Browser only (uses canvas). */

const RGB_CHANNELS = 3;
const MAX_PIXELS = 12_000_000;

export interface LoadedImage {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  /** Raw pixels, 3 bytes each (red, green, blue), row by row. */
  pixels: Uint8Array;
}

/** Decodes any image the browser understands into raw RGB pixels. */
export async function loadImage(file: Blob, name: string): Promise<LoadedImage> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image. Choose a PNG, JPG or WebP.');

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  if (width * height > MAX_PIXELS) {
    bitmap.close();
    throw new Error('That image is larger than 12 megapixels. Choose a smaller one.');
  }

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  // Transparent areas become white: RGB has no alpha channel.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  const rgba = context.getImageData(0, 0, width, height).data;
  const pixels = new Uint8Array(width * height * RGB_CHANNELS);
  for (let source = 0, target = 0; target < pixels.length; source += 4, target += RGB_CHANNELS) {
    pixels[target] = rgba[source];
    pixels[target + 1] = rgba[source + 1];
    pixels[target + 2] = rgba[source + 2];
  }
  return { name, mimeType: file.type, width, height, pixels };
}

export async function loadImageFromUrl(url: string, name: string): Promise<LoadedImage> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the sample image.');
  return loadImage(await response.blob(), name);
}

/**
 * Paints bytes as RGB pixels. Works for real pixels and for ciphertext alike:
 * ciphertext is simply shown as if it were a picture of the same size.
 */
export function paintPixels(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  bytes: Uint8Array,
  width: number,
  height: number
): void {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const image = context.createImageData(width, height);
  for (let source = 0, target = 0; target < image.data.length; source += RGB_CHANNELS, target += 4) {
    image.data[target] = bytes[source] ?? 0;
    image.data[target + 1] = bytes[source + 1] ?? 0;
    image.data[target + 2] = bytes[source + 2] ?? 0;
    image.data[target + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

export function pixelsToPng(bytes: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  paintPixels(canvas, bytes, width, height);
  return canvas.convertToBlob({ type: 'image/png' });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** "tux-penguin.png" → "tux-penguin" */
export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || 'image';
}
