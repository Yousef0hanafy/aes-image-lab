import { toHex } from '../crypto';

/**
 * One 16-byte AES block drawn as a 4 × 4 grid, one cell per byte, coloured by
 * the byte's value. Equal blocks look equal at a glance; random blocks look
 * like confetti. The hex underneath is the same data in text form.
 */
export function BlockGlyph({ block }: { block: Uint8Array }) {
  const hex = toHex(block);
  return (
    <div>
      <div
        className="grid aspect-square w-full max-w-24 grid-cols-4 overflow-hidden rounded border border-line"
        aria-hidden
      >
        {Array.from(block, (byte, index) => (
          <span key={index} style={{ backgroundColor: byteColor(byte) }} />
        ))}
      </div>
      <code className="mt-1 block max-w-24 font-mono text-[10px] leading-4 break-all text-muted">{hex}</code>
    </div>
  );
}

/** 0x00 is dark, 0xff is white, and the hue walks around the colour wheel in between. */
export function byteColor(byte: number): string {
  if (byte === 0xff) return '#ffffff';
  return `hsl(${Math.round((byte / 255) * 320)} 65% ${22 + Math.round((byte / 255) * 55)}%)`;
}
