import { AES_BLOCK_BYTES, AesMode, aesEncryptBlock } from './aes-modes';
import { incrementCounter } from './ctr-mode';

/**
 * Step-by-step record of how a mode processes the first few blocks, with the
 * real intermediate values. The "How it works" screen animates this; a test
 * checks that the final ciphertext equals what the real engine produces.
 */

export interface BlockTrace {
  plaintext: Uint8Array;
  /** CBC: the IV or previous ciphertext block that is XORed in before AES. */
  chainInput?: Uint8Array;
  /** CTR: the counter value for this block. */
  counter?: Uint8Array;
  /** What goes into the AES block cipher. */
  aesInput: Uint8Array;
  /** What comes out of the AES block cipher. */
  aesOutput: Uint8Array;
  ciphertext: Uint8Array;
}

/** `plaintext` must be a whole number of 16-byte blocks. */
export function traceMode(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, plaintext: Uint8Array): BlockTrace[] {
  if (plaintext.byteLength % AES_BLOCK_BYTES !== 0) throw new Error('Trace input must be whole blocks.');
  const blocks = splitIntoBlocks(plaintext);
  switch (mode) {
    case 'ECB':
      return traceEcb(key, blocks);
    case 'CBC':
      return traceCbc(key, iv!, blocks);
    case 'CTR':
      return traceCtr(key, iv!, blocks);
  }
}

/** ECB: every block goes straight through AES, independently. */
function traceEcb(key: Uint8Array, blocks: Uint8Array[]): BlockTrace[] {
  return blocks.map(plaintext => {
    const aesOutput = aesEncryptBlock(key, plaintext);
    return { plaintext, aesInput: plaintext, aesOutput, ciphertext: aesOutput };
  });
}

/** CBC: XOR with the previous ciphertext block (the IV for the first), then AES. */
function traceCbc(key: Uint8Array, iv: Uint8Array, blocks: Uint8Array[]): BlockTrace[] {
  let previous = iv;
  return blocks.map(plaintext => {
    const chainInput = previous;
    const aesInput = xor(plaintext, chainInput);
    const aesOutput = aesEncryptBlock(key, aesInput);
    previous = aesOutput;
    return { plaintext, chainInput, aesInput, aesOutput, ciphertext: aesOutput };
  });
}

/** CTR: AES encrypts a counter to make keystream, which is XORed with the plaintext. */
function traceCtr(key: Uint8Array, initialCounter: Uint8Array, blocks: Uint8Array[]): BlockTrace[] {
  const counterWords = toWords(initialCounter);
  return blocks.map(plaintext => {
    const counter = fromWords(counterWords);
    const keystream = aesEncryptBlock(key, counter);
    incrementCounter(counterWords);
    return { plaintext, counter, aesInput: counter, aesOutput: keystream, ciphertext: xor(plaintext, keystream) };
  });
}

function splitIntoBlocks(bytes: Uint8Array): Uint8Array[] {
  const blocks: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += AES_BLOCK_BYTES) {
    blocks.push(bytes.slice(offset, offset + AES_BLOCK_BYTES));
  }
  return blocks;
}

function xor(left: Uint8Array, right: Uint8Array): Uint8Array {
  return left.map((byte, index) => byte ^ right[index]);
}

function toWords(block: Uint8Array): number[] {
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
  return [0, 4, 8, 12].map(offset => view.getInt32(offset));
}

function fromWords(words: number[]): Uint8Array {
  const block = new Uint8Array(AES_BLOCK_BYTES);
  const view = new DataView(block.buffer);
  words.forEach((word, index) => view.setInt32(index * 4, word));
  return block;
}
