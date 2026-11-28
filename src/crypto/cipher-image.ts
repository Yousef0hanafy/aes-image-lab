import { fromBase64, toBase64, utf8 } from './bytes';
import { parsePackage, type AesPackage } from './package-format';
import { decodePng, encodePng } from './png';

/**
 * The encrypted image as a real picture file.
 *
 * The PNG's pixels are the ciphertext bytes themselves (3 per pixel), so the
 * file both SHOWS what the mode did to the picture and can be decrypted.
 * Everything else from the package (mode, IV, wrapped key, HMAC tag...) rides
 * along in a PNG text chunk. It is the same data as the `.aes` file in a
 * different container, protected by the same HMAC.
 *
 * Caution for users: the file must be sent as a file. Apps that recompress
 * pictures (WhatsApp or Messenger photos, screenshots) destroy the ciphertext.
 */

const TEXT_KEY = 'SCE422E-AES-IMAGE';
const RGB_CHANNELS = 3;

/** The package without its ciphertext, plus how many pixel bytes are ciphertext. */
type PngHeader = Omit<AesPackage, 'ciphertextB64'> & { ciphertextLength: number };

export async function packageToPng(packageJson: string): Promise<Uint8Array> {
  const { ciphertextB64, ...rest } = parsePackage(packageJson);
  const ciphertext = fromBase64(ciphertextB64);
  const header: PngHeader = { ...rest, ciphertextLength: ciphertext.byteLength };

  // Same width as the original. ECB and CBC padding adds up to 16 bytes,
  // which spill into one extra row; unused bytes of the last row stay zero.
  const width = rest.image.width;
  const rowBytes = width * RGB_CHANNELS;
  const height = Math.ceil(ciphertext.byteLength / rowBytes);
  const rgb = new Uint8Array(rowBytes * height);
  rgb.set(ciphertext);

  return encodePng({ width, height, rgb, text: { [TEXT_KEY]: toBase64(utf8(JSON.stringify(header))) } });
}

/** Rebuilds the `.aes` package text from an encrypted PNG. */
export async function pngToPackage(file: Uint8Array): Promise<string> {
  const png = await decodePng(file);
  const headerB64 = png.text[TEXT_KEY];
  if (!headerB64) {
    throw new Error('This PNG is an ordinary picture, not an encrypted image made by this lab.');
  }
  const { ciphertextLength, ...rest } = JSON.parse(new TextDecoder().decode(fromBase64(headerB64))) as PngHeader;
  if (!Number.isInteger(ciphertextLength) || ciphertextLength > png.rgb.byteLength) {
    throw new Error('Damaged encrypted image: the pixel data is shorter than the ciphertext.');
  }
  const container = { ...rest, ciphertextB64: toBase64(png.rgb.subarray(0, ciphertextLength)) };
  return JSON.stringify(container, null, 2);
}
