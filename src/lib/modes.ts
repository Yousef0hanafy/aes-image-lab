import type { AesMode } from '../crypto';

/** How each mode is named, coloured and explained across the interface. */
export const MODE_INFO: Record<
  AesMode,
  { fullName: string; summary: string; ivLabel: string | null; text: string; border: string; bg: string; color: string }
> = {
  ECB: {
    fullName: 'Electronic Codebook',
    summary: 'Every block is encrypted on its own. Equal blocks stay equal, so shapes show through.',
    ivLabel: null,
    text: 'text-ecb',
    border: 'border-ecb',
    bg: 'bg-ecb',
    color: 'var(--color-ecb)'
  },
  CBC: {
    fullName: 'Cipher Block Chaining',
    summary: 'Each block is mixed with the previous ciphertext block before encryption.',
    ivLabel: 'Initialization vector (IV)',
    text: 'text-cbc',
    border: 'border-cbc',
    bg: 'bg-cbc',
    color: 'var(--color-cbc)'
  },
  CTR: {
    fullName: 'Counter',
    summary: 'AES encrypts a running counter into a keystream that is XORed with the pixels.',
    ivLabel: 'Initial counter',
    text: 'text-ctr',
    border: 'border-ctr',
    bg: 'bg-ctr',
    color: 'var(--color-ctr)'
  }
};
