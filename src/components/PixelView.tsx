import { useEffect, useRef } from 'react';
import { paintPixels } from '../lib/image';

interface Props {
  /** Real pixels or ciphertext; both are drawn as RGB. */
  bytes: Uint8Array | null;
  width: number;
  height: number;
  label: string;
}

/** A canvas ref that repaints whenever the bytes change. */
export function usePaintedCanvas(bytes: Uint8Array | null, width: number, height: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (bytes && canvasRef.current) paintPixels(canvasRef.current, bytes, width, height);
  }, [bytes, width, height]);
  return canvasRef;
}

/** Draws a byte array as a picture. While `bytes` is null it holds the space. */
export function PixelView({ bytes, width, height, label }: Props) {
  const canvasRef = usePaintedCanvas(bytes, width, height);

  return (
    <div
      className="overflow-hidden rounded-md border border-line bg-paper"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={`h-full w-full transition-opacity duration-300 [image-rendering:pixelated] ${bytes ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
