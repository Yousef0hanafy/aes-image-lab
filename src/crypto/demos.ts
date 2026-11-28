import { AES_BLOCK_BYTES, AES_KEY_BYTES, AesMode, aesDecrypt, aesEncrypt, modeUsesIv } from './aes-modes';
import { randomBytes, toHex } from './bytes';
import { openPackage } from './image-package';
import { verifyPackage } from './package-auth';
import { buildMacInput } from './package-format';

/**
 * Teaching tools built on the same engine as the real encryption:
 * quick mode previews, a tamper experiment and an export for OpenSSL.
 * None of this is needed to encrypt or decrypt a package.
 */

// ── Mode preview ────────────────────────────────────────────────────────────

/** Encrypts pixels with a throwaway random key, just to look at the ciphertext. */
export function encryptForPreview(mode: AesMode, pixels: Uint8Array): Uint8Array {
  const key = randomBytes(AES_KEY_BYTES);
  const iv = modeUsesIv(mode) ? randomBytes(AES_BLOCK_BYTES) : null;
  return aesEncrypt(mode, key, iv, pixels);
}

// ── Tamper experiment ───────────────────────────────────────────────────────

export interface TamperResult {
  /** True when the HMAC check caught the change (it always should). */
  rejectedByHmac: boolean;
  /** What AES would output if the HMAC check were skipped. */
  pixels: Uint8Array;
  /** How many recovered bytes differ from the true image. */
  damagedBytes: number;
  /** Index of the first wrong byte in the recovered pixels. */
  firstDamagedByte: number;
  /** Position in the ciphertext of the bit that was flipped. */
  flippedByteIndex: number;
}

/**
 * Flips a single ciphertext bit and shows the consequences: the HMAC rejects
 * the package, and without that check each mode would silently return a
 * differently damaged picture (ECB: one block, CBC: one block plus one bit in
 * the next, CTR: exactly one bit).
 */
export async function tamperWithPackage(packageJson: string, passphrase: string): Promise<TamperResult> {
  const { container, ciphertext, iv, dataKey } = await openPackage(packageJson, passphrase);
  try {
    // A block in the middle of the picture, away from the padding at the end.
    const middleBlock = Math.floor(ciphertext.byteLength / AES_BLOCK_BYTES / 2);
    const flippedByteIndex = middleBlock * AES_BLOCK_BYTES;

    const tampered = ciphertext.slice();
    tampered[flippedByteIndex] ^= 0x80; // the top bit, so the effect is visible to the eye

    const accepted = await verifyPackage(dataKey, buildMacInput(container, tampered), container.authentication.tagB64);
    const original = aesDecrypt(container.mode, dataKey, iv, ciphertext);
    const pixels = aesDecrypt(container.mode, dataKey, iv, tampered);

    let damagedBytes = 0;
    let firstDamagedByte = -1;
    for (let index = 0; index < original.length; index++) {
      if (original[index] === pixels[index]) continue;
      damagedBytes++;
      if (firstDamagedByte < 0) firstDamagedByte = index;
    }
    return { rejectedByHmac: !accepted, pixels, damagedBytes, firstDamagedByte, flippedByteIndex };
  } finally {
    dataKey.fill(0);
  }
}

// ── OpenSSL export ──────────────────────────────────────────────────────────

const OPENSSL_CIPHER: Record<AesMode, string> = { ECB: 'aes-256-ecb', CBC: 'aes-256-cbc', CTR: 'aes-256-ctr' };

export interface OpenSslExport {
  /** The raw ciphertext, to be saved as a binary file. */
  ciphertext: Uint8Array;
  /** The unlocked AES key in hex. Anyone holding it can decrypt the image. */
  keyHex: string;
  ivHex: string | null;
  /** Ready-to-run command that writes the raw RGB pixels. */
  command: string;
}

/**
 * Everything needed to decrypt the image with the standard `openssl` tool,
 * proving the ciphertext is ordinary AES and not tied to this application.
 * This reveals the raw key, so it requires the passphrase.
 */
export async function exportForOpenSsl(
  packageJson: string,
  passphrase: string,
  fileName: string
): Promise<OpenSslExport> {
  const { container, ciphertext, iv, dataKey } = await openPackage(packageJson, passphrase);
  try {
    const keyHex = toHex(dataKey);
    const ivHex = iv ? toHex(iv) : null;
    const command = [
      `openssl enc -d -${OPENSSL_CIPHER[container.mode]}`,
      `-K ${keyHex}`,
      ivHex ? `-iv ${ivHex}` : null,
      `-in ${fileName} -out pixels.rgb`
    ]
      .filter(Boolean)
      .join(' ');
    return { ciphertext, keyHex, ivHex, command };
  } finally {
    dataKey.fill(0);
  }
}
