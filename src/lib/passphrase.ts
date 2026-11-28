/** A rough strength estimate for the meter under the passphrase field. */

export interface Strength {
  /** Estimated bits of entropy if the characters were chosen at random. */
  bits: number;
  label: 'Weak' | 'Fair' | 'Strong';
  /** 0 to 1, for the width of the bar. */
  score: number;
}

const STRONG_BITS = 100;

export function estimateStrength(passphrase: string): Strength {
  // Size of the alphabet the passphrase appears to draw from.
  let alphabet = 0;
  if (/[a-z]/.test(passphrase)) alphabet += 26;
  if (/[A-Z]/.test(passphrase)) alphabet += 26;
  if (/[0-9]/.test(passphrase)) alphabet += 10;
  if (/[^a-zA-Z0-9]/.test(passphrase)) alphabet += 32;

  // Repeating one character adds nothing, so count distinct characters too.
  const distinct = new Set(passphrase).size;
  const effectiveLength = Math.min(passphrase.length, distinct * 2);
  const bits = alphabet ? Math.round(effectiveLength * Math.log2(alphabet)) : 0;

  const label = bits < 60 ? 'Weak' : bits < STRONG_BITS ? 'Fair' : 'Strong';
  return { bits, label, score: Math.min(bits / STRONG_BITS, 1) };
}
