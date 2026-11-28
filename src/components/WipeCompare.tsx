import { useEffect, useState } from 'react';
import { usePaintedCanvas } from './PixelView';

interface Props {
  original: Uint8Array;
  /** Ciphertext drawn as pixels; null while it is being computed. */
  encrypted: Uint8Array | null;
  width: number;
  height: number;
  encryptedLabel: string;
  /** CSS colour of the divider, matching the mode. */
  color: string;
}

/**
 * Before/after viewer: the encrypted picture lies on top of the original and a
 * draggable divider wipes between them. When new ciphertext arrives it sweeps
 * in from the top, the same direction the bytes are encrypted in.
 */
export function WipeCompare({ original, encrypted, width, height, encryptedLabel, color }: Props) {
  const [divider, setDivider] = useState(55); // percent of the width showing ciphertext
  const sweep = useSweep(encrypted);
  const originalCanvas = usePaintedCanvas(original, width, height);
  const encryptedCanvas = usePaintedCanvas(encrypted, width, height);

  return (
    <div
      className="relative overflow-hidden rounded-lg border border-line bg-surface select-none"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <canvas
        ref={originalCanvas}
        className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
        role="img"
        aria-label="Original image"
      />
      <canvas
        ref={encryptedCanvas}
        className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
        style={{ clipPath: `inset(0 ${100 - divider}% ${100 - sweep}% 0)` }}
        role="img"
        aria-label={encryptedLabel}
      />

      <span className="absolute top-2 left-2 rounded bg-surface/90 px-2 py-0.5 text-xs font-semibold" style={{ color }}>
        {encryptedLabel}
      </span>
      <span className="absolute top-2 right-2 rounded bg-surface/90 px-2 py-0.5 text-xs font-semibold">Original</span>

      <div
        className="pointer-events-none absolute inset-y-0 w-0.5"
        style={{ left: `${divider}%`, backgroundColor: color }}
      >
        <span
          className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm text-white shadow"
          style={{ backgroundColor: color }}
          aria-hidden
        >
          ⇆
        </span>
      </div>

      {!encrypted && (
        <span
          className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded bg-surface/90 px-3 py-1 text-sm font-medium"
          role="status"
        >
          Encrypting…
        </span>
      )}

      {/* An invisible range input gives dragging, touch and arrow keys for free. */}
      <input
        type="range"
        min={0}
        max={100}
        value={divider}
        onChange={event => setDivider(Number(event.target.value))}
        aria-label="Drag to compare the encrypted picture with the original"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

/** Animates 0 → 100 once each time new ciphertext arrives. */
function useSweep(encrypted: Uint8Array | null): number {
  const [sweep, setSweep] = useState(0);

  useEffect(() => {
    if (!encrypted) {
      setSweep(0);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSweep(100);
      return;
    }
    const duration = 900;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      setSweep(progress * 100);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [encrypted]);

  return sweep;
}
