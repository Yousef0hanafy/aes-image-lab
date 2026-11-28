import { AES_BLOCK_BYTES } from './aes-modes';

/**
 * Numbers that show how "random" a byte sequence looks. Good ciphertext is
 * indistinguishable from noise: flat histogram, entropy near 8 bits per byte,
 * and no repeated blocks.
 */

export interface ByteStats {
  /** How often each byte value 0–255 occurs. */
  histogram: number[];
  /** Shannon entropy: 0 (one value only) to 8 (perfectly uniform). */
  entropyBitsPerByte: number;
  /** Share of 16-byte blocks that are a copy of an earlier block, 0 to 1. */
  repeatedBlockRatio: number;
}

export function analyzeBytes(bytes: Uint8Array): ByteStats {
  const histogram = countByteValues(bytes);
  return {
    histogram,
    entropyBitsPerByte: entropy(histogram, bytes.length),
    repeatedBlockRatio: repeatedBlockRatio(bytes)
  };
}

function countByteValues(bytes: Uint8Array): number[] {
  const counts = new Array<number>(256).fill(0);
  for (const byte of bytes) counts[byte]++;
  return counts;
}

function entropy(histogram: number[], total: number): number {
  if (total === 0) return 0;
  let bits = 0;
  for (const count of histogram) {
    if (count === 0) continue;
    const probability = count / total;
    bits -= probability * Math.log2(probability);
  }
  return bits;
}

/** This is exactly what ECB leaks: equal plaintext blocks stay equal. */
function repeatedBlockRatio(bytes: Uint8Array): number {
  const blockCount = Math.floor(bytes.length / AES_BLOCK_BYTES);
  if (blockCount === 0) return 0;

  const seen = new Set<string>();
  let repeated = 0;
  for (let block = 0; block < blockCount; block++) {
    const start = block * AES_BLOCK_BYTES;
    // The 16 bytes as a string make a cheap, exact Set key.
    const key = String.fromCharCode(...bytes.subarray(start, start + AES_BLOCK_BYTES));
    if (seen.has(key)) repeated++;
    else seen.add(key);
  }
  return repeated / blockCount;
}
