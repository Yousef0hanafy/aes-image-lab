import { concatBytes, utf8 } from './bytes';

/**
 * A minimal PNG reader and writer for 8-bit RGB pictures with text chunks.
 *
 * We write the file ourselves instead of using a canvas because every byte
 * must survive exactly: the pixels of an encrypted image ARE the ciphertext,
 * and a browser is free to colour-manage or re-encode canvas output.
 *
 * PNG layout: an 8-byte signature, then chunks of [length][type][data][crc].
 * We use IHDR (size), tEXt (key/value text), IDAT (zlib-compressed rows), IEND.
 */

const SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const RGB_CHANNELS = 3;
const COLOR_TYPE_RGB = 2;

export interface PngImage {
  width: number;
  height: number;
  /** width × height × 3 bytes. */
  rgb: Uint8Array;
  /** tEXt chunks: keyword → text. */
  text: Record<string, string>;
}

export async function encodePng(image: PngImage): Promise<Uint8Array> {
  const { width, height, rgb } = image;
  const rowBytes = width * RGB_CHANNELS;
  if (rgb.byteLength !== rowBytes * height) throw new Error('PNG pixel data does not match its size.');

  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header[8] = 8; // bits per channel
  header[9] = COLOR_TYPE_RGB;
  // bytes 10–12: compression, filter and interlace methods, all 0

  // Each row is prefixed with a filter byte. 0 means "stored as is".
  const rows = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(rgb.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }

  const chunks = [
    chunk('IHDR', header),
    ...Object.entries(image.text).map(([key, value]) => chunk('tEXt', utf8(`${key}\0${value}`))),
    chunk('IDAT', await zlib(rows, 'compress')),
    chunk('IEND', new Uint8Array(0))
  ];
  return chunks.reduce(concatBytes, SIGNATURE);
}

export async function decodePng(file: Uint8Array): Promise<PngImage> {
  if (!isPng(file)) throw new Error('Not a PNG file.');
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const decoder = new TextDecoder('latin1');

  let width = 0;
  let height = 0;
  let compressed: Uint8Array = new Uint8Array(0);
  const text: Record<string, string> = {};

  for (let offset = SIGNATURE.length; offset < file.byteLength;) {
    const length = view.getUint32(offset);
    const type = decoder.decode(file.subarray(offset + 4, offset + 8));
    const data = file.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length; // length + type + data + crc

    if (type === 'IHDR') {
      width = view.getUint32(data.byteOffset - file.byteOffset);
      height = view.getUint32(data.byteOffset - file.byteOffset + 4);
      const [bitDepth, colorType, , , interlace] = data.subarray(8);
      if (bitDepth !== 8 || colorType !== COLOR_TYPE_RGB || interlace !== 0) {
        throw new Error(
          'This PNG is not an encrypted image from this lab, or another app re-saved it and changed the pixels.'
        );
      }
    } else if (type === 'tEXt') {
      const separator = data.indexOf(0);
      text[decoder.decode(data.subarray(0, separator))] = decoder.decode(data.subarray(separator + 1));
    } else if (type === 'IDAT') {
      compressed = concatBytes(compressed, data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const rows = await zlib(compressed, 'decompress');
  return { width, height, rgb: removeFilters(rows, width, height), text };
}

export function isPng(file: Uint8Array): boolean {
  return SIGNATURE.every((byte, index) => file[index] === byte);
}

/** Undoes PNG's per-row prediction filters (other tools may use any of the five). */
function removeFilters(rows: Uint8Array, width: number, height: number): Uint8Array {
  const rowBytes = width * RGB_CHANNELS;
  if (rows.byteLength !== (rowBytes + 1) * height) throw new Error('Damaged PNG pixel data.');
  const rgb = new Uint8Array(rowBytes * height);

  for (let y = 0; y < height; y++) {
    const filter = rows[y * (rowBytes + 1)];
    const source = y * (rowBytes + 1) + 1;
    const target = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= RGB_CHANNELS ? rgb[target + x - RGB_CHANNELS] : 0;
      const up = y > 0 ? rgb[target + x - rowBytes] : 0;
      const upLeft = y > 0 && x >= RGB_CHANNELS ? rgb[target + x - rowBytes - RGB_CHANNELS] : 0;
      const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      if (predicted === undefined) throw new Error('Damaged PNG: unknown row filter.');
      rgb[target + x] = (rows[source + x] + predicted) & 0xff;
    }
  }
  return rgb;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeAndData = concatBytes(utf8(type), data);
  const result = new Uint8Array(typeAndData.byteLength + 8);
  const view = new DataView(result.buffer);
  view.setUint32(0, data.byteLength);
  result.set(typeAndData, 4);
  view.setUint32(result.byteLength - 4, crc32(typeAndData));
  return result;
}

/** zlib (deflate) through the platform's built-in streams: browsers, workers and Node. */
async function zlib(data: Uint8Array, direction: 'compress' | 'decompress'): Promise<Uint8Array> {
  const transform = direction === 'compress' ? new CompressionStream('deflate') : new DecompressionStream('deflate');
  const stream = new Blob([data.slice()]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
