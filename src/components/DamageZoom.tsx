import { useEffect, useRef } from 'react';

interface Props {
  original: Uint8Array;
  tampered: Uint8Array;
  width: number;
  height: number;
  /** Index of the first wrong byte in the pixel data. */
  firstDamagedByte: number;
}

const REGION = 14; // pixels shown per side
const SCALE = 10; // screen pixels per image pixel

/**
 * Magnifies the spot where the tampered picture differs from the original.
 * The damage is only a few pixels wide, far too small to notice at full size.
 */
export function DamageZoom({ original, tampered, width, height, firstDamagedByte }: Props) {
  const pixelIndex = Math.floor(firstDamagedByte / 3);
  // Top-left corner of the magnified region, kept inside the picture.
  const left = clamp((pixelIndex % width) - 3, 0, Math.max(width - REGION, 0));
  const top = clamp(Math.floor(pixelIndex / width) - Math.floor(REGION / 2), 0, Math.max(height - REGION, 0));

  return (
    <div className="flex flex-wrap gap-4">
      <Crop title="Original, magnified" bytes={original} compareWith={null} width={width} left={left} top={top} />
      <Crop title="After the flipped bit" bytes={tampered} compareWith={original} width={width} left={left} top={top} />
    </div>
  );
}

interface CropProps {
  title: string;
  bytes: Uint8Array;
  /** When given, pixels that differ from it are outlined. */
  compareWith: Uint8Array | null;
  width: number;
  left: number;
  top: number;
}

function Crop({ title, bytes, compareWith, width, left, top }: CropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, REGION * SCALE, REGION * SCALE);

    for (let y = 0; y < REGION; y++) {
      for (let x = 0; x < REGION; x++) {
        const offset = ((top + y) * width + left + x) * 3;
        if (offset + 2 >= bytes.length) continue;
        context.fillStyle = `rgb(${bytes[offset]} ${bytes[offset + 1]} ${bytes[offset + 2]})`;
        context.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);

        const changed =
          compareWith && [0, 1, 2].some(channel => bytes[offset + channel] !== compareWith[offset + channel]);
        if (changed) {
          context.strokeStyle = '#e11d48';
          context.lineWidth = 2;
          context.strokeRect(x * SCALE + 1, y * SCALE + 1, SCALE - 2, SCALE - 2);
        }
      }
    }
  }, [bytes, compareWith, width, left, top]);

  return (
    <figure>
      <canvas
        ref={canvasRef}
        width={REGION * SCALE}
        height={REGION * SCALE}
        className="rounded border border-line"
        role="img"
        aria-label={title}
      />
      <figcaption className="mt-1 text-xs text-muted">{title}</figcaption>
    </figure>
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
