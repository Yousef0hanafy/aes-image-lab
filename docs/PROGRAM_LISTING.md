# Program listing

Generated from the source by `npm run listing`. Tests are omitted; they are in `src/crypto/*.spec.ts`.

## src/App.tsx

```tsx
import { CompareScreen } from './screens/CompareScreen';
import { DecryptScreen } from './screens/DecryptScreen';
import { EncryptScreen } from './screens/EncryptScreen';
import { LearnScreen } from './screens/LearnScreen';
import { useTheme } from './lib/theme';
import { LabProvider, useLab, type Screen } from './state/LabContext';

const TABS: { id: Screen; label: string; shortLabel: string }[] = [
  { id: 'compare', label: 'Compare', shortLabel: 'Compare' },
  { id: 'encrypt', label: 'Encrypt', shortLabel: 'Encrypt' },
  { id: 'decrypt', label: 'Decrypt', shortLabel: 'Decrypt' },
  { id: 'learn', label: 'How it works', shortLabel: 'Learn' }
];

export function App() {
  return (
    <LabProvider>
      <Layout />
    </LabProvider>
  );
}

function Layout() {
  const { screen, goTo } = useLab();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-4 border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <span className="font-semibold tracking-tight">AES Image Lab</span>

        {/* Wide screens: tabs in the header. Phones use the bottom bar below. */}
        <nav className="hidden gap-1 sm:flex" aria-label="Sections">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => goTo(tab.id)}
              aria-current={screen === tab.id ? 'page' : undefined}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted hover:text-ink aria-[current]:bg-ink aria-[current]:text-paper"
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <button
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink hover:border-ink"
        >
          <ThemeIcon dark={theme === 'dark'} />
        </button>
      </header>

      <main className="flex-1 py-8 pb-28 sm:pb-8">
        {/* All screens stay mounted and are only hidden, so nothing typed or computed is lost when switching tabs. */}
        <div hidden={screen !== 'compare'}>
          <CompareScreen />
        </div>
        <div hidden={screen !== 'encrypt'}>
          <EncryptScreen />
        </div>
        <div hidden={screen !== 'decrypt'}>
          <DecryptScreen />
        </div>
        <div hidden={screen !== 'learn'}>
          <LearnScreen />
        </div>
      </main>

      <footer className="mb-20 border-t border-line py-5 text-sm text-muted sm:mb-0">
        SCE 422e course project. Everything runs in your browser: no image, key or passphrase leaves this device.
      </footer>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
        aria-label="Sections"
      >
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => goTo(tab.id)}
            aria-current={screen === tab.id ? 'page' : undefined}
            className="border-t-2 border-transparent py-3.5 text-sm font-medium text-muted aria-[current]:border-cobalt aria-[current]:text-cobalt"
          >
            {tab.shortLabel}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Shows the theme you would switch TO: a moon in light mode, a sun in dark mode. */
function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
    >
      {dark ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      )}
    </svg>
  );
}
```

## src/components/BlockGlyph.tsx

```tsx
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
```

## src/components/DamageZoom.tsx

```tsx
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
```

## src/components/Histogram.tsx

```tsx
/** Bar chart of how often each byte value (0–255) occurs. Flat means "looks random". */
export function Histogram({ counts, colorClass }: { counts: number[]; colorClass: string }) {
  // Square-root scale: one huge spike (a white background) would otherwise hide everything else.
  const heights = counts.map(Math.sqrt);
  const tallest = Math.max(...heights, 1);
  const bars = heights.map((height, value) => `M${value} 40V${(40 - (height / tallest) * 40).toFixed(1)}`).join('');

  return (
    <svg
      viewBox="0 0 256 40"
      preserveAspectRatio="none"
      className={`h-10 w-full ${colorClass}`}
      role="img"
      aria-label="Byte value histogram"
    >
      <path d={bars} stroke="currentColor" strokeWidth="1" fill="none" />
    </svg>
  );
}
```

## src/components/ImagePicker.tsx

```tsx
import { useState } from 'react';
import { loadImage, loadImageFromUrl } from '../lib/image';
import { SAMPLES, useLab } from '../state/LabContext';
import { Notice } from './ui';

/** Choose one of the two assignment images or upload your own. */
export function ImagePicker() {
  const { image, setImage } = useLab();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function choose(load: () => ReturnType<typeof loadImage>) {
    setError('');
    setLoading(true);
    try {
      setImage(await load());
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not open that image.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {SAMPLES.map(sample => (
          <button
            key={sample.name}
            onClick={() => choose(() => loadImageFromUrl(sample.url, sample.name))}
            aria-pressed={image?.name === sample.name}
            className="flex items-center gap-2 rounded-md border border-line bg-surface py-1.5 pr-3 pl-1.5 text-sm font-medium hover:border-ink aria-pressed:border-cobalt aria-pressed:ring-1 aria-pressed:ring-cobalt"
          >
            <img src={sample.url} alt="" className="h-8 w-8 rounded object-cover" />
            {sample.label}
          </button>
        ))}
        <label className="cursor-pointer rounded-md border border-dashed border-muted px-3 py-2.5 text-sm font-medium hover:border-ink focus-within:outline-2 focus-within:outline-cobalt">
          Upload an image
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) choose(() => loadImage(file, file.name));
            }}
          />
        </label>
        {loading && (
          <span className="text-sm text-muted" role="status">
            Reading image…
          </span>
        )}
        {image && !loading && (
          <span className="text-sm text-muted">
            {image.name}, {image.width} × {image.height} px
          </span>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}
```

## src/components/ModeDiagram.tsx

```tsx
import { toHex } from '../crypto';
import type { Diagram, DiagramNode } from '../lib/diagrams';
import { byteColor } from './BlockGlyph';

interface Props {
  diagram: Diagram;
  step: number;
  /** CSS colour of the mode, used for live wires and active nodes. */
  color: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const WIDTH = 360;
const DEFAULT_BLOCK = 52;
// Theme colours, so the diagram follows light and dark mode.
const IDLE = 'var(--color-line)';
const DONE = 'var(--color-ink)';
const SURFACE = 'var(--color-surface)';
const MUTED = 'var(--color-muted)';

/**
 * Draws a mode's circuit. Everything is visible from the start as a faint
 * skeleton; with each step the wires carrying data light up and the nodes
 * they reach fill in with their real bytes.
 */
export function ModeDiagram({ diagram, step, color, selectedId, onSelect }: Props) {
  const selected = diagram.nodes.find(node => node.id === selectedId && node.value && node.step <= step);

  return (
    <div>
      <svg
        viewBox={`0 0 ${WIDTH} ${diagram.height}`}
        className="w-full max-w-xl"
        role="img"
        aria-label="Circuit diagram of the selected mode"
      >
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0L8 4L0 8z" fill="context-stroke" />
          </marker>
        </defs>

        {/* One key feeds every AES box. */}
        <path d={`M8 ${diagram.keyRailY}H${WIDTH - 40}`} stroke={IDLE} strokeWidth="1" strokeDasharray="2 3" />
        <text x="8" y={diagram.keyRailY - 5} fontSize="9" fill={MUTED}>
          key
        </text>

        {diagram.wires.map(wire => {
          const live = wire.step === step;
          const reached = wire.step <= step;
          return (
            <path
              key={wire.path}
              d={wire.path}
              fill="none"
              stroke={live ? color : reached ? DONE : IDLE}
              strokeWidth={live ? 2.5 : 1.5}
              markerEnd="url(#arrow)"
              className={live ? 'wire-flow' : undefined}
            />
          );
        })}

        {diagram.nodes.map(node => (
          <Node
            key={node.id}
            node={node}
            reached={node.step <= step}
            live={node.step === step}
            selected={node.id === selected?.id}
            color={color}
            onSelect={() => onSelect(node.id)}
          />
        ))}
      </svg>

      <p className="mt-2 min-h-10 font-mono text-xs leading-5 break-all text-muted" aria-live="polite">
        {selected ? (
          <>
            <span className="font-sans font-medium text-ink">{selected.label}:</span> {toHex(selected.value!)}
          </>
        ) : (
          <span className="font-sans">Tap any block to read its 16 bytes.</span>
        )}
      </p>
    </div>
  );
}

interface NodeProps {
  node: DiagramNode;
  reached: boolean;
  live: boolean;
  selected: boolean;
  color: string;
  onSelect: () => void;
}

function Node({ node, reached, live, selected, color, onSelect }: NodeProps) {
  const clickable = reached && node.value !== undefined;
  const outline = selected || live ? color : reached ? DONE : IDLE;
  const common = {
    onClick: clickable ? onSelect : undefined,
    style: { cursor: clickable ? 'pointer' : 'default', transition: 'opacity 400ms' }
  };

  if (node.kind === 'aes') {
    return (
      <g {...common}>
        <rect
          x={node.x - 30}
          y={node.y - 15}
          width="60"
          height="30"
          rx="4"
          fill={reached ? color : SURFACE}
          stroke={outline}
          strokeWidth={selected ? 3 : 1.5}
        />
        <text
          x={node.x}
          y={node.y + 4}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill={reached ? SURFACE : MUTED}
        >
          AES
        </text>
      </g>
    );
  }

  if (node.kind === 'xor') {
    return (
      <g {...common}>
        <circle cx={node.x} cy={node.y} r="11" fill={SURFACE} stroke={outline} strokeWidth={selected ? 3 : 1.5} />
        <path
          d={`M${node.x - 6} ${node.y}H${node.x + 6}M${node.x} ${node.y - 6}V${node.y + 6}`}
          stroke={outline}
          strokeWidth="1.5"
        />
      </g>
    );
  }

  const size = node.size ?? DEFAULT_BLOCK;
  const cell = size / 4;
  const left = node.x - size / 2;
  const top = node.y - size / 2;
  return (
    <g {...common}>
      <text
        x={node.x}
        y={node.labelBelow ? top + size + 13 : top - 5}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="500"
        fill={reached ? DONE : MUTED}
      >
        {node.label}
      </text>
      <g opacity={reached ? 1 : 0} style={{ transition: 'opacity 400ms' }}>
        {Array.from(node.value ?? [], (byte, index) => (
          <rect
            key={index}
            x={left + (index % 4) * cell}
            y={top + Math.floor(index / 4) * cell}
            width={cell}
            height={cell}
            fill={byteColor(byte)}
            stroke={IDLE}
            strokeWidth="0.5"
          />
        ))}
      </g>
      <rect
        x={left}
        y={top}
        width={size}
        height={size}
        rx="2"
        fill="none"
        stroke={outline}
        strokeWidth={selected ? 3 : 1.5}
      />
    </g>
  );
}
```

## src/components/PassphraseField.tsx

```tsx
import { useState } from 'react';
import { MIN_PASSPHRASE_LENGTH } from '../crypto';
import { estimateStrength } from '../lib/passphrase';
import { CopyButton } from './ui';

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Shows a "Generate" action (encrypt screen only). */
  onGenerate?: () => void;
}

export function PassphraseField({ id, value, onChange, placeholder, onGenerate }: Props) {
  const [visible, setVisible] = useState(false);
  const strength = estimateStrength(value);
  const tooShort = value.length > 0 && value.length < MIN_PASSPHRASE_LENGTH;

  return (
    <div>
      <div className="flex items-center gap-3 rounded-md border border-line bg-surface px-3 focus-within:border-cobalt">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent py-2.5 font-mono text-sm outline-none"
        />
        <button onClick={() => setVisible(!visible)} className="text-sm font-medium text-cobalt hover:underline">
          {visible ? 'Hide' : 'Show'}
        </button>
        {value && <CopyButton value={value} />}
        {onGenerate && (
          <button
            onClick={() => {
              onGenerate();
              setVisible(true);
            }}
            className="text-sm font-medium text-cobalt hover:underline"
          >
            Generate
          </button>
        )}
      </div>
      {onGenerate && value && !tooShort && (
        <div className="mt-2 flex items-center gap-2 text-xs text-muted">
          <span className="h-1 w-24 overflow-hidden rounded bg-line">
            <span
              className={`block h-full ${strength.label === 'Strong' ? 'bg-ok' : strength.label === 'Fair' ? 'bg-ecb' : 'bg-bad'}`}
              style={{ width: `${strength.score * 100}%` }}
            />
          </span>
          {strength.label}, about {strength.bits} bits
        </div>
      )}
      {tooShort && <p className="mt-1 text-xs text-bad">Use at least {MIN_PASSPHRASE_LENGTH} characters.</p>}
    </div>
  );
}
```

## src/components/PixelView.tsx

```tsx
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
```

## src/components/WipeCompare.tsx

```tsx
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
```

## src/components/ui.tsx

```tsx
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

/** Small building blocks reused by every screen. */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' };

export function Button({ variant = 'secondary', className = '', ...props }: ButtonProps) {
  const look =
    variant === 'primary'
      ? 'bg-cobalt text-paper hover:opacity-85'
      : 'bg-surface text-ink border border-line hover:border-ink';
  return (
    <button
      {...props}
      className={`rounded-md px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${look} ${className}`}
    />
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-surface p-5 ${className}`}>{children}</section>;
}

export function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const look = {
    error: 'border-bad/40 bg-bad/5 text-bad',
    success: 'border-ok/40 bg-ok/5 text-ok',
    info: 'border-line bg-paper text-muted'
  }[kind];
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-md border px-4 py-3 text-sm ${look}`}>
      {children}
    </p>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button onClick={copy} className="shrink-0 text-sm font-medium text-cobalt hover:underline">
      {copied ? 'Copied' : label}
    </button>
  );
}

/** A labelled technical value (hex, Base64) that can be copied. */
export function ValueRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-t border-line py-3 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <CopyButton value={value} />
      </div>
      <code className="mt-1 block font-mono text-xs break-all text-muted">{value}</code>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
```

## src/crypto/aes-modes.ts

```ts
import CryptoJS from 'crypto-js';
import { standardCtrMode } from './ctr-mode';

/** The three confidentiality modes required by the course project. */
export type AesMode = 'ECB' | 'CBC' | 'CTR';
export type AesPadding = 'PKCS7' | 'NONE';

export const AES_KEY_BYTES = 32; // AES-256
export const AES_BLOCK_BYTES = 16; // AES block size, also the IV / counter size

export const AES_MODES: readonly AesMode[] = ['ECB', 'CBC', 'CTR'];

/** ECB has no IV. CBC needs an IV and CTR an initial counter, both 16 bytes. */
export function modeUsesIv(mode: AesMode): boolean {
  return mode !== 'ECB';
}

/** ECB and CBC work on whole blocks, so they pad. CTR is a stream: no padding. */
export function paddingFor(mode: AesMode): AesPadding {
  return mode === 'CTR' ? 'NONE' : 'PKCS7';
}

export function aesEncrypt(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, plaintext: Uint8Array): Uint8Array {
  const encrypted = CryptoJS.AES.encrypt(toWordArray(plaintext), toWordArray(key), cipherOptions(mode, iv));
  return fromWordArray(encrypted.ciphertext);
}

export function aesDecrypt(mode: AesMode, key: Uint8Array, iv: Uint8Array | null, ciphertext: Uint8Array): Uint8Array {
  if (mode !== 'CTR' && ciphertext.byteLength % AES_BLOCK_BYTES !== 0) {
    throw new Error('The encrypted payload has an invalid block length.');
  }
  const params = CryptoJS.lib.CipherParams.create({ ciphertext: toWordArray(ciphertext) });
  const decrypted = CryptoJS.AES.decrypt(params, toWordArray(key), cipherOptions(mode, iv));
  return fromWordArray(decrypted);
}

/** One raw AES-256 block operation (16 bytes in, 16 bytes out). Used to explain the modes step by step. */
export function aesEncryptBlock(key: Uint8Array, block: Uint8Array): Uint8Array {
  if (block.byteLength !== AES_BLOCK_BYTES) throw new Error('A single AES block is exactly 16 bytes.');
  const options = { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding };
  return fromWordArray(CryptoJS.AES.encrypt(toWordArray(block), toWordArray(key), options).ciphertext);
}

function cipherOptions(mode: AesMode, iv: Uint8Array | null) {
  assertValidIv(mode, iv);
  switch (mode) {
    case 'ECB':
      return { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };
    case 'CBC':
      return { mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7, iv: toWordArray(iv!) };
    case 'CTR':
      return { mode: standardCtrMode, padding: CryptoJS.pad.NoPadding, iv: toWordArray(iv!) };
  }
}

function assertValidIv(mode: AesMode, iv: Uint8Array | null): void {
  if (!modeUsesIv(mode)) return;
  if (!iv || iv.byteLength !== AES_BLOCK_BYTES) {
    throw new Error(`${mode} requires a 16-byte ${mode === 'CBC' ? 'IV' : 'initial counter'}.`);
  }
}

// CryptoJS stores bytes as big-endian 32-bit words; these two convert both ways.

function toWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = [];
  for (let index = 0; index < bytes.length; index++) {
    words[index >>> 2] = (words[index >>> 2] ?? 0) | (bytes[index] << (24 - (index % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length);
}

function fromWordArray(value: CryptoJS.lib.WordArray): Uint8Array {
  const output = new Uint8Array(value.sigBytes);
  for (let index = 0; index < value.sigBytes; index++) {
    output[index] = (value.words[index >>> 2] >>> (24 - (index % 4) * 8)) & 0xff;
  }
  return output;
}
```

## src/crypto/bytes.ts

```ts
/**
 * Small byte helpers shared by the whole crypto core.
 * Nothing here depends on Angular or the DOM, so it runs in the page,
 * in a Web Worker and in Node (tests) unchanged.
 */

const textEncoder = new TextEncoder();

/** Cryptographically secure random bytes from the platform CSPRNG. */
export function randomBytes(length: number): Uint8Array {
  const output = new Uint8Array(length);
  crypto.getRandomValues(output);
  return output;
}

export function utf8(text: string): Uint8Array {
  return textEncoder.encode(text);
}

export function toBase64(bytes: Uint8Array): string {
  // Build the binary string in chunks: spreading a huge array into
  // String.fromCharCode at once overflows the call stack.
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function fromBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const output = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    output[index] = binary.charCodeAt(index);
  }
  return output;
}

/** URL-safe Base64 without padding (used for generated passphrases). */
export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) throw new Error('Not a valid hexadecimal value.');
  return Uint8Array.from(clean.match(/../g) ?? [], pair => parseInt(pair, 16));
}

export function concatBytes(first: Uint8Array, second: Uint8Array): Uint8Array {
  const joined = new Uint8Array(first.byteLength + second.byteLength);
  joined.set(first, 0);
  joined.set(second, first.byteLength);
  return joined;
}

/**
 * Web Crypto wants a standalone ArrayBuffer. A Uint8Array may be a view into
 * a larger buffer, so we always hand over an exact copy.
 */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes));
  return toHex(new Uint8Array(digest));
}
```

## src/crypto/cipher-image.ts

```ts
import { fromBase64, toBase64, utf8 } from './bytes';
import { NOT_AN_ENCRYPTED_IMAGE } from './messages';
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
    throw new Error(NOT_AN_ENCRYPTED_IMAGE);
  }
  const { ciphertextLength, ...rest } = JSON.parse(new TextDecoder().decode(fromBase64(headerB64))) as PngHeader;
  if (!Number.isInteger(ciphertextLength) || ciphertextLength > png.rgb.byteLength) {
    throw new Error('Damaged encrypted image: the pixel data is shorter than the ciphertext.');
  }
  const container = { ...rest, ciphertextB64: toBase64(png.rgb.subarray(0, ciphertextLength)) };
  return JSON.stringify(container, null, 2);
}
```

## src/crypto/client.ts

```ts
import type { WorkerApi, WorkerMethod, WorkerRequest, WorkerResponse } from './worker-api';

/**
 * The page's door to the crypto engine.
 *
 *   const result = await cryptoWorker.encryptImage(request);
 *
 * Each call looks like an ordinary async function, but the work happens in a
 * Web Worker. The available functions are listed in `worker-api.ts`.
 */

type Asyncified<Api> = {
  [Method in keyof Api]: Api[Method] extends (...args: infer Args) => infer Result
    ? (...args: Args) => Promise<Awaited<Result>>
    : never;
};

type PendingCall = { resolve: (result: unknown) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextCallId = 1;
const pendingCalls = new Map<number, PendingCall>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./crypto.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const call = pendingCalls.get(response.id);
      if (!call) return;
      pendingCalls.delete(response.id);
      if (response.ok) call.resolve(response.result);
      else call.reject(new Error(response.error));
    });
  }
  return worker;
}

function callWorker(method: WorkerMethod, args: unknown[]): Promise<unknown> {
  const request: WorkerRequest = { id: nextCallId++, method, args };
  return new Promise((resolve, reject) => {
    pendingCalls.set(request.id, { resolve, reject });
    getWorker().postMessage(request);
  });
}

/** `cryptoWorker.anything(...)` forwards the call to the worker function of the same name. */
export const cryptoWorker = new Proxy({} as Asyncified<WorkerApi>, {
  get:
    (_target, method: string) =>
    (...args: unknown[]) =>
      callWorker(method as WorkerMethod, args)
});
```

## src/crypto/crypto.worker.ts

```ts
/// <reference lib="webworker" />
import { workerApi, type WorkerRequest, type WorkerResponse } from './worker-api';

/**
 * Runs the heavy work (AES over megabytes of pixels, 600,000 PBKDF2 rounds)
 * off the main thread so the interface stays responsive.
 */
addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const { id, method, args } = event.data;
  let response: WorkerResponse;
  try {
    const run = workerApi[method] as (...parameters: unknown[]) => unknown;
    response = { id, ok: true, result: await run(...args) };
  } catch (error) {
    response = { id, ok: false, error: error instanceof Error ? error.message : 'Unexpected cryptographic error.' };
  }
  postMessage(response);
});
```

## src/crypto/ctr-mode.ts

```ts
import CryptoJS from 'crypto-js';

/**
 * Standard AES-CTR for CryptoJS.
 *
 * Why this file exists: the CTR mode that ships with CryptoJS only increments
 * the last 32 bits of the counter block and silently wraps. NIST SP 800-38A
 * style implementations (OpenSSL, Python `cryptography`, Web Crypto with
 * length = 128, Java, .NET) treat the whole 16-byte block as one big-endian
 * number and carry into the upper bytes. With a random initial counter the two
 * behaviours disagree as soon as the low 32 bits overflow, and the receiver
 * recovers garbage. This mode carries across all four 32-bit words, so the
 * output is byte-for-byte what every standard tool produces.
 */

const WORDS_PER_BLOCK = 4;

/** Adds one to a 128-bit big-endian counter stored as four 32-bit words. */
export function incrementCounter(counter: number[]): void {
  for (let index = WORDS_PER_BLOCK - 1; index >= 0; index--) {
    counter[index] = (counter[index] + 1) | 0;
    // A word that did not wrap to zero means there is no carry left.
    if (counter[index] !== 0) return;
  }
}

// CryptoJS modes are built with its own prototype-based `extend` helper, which
// the type definitions do not describe. The `any` is confined to this block.
/* eslint-disable @typescript-eslint/no-explicit-any */
const lib = CryptoJS.lib as any;

const StandardCtr = lib.BlockCipherMode.extend();

const Encryptor = StandardCtr.extend({
  processBlock(this: any, words: number[], offset: number): void {
    const cipher = this._cipher;

    // First block: start from the caller's initial counter value.
    if (this._iv) {
      this._counter = this._iv.slice(0);
      this._iv = undefined;
    }

    // keystream = AES(counter)
    const keystream: number[] = this._counter.slice(0);
    cipher.encryptBlock(keystream, 0);
    incrementCounter(this._counter);

    // ciphertext = plaintext XOR keystream (the same operation decrypts).
    for (let index = 0; index < cipher.blockSize; index++) {
      words[offset + index] ^= keystream[index];
    }
  }
});

StandardCtr.Encryptor = Encryptor;
StandardCtr.Decryptor = Encryptor;
/* eslint-enable @typescript-eslint/no-explicit-any */

export const standardCtrMode = StandardCtr as typeof CryptoJS.mode.CTR;
```

## src/crypto/demos.ts

```ts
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
```

## src/crypto/image-package.ts

```ts
import { AES_BLOCK_BYTES, AES_KEY_BYTES, AesMode, aesDecrypt, aesEncrypt, modeUsesIv, paddingFor } from './aes-modes';
import { fromBase64, randomBytes, sha256Hex, toBase64 } from './bytes';
import { assertValidPassphrase, unwrapDataKey, wrapDataKey } from './key-envelope';
import { signPackage, verifyPackage } from './package-auth';
import {
  AUTH_SCHEME,
  AesPackage,
  COUNTER_FORMAT,
  ImageMetadata,
  PACKAGE_ALGORITHM,
  PACKAGE_FORMAT,
  PACKAGE_VERSION,
  RGB_CHANNELS,
  UnsignedAesPackage,
  buildMacInput,
  parsePackage
} from './package-format';

/** What the caller knows about the picture before encryption. */
export interface SourceImage {
  name: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface EncryptRequest {
  /** Raw RGB bytes, width × height × 3. */
  pixels: Uint8Array;
  image: SourceImage;
  mode: AesMode;
  passphrase: string;
  /** Optional IV / initial counter chosen in the UI. Random when omitted. */
  ivB64?: string | null;
}

export interface EncryptionResult {
  container: AesPackage;
  /** The text of the `.aes` file. */
  packageJson: string;
  ciphertext: Uint8Array;
}

export interface DecryptionResult {
  pixels: Uint8Array;
  image: ImageMetadata;
  mode: AesMode;
}

/**
 * Encrypts raw RGB pixels and builds the portable `.aes` package.
 *
 *   1. random AES-256 key (fresh for every image)
 *   2. AES-encrypt the pixels in the chosen mode
 *   3. wrap the key with the passphrase (PBKDF2 + AES-GCM)
 *   4. HMAC the header and ciphertext
 */
export async function encryptImage(request: EncryptRequest): Promise<EncryptionResult> {
  const { pixels, image, mode, passphrase } = request;
  assertValidPassphrase(passphrase);
  if (pixels.byteLength !== image.width * image.height * RGB_CHANNELS) {
    throw new Error('Image pixel buffer does not match its width and height.');
  }

  const iv = resolveIv(mode, request.ivB64);
  const dataKey = randomBytes(AES_KEY_BYTES);
  try {
    const ciphertext = aesEncrypt(mode, dataKey, iv, pixels);

    const unsigned: UnsignedAesPackage = {
      format: PACKAGE_FORMAT,
      version: PACKAGE_VERSION,
      algorithm: PACKAGE_ALGORITHM,
      mode,
      padding: paddingFor(mode),
      counterFormat: COUNTER_FORMAT,
      image: {
        ...image,
        channels: RGB_CHANNELS,
        pixelFormat: 'RGB8',
        originalSize: pixels.byteLength,
        sha256: await sha256Hex(pixels)
      },
      ivB64: iv ? toBase64(iv) : null,
      ciphertextB64: toBase64(ciphertext),
      keyEnvelope: await wrapDataKey(dataKey, passphrase)
    };
    const tagB64 = await signPackage(dataKey, buildMacInput(unsigned, ciphertext));
    const container: AesPackage = { ...unsigned, authentication: { scheme: AUTH_SCHEME, tagB64 } };

    return { container, packageJson: JSON.stringify(container, null, 2), ciphertext };
  } finally {
    dataKey.fill(0); // do not leave the raw key in memory longer than needed
  }
}

/** A parsed package with its key unlocked. The caller must wipe `dataKey` when done. */
export interface OpenedPackage {
  container: AesPackage;
  ciphertext: Uint8Array;
  iv: Uint8Array | null;
  dataKey: Uint8Array;
}

/** Parses a `.aes` file and unlocks its AES key with the passphrase. Does not check the HMAC. */
export async function openPackage(packageJson: string, passphrase: string): Promise<OpenedPackage> {
  const container = parsePackage(packageJson);
  assertValidPassphrase(passphrase);
  return {
    container,
    ciphertext: fromBase64(container.ciphertextB64),
    iv: container.ivB64 ? fromBase64(container.ivB64) : null,
    dataKey: await unwrapDataKey(container.keyEnvelope, passphrase)
  };
}

/**
 * Decrypts a `.aes` package. Order matters: unlock the key, verify the HMAC,
 * and only then decrypt. Tampered data is rejected before AES ever runs.
 */
export async function decryptImage(packageJson: string, passphrase: string): Promise<DecryptionResult> {
  const { container, ciphertext, iv, dataKey } = await openPackage(packageJson, passphrase);
  try {
    const authentic = await verifyPackage(
      dataKey,
      buildMacInput(container, ciphertext),
      container.authentication.tagB64
    );
    if (!authentic) {
      throw new Error('Integrity check failed. The package was modified after it was created.');
    }

    const pixels = aesDecrypt(container.mode, dataKey, iv, ciphertext);

    if (pixels.byteLength !== container.image.originalSize) {
      throw new Error('Damaged pixel data: recovered byte length does not match.');
    }
    if ((await sha256Hex(pixels)) !== container.image.sha256) {
      throw new Error('Recovered image digest does not match. Decryption was rejected.');
    }
    return { pixels, image: container.image, mode: container.mode };
  } finally {
    dataKey.fill(0);
  }
}

/** A fresh random IV / counter as Base64, or null for ECB. */
export function generateIvBase64(mode: AesMode): string | null {
  return modeUsesIv(mode) ? toBase64(randomBytes(AES_BLOCK_BYTES)) : null;
}

function resolveIv(mode: AesMode, ivB64: string | null | undefined): Uint8Array | null {
  if (!modeUsesIv(mode)) return null;
  const iv = ivB64 ? fromBase64(ivB64) : randomBytes(AES_BLOCK_BYTES);
  if (iv.byteLength !== AES_BLOCK_BYTES) {
    throw new Error('CBC/CTR requires a 16-byte IV or initial counter value.');
  }
  return iv;
}
```

## src/crypto/index.ts

```ts
/**
 * Public surface of the crypto engine for code that runs on the page.
 * Heavy operations are not exported here: call them through `cryptoWorker`.
 */
export { AES_BLOCK_BYTES, AES_KEY_BYTES, AES_MODES, modeUsesIv, paddingFor } from './aes-modes';
export type { AesMode, AesPadding } from './aes-modes';
export { fromBase64, fromHex, randomBytes, sha256Hex, toBase64, toBase64Url, toHex } from './bytes';
export { cryptoWorker } from './client';
export type { OpenSslExport, TamperResult } from './demos';
export { generateIvBase64 } from './image-package';
export type { DecryptionResult, EncryptRequest, EncryptionResult, SourceImage } from './image-package';
export { MAX_PASSPHRASE_LENGTH, MIN_PASSPHRASE_LENGTH, PBKDF2_ITERATIONS } from './key-envelope';
export type { KeyEnvelope } from './key-envelope';
export { parsePackage } from './package-format';
export { isPng } from './png';
export type { AesPackage, ImageMetadata } from './package-format';
export type { ByteStats } from './stats';
export { traceMode } from './trace';
export type { BlockTrace } from './trace';
```

## src/crypto/key-envelope.ts

```ts
import { AES_KEY_BYTES } from './aes-modes';
import { fromBase64, randomBytes, toArrayBuffer, toBase64, utf8 } from './bytes';

/**
 * Key envelope: the random AES-256 image key is never stored in the clear.
 *
 *   passphrase --PBKDF2-HMAC-SHA256 (600k iterations, random salt)--> wrapping key
 *   image key  --AES-256-GCM (random nonce, fixed AAD)-------------> wrappedKey
 *
 * A wrong passphrase fails the GCM tag check, so it is detected before any
 * image data is touched.
 */

export const KEY_WRAP_SCHEME = 'PBKDF2-HMAC-SHA256+A256GCM';
export const KEY_WRAP_AAD = 'SCE422E-KEY-WRAP-v1';
export const PBKDF2_ITERATIONS = 600_000;

export const MIN_PASSPHRASE_LENGTH = 12;
export const MAX_PASSPHRASE_LENGTH = 256;

const SALT_BYTES = 16;
const GCM_NONCE_BYTES = 12;
const GCM_TAG_BITS = 128;

export interface KeyEnvelope {
  scheme: typeof KEY_WRAP_SCHEME;
  iterations: number;
  saltB64: string;
  nonceB64: string;
  aad: typeof KEY_WRAP_AAD;
  wrappedKeyB64: string;
}

export function assertValidPassphrase(passphrase: string): void {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`Use a passphrase of at least ${MIN_PASSPHRASE_LENGTH} characters to protect the AES key.`);
  }
  if (passphrase.length > MAX_PASSPHRASE_LENGTH) {
    throw new Error(`Passphrase is too long (maximum ${MAX_PASSPHRASE_LENGTH} characters).`);
  }
}

export async function wrapDataKey(dataKey: Uint8Array, passphrase: string): Promise<KeyEnvelope> {
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(GCM_NONCE_BYTES);
  const wrappingKey = await deriveWrappingKey(passphrase, salt, 'encrypt');
  const wrapped = await crypto.subtle.encrypt(gcmParams(nonce), wrappingKey, toArrayBuffer(dataKey));
  return {
    scheme: KEY_WRAP_SCHEME,
    iterations: PBKDF2_ITERATIONS,
    saltB64: toBase64(salt),
    nonceB64: toBase64(nonce),
    aad: KEY_WRAP_AAD,
    wrappedKeyB64: toBase64(new Uint8Array(wrapped))
  };
}

export async function unwrapDataKey(envelope: KeyEnvelope, passphrase: string): Promise<Uint8Array> {
  try {
    const salt = fromBase64(envelope.saltB64);
    const nonce = fromBase64(envelope.nonceB64);
    if (salt.byteLength !== SALT_BYTES || nonce.byteLength !== GCM_NONCE_BYTES) {
      throw new Error('Invalid key envelope parameters.');
    }
    const wrappingKey = await deriveWrappingKey(passphrase, salt, 'decrypt');
    const raw = await crypto.subtle.decrypt(
      gcmParams(nonce),
      wrappingKey,
      toArrayBuffer(fromBase64(envelope.wrappedKeyB64))
    );
    const dataKey = new Uint8Array(raw);
    if (dataKey.byteLength !== AES_KEY_BYTES) throw new Error('Unwrapped key is not AES-256.');
    return dataKey;
  } catch {
    // One message for every failure: do not tell an attacker which step failed.
    throw new Error('Could not unlock the AES key. Check the package passphrase.');
  }
}

function gcmParams(nonce: Uint8Array): AesGcmParams {
  return {
    name: 'AES-GCM',
    iv: toArrayBuffer(nonce),
    additionalData: toArrayBuffer(utf8(KEY_WRAP_AAD)),
    tagLength: GCM_TAG_BITS
  };
}

async function deriveWrappingKey(
  passphrase: string,
  salt: Uint8Array,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', toArrayBuffer(utf8(passphrase)), 'PBKDF2', false, [
    'deriveKey'
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}
```

## src/crypto/messages.ts

```ts
/** Error texts used in more than one place. */

export const NOT_AN_ENCRYPTED_IMAGE =
  'This picture is not an encrypted image from this lab. If it reached you as a photo in a chat app, the app recompressed it and the ciphertext is gone: ask for it to be sent as a file.';

export const NOT_A_PACKAGE = 'This file is not an encrypted image or .aes file made by AES Image Lab.';
```

## src/crypto/package-auth.ts

```ts
import { fromBase64, toArrayBuffer, toBase64, utf8 } from './bytes';

/**
 * Encrypt-then-MAC. ECB, CBC and CTR give confidentiality only: anyone can
 * flip ciphertext bits unnoticed. We therefore authenticate the package with
 * HMAC-SHA256, using a separate key derived from the image key with HKDF so
 * the same key is never used for two purposes.
 */

const HKDF_SALT = utf8('SCE422E-AES-IMAGE-V2');
const HKDF_INFO = utf8('HMAC-SHA256');

export async function signPackage(dataKey: Uint8Array, macInput: Uint8Array): Promise<string> {
  const macKey = await deriveMacKey(dataKey);
  const tag = await crypto.subtle.sign('HMAC', macKey, toArrayBuffer(macInput));
  return toBase64(new Uint8Array(tag));
}

/** Constant-time comparison is done by Web Crypto inside `verify`. */
export async function verifyPackage(dataKey: Uint8Array, macInput: Uint8Array, tagB64: string): Promise<boolean> {
  const macKey = await deriveMacKey(dataKey);
  return crypto.subtle.verify('HMAC', macKey, toArrayBuffer(fromBase64(tagB64)), toArrayBuffer(macInput));
}

async function deriveMacKey(dataKey: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', toArrayBuffer(dataKey), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: toArrayBuffer(HKDF_SALT), info: toArrayBuffer(HKDF_INFO) },
    material,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign', 'verify']
  );
}
```

## src/crypto/package-format.ts

```ts
import { AES_MODES, AesMode, AesPadding, paddingFor } from './aes-modes';
import { concatBytes, toBase64, utf8 } from './bytes';
import { NOT_A_PACKAGE } from './messages';
import { KEY_WRAP_AAD, KEY_WRAP_SCHEME, KeyEnvelope, PBKDF2_ITERATIONS } from './key-envelope';

/**
 * The `.aes` file: a documented JSON container (see docs/INTEROPERABILITY.md).
 * Everything a receiver needs except the passphrase is inside it.
 */

export const PACKAGE_FORMAT = 'SCE422E-AES-IMAGE';
export const PACKAGE_VERSION = 2;
export const PACKAGE_ALGORITHM = 'AES-256';
export const COUNTER_FORMAT = '128-bit big-endian';
export const AUTH_SCHEME = 'HKDF-SHA256 + HMAC-SHA256';

/** Images are encrypted as raw RGB pixels: 3 bytes per pixel, row by row. */
export const RGB_CHANNELS = 3;

export interface ImageMetadata {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  channels: typeof RGB_CHANNELS;
  pixelFormat: 'RGB8';
  /** Number of RGB bytes before encryption (width × height × 3). */
  originalSize: number;
  /** SHA-256 of the RGB bytes, hex. Lets the receiver prove exact recovery. */
  sha256: string;
}

export interface AesPackage {
  format: typeof PACKAGE_FORMAT;
  version: typeof PACKAGE_VERSION;
  algorithm: typeof PACKAGE_ALGORITHM;
  mode: AesMode;
  padding: AesPadding;
  counterFormat: typeof COUNTER_FORMAT;
  image: ImageMetadata;
  /** Null for ECB; 16-byte IV (CBC) or initial counter (CTR) otherwise. */
  ivB64: string | null;
  ciphertextB64: string;
  keyEnvelope: KeyEnvelope;
  authentication: { scheme: typeof AUTH_SCHEME; tagB64: string };
}

export type UnsignedAesPackage = Omit<AesPackage, 'authentication'>;

/**
 * The exact bytes covered by the HMAC: one canonical header line followed by
 * the raw ciphertext. Every field that influences decryption is in the header,
 * so changing any of them (mode, IV, dimensions, wrapped key...) breaks the tag.
 */
export function buildMacInput(container: UnsignedAesPackage, ciphertext: Uint8Array): Uint8Array {
  const { image, keyEnvelope } = container;
  const header = [
    PACKAGE_FORMAT,
    String(PACKAGE_VERSION),
    PACKAGE_ALGORITHM,
    container.mode,
    container.padding,
    container.counterFormat,
    container.ivB64 ?? '-',
    String(image.width),
    String(image.height),
    toBase64(utf8(image.name)),
    toBase64(utf8(image.mimeType)),
    String(image.originalSize),
    image.sha256,
    String(keyEnvelope.iterations),
    keyEnvelope.saltB64,
    keyEnvelope.nonceB64,
    keyEnvelope.wrappedKeyB64
  ].join('|');
  return concatBytes(utf8(header + '\n'), ciphertext);
}

/** Parses and validates the text of a `.aes` file. Throws a readable error. */
export function parsePackage(source: string): AesPackage {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error(NOT_A_PACKAGE);
  }
  if (!value || typeof value !== 'object') throw new Error('Invalid package structure.');
  const item = value as Partial<AesPackage>;

  if (item.format !== PACKAGE_FORMAT || item.version !== PACKAGE_VERSION || item.algorithm !== PACKAGE_ALGORITHM) {
    throw new Error(`Unsupported package. This application expects ${PACKAGE_FORMAT} version ${PACKAGE_VERSION}.`);
  }
  if (!AES_MODES.includes(item.mode as AesMode)) throw new Error('Unsupported AES mode.');
  const mode = item.mode as AesMode;
  if (item.padding !== paddingFor(mode) || item.counterFormat !== COUNTER_FORMAT) {
    throw new Error('Unsupported padding or counter format.');
  }

  assertValidImage(item.image);

  if (typeof item.ciphertextB64 !== 'string' || !item.keyEnvelope || !item.authentication) {
    throw new Error('Encrypted package is incomplete.');
  }
  const envelope = item.keyEnvelope;
  if (
    envelope.scheme !== KEY_WRAP_SCHEME ||
    envelope.iterations !== PBKDF2_ITERATIONS ||
    envelope.aad !== KEY_WRAP_AAD
  ) {
    throw new Error('Unsupported encrypted-key envelope.');
  }
  if (item.authentication.scheme !== AUTH_SCHEME || typeof item.authentication.tagB64 !== 'string') {
    throw new Error('Missing package authentication tag.');
  }
  if (mode === 'ECB' && item.ivB64 !== null) throw new Error('ECB packages must not contain an IV.');
  if (mode !== 'ECB' && typeof item.ivB64 !== 'string') throw new Error('CBC/CTR packages must contain an IV/counter.');

  return item as AesPackage;
}

function assertValidImage(image: Partial<ImageMetadata> | undefined): asserts image is ImageMetadata {
  if (!image || !isPositiveInteger(image.width) || !isPositiveInteger(image.height)) {
    throw new Error('Image metadata is missing or invalid.');
  }
  const expectedSize = image.width * image.height * RGB_CHANNELS;
  if (image.channels !== RGB_CHANNELS || image.pixelFormat !== 'RGB8' || image.originalSize !== expectedSize) {
    throw new Error('Unsupported image pixel format or dimensions.');
  }
  if (typeof image.name !== 'string' || typeof image.mimeType !== 'string' || typeof image.sha256 !== 'string') {
    throw new Error('Invalid image metadata.');
  }
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1;
}
```

## src/crypto/png.ts

```ts
import { concatBytes, utf8 } from './bytes';
import { NOT_AN_ENCRYPTED_IMAGE } from './messages';

/**
 * A minimal PNG reader and writer for 8-bit RGB pictures with text chunks.
 *
 * We write the file ourselves instead of using a canvas because every byte
 * must survive exactly: the pixels of an encrypted image ARE the ciphertext,
 * and a browser is free to colour-manage or re-encode canvas output.
 *
 * PNG layout: an 8-byte signature, then chunks of [length][type][data][crc].
 * We use IHDR (size), tEXt (key/value text), IDAT (zlib-compressed rows), IEND.
 */

const SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const RGB_CHANNELS = 3;
const COLOR_TYPE_RGB = 2;

export interface PngImage {
  width: number;
  height: number;
  /** width × height × 3 bytes. */
  rgb: Uint8Array;
  /** tEXt chunks: keyword → text. */
  text: Record<string, string>;
}

export async function encodePng(image: PngImage): Promise<Uint8Array> {
  const { width, height, rgb } = image;
  const rowBytes = width * RGB_CHANNELS;
  if (rgb.byteLength !== rowBytes * height) throw new Error('PNG pixel data does not match its size.');

  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header[8] = 8; // bits per channel
  header[9] = COLOR_TYPE_RGB;
  // bytes 10–12: compression, filter and interlace methods, all 0

  // Each row is prefixed with a filter byte. 0 means "stored as is".
  const rows = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(rgb.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }

  const chunks = [
    chunk('IHDR', header),
    ...Object.entries(image.text).map(([key, value]) => chunk('tEXt', utf8(`${key}\0${value}`))),
    chunk('IDAT', await zlib(rows, 'compress')),
    chunk('IEND', new Uint8Array(0))
  ];
  return chunks.reduce(concatBytes, SIGNATURE);
}

export async function decodePng(file: Uint8Array): Promise<PngImage> {
  if (!isPng(file)) throw new Error('Not a PNG file.');
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const decoder = new TextDecoder('latin1');

  let width = 0;
  let height = 0;
  let compressed: Uint8Array = new Uint8Array(0);
  const text: Record<string, string> = {};

  for (let offset = SIGNATURE.length; offset < file.byteLength;) {
    const length = view.getUint32(offset);
    const type = decoder.decode(file.subarray(offset + 4, offset + 8));
    const data = file.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length; // length + type + data + crc

    if (type === 'IHDR') {
      width = view.getUint32(data.byteOffset - file.byteOffset);
      height = view.getUint32(data.byteOffset - file.byteOffset + 4);
      const [bitDepth, colorType, , , interlace] = data.subarray(8);
      if (bitDepth !== 8 || colorType !== COLOR_TYPE_RGB || interlace !== 0) {
        throw new Error(NOT_AN_ENCRYPTED_IMAGE);
      }
    } else if (type === 'tEXt') {
      const separator = data.indexOf(0);
      text[decoder.decode(data.subarray(0, separator))] = decoder.decode(data.subarray(separator + 1));
    } else if (type === 'IDAT') {
      compressed = concatBytes(compressed, data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const rows = await zlib(compressed, 'decompress');
  return { width, height, rgb: removeFilters(rows, width, height), text };
}

export function isPng(file: Uint8Array): boolean {
  return SIGNATURE.every((byte, index) => file[index] === byte);
}

/** Undoes PNG's per-row prediction filters (other tools may use any of the five). */
function removeFilters(rows: Uint8Array, width: number, height: number): Uint8Array {
  const rowBytes = width * RGB_CHANNELS;
  if (rows.byteLength !== (rowBytes + 1) * height) throw new Error('Damaged PNG pixel data.');
  const rgb = new Uint8Array(rowBytes * height);

  for (let y = 0; y < height; y++) {
    const filter = rows[y * (rowBytes + 1)];
    const source = y * (rowBytes + 1) + 1;
    const target = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= RGB_CHANNELS ? rgb[target + x - RGB_CHANNELS] : 0;
      const up = y > 0 ? rgb[target + x - rowBytes] : 0;
      const upLeft = y > 0 && x >= RGB_CHANNELS ? rgb[target + x - rowBytes - RGB_CHANNELS] : 0;
      const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      if (predicted === undefined) throw new Error('Damaged PNG: unknown row filter.');
      rgb[target + x] = (rows[source + x] + predicted) & 0xff;
    }
  }
  return rgb;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeAndData = concatBytes(utf8(type), data);
  const result = new Uint8Array(typeAndData.byteLength + 8);
  const view = new DataView(result.buffer);
  view.setUint32(0, data.byteLength);
  result.set(typeAndData, 4);
  view.setUint32(result.byteLength - 4, crc32(typeAndData));
  return result;
}

/** zlib (deflate) through the platform's built-in streams: browsers, workers and Node. */
async function zlib(data: Uint8Array, direction: 'compress' | 'decompress'): Promise<Uint8Array> {
  const transform = direction === 'compress' ? new CompressionStream('deflate') : new DecompressionStream('deflate');
  const stream = new Blob([data.slice()]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
```

## src/crypto/stats.ts

```ts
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
```

## src/crypto/trace.ts

```ts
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
```

## src/crypto/worker-api.ts

```ts
import { packageToPng, pngToPackage } from './cipher-image';
import { encryptForPreview, exportForOpenSsl, tamperWithPackage } from './demos';
import { decryptImage, encryptImage } from './image-package';
import { analyzeBytes } from './stats';

/**
 * Every function listed here can be called from the page and runs inside the
 * Web Worker. To add one: write it as a normal function and add it below.
 */
export const workerApi = {
  encryptImage,
  decryptImage,
  packageToPng,
  pngToPackage,
  encryptForPreview,
  analyzeBytes,
  tamperWithPackage,
  exportForOpenSsl
};

export type WorkerApi = typeof workerApi;
export type WorkerMethod = keyof WorkerApi;

export interface WorkerRequest {
  id: number;
  method: WorkerMethod;
  args: unknown[];
}

export type WorkerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
```

## src/index.css

```css
@import 'tailwindcss';

/*
 * Design tokens. Each AES mode owns one colour everywhere in the app,
 * so a colour always means the same mode.
 */
@theme {
  --font-sans: 'IBM Plex Sans', system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, monospace;

  --color-paper: #eef2f6;
  --color-surface: #ffffff;
  --color-ink: #14213d;
  --color-muted: #5b6b82;
  --color-line: #d5dde8;
  --color-cobalt: #1f4fd8;

  --color-ecb: #b96a00;
  --color-cbc: #0b7f81;
  --color-ctr: #6243b0;

  --color-ok: #17794f;
  --color-bad: #b3261e;
}

/* Dark theme: the same tokens with different values. Set by the header toggle. */
[data-theme='dark'] {
  --color-paper: #0e1524;
  --color-surface: #172135;
  --color-ink: #e9eef6;
  --color-muted: #9dabc0;
  --color-line: #2c3a53;
  --color-cobalt: #86a8ff;
  --color-ecb: #f0a640;
  --color-cbc: #41c7c9;
  --color-ctr: #ab90f7;
  --color-ok: #52c891;
  --color-bad: #ff8f85;
}

body {
  background: var(--color-paper);
  color: var(--color-ink);
  font-family: var(--font-sans);
}

:focus-visible {
  outline: 2px solid var(--color-cobalt);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
    animation: none !important;
  }
}

/* "How it works": the wire that is carrying data in the current step. */
.wire-flow {
  stroke-dasharray: 5 5;
  animation: wire-flow 0.6s linear infinite;
}

@keyframes wire-flow {
  to {
    stroke-dashoffset: -10;
  }
}
```

## src/lib/diagrams.ts

```ts
import type { AesMode, BlockTrace } from '../crypto';

/**
 * The circuit drawn on the "How it works" screen, as plain data.
 * Each mode has a builder that places nodes and wires on a 360-wide canvas
 * and says in which step each one comes alive. `ModeDiagram` only draws.
 */

export interface DiagramNode {
  id: string;
  kind: 'block' | 'xor' | 'aes';
  x: number;
  y: number;
  /** Side length of a block square. */
  size?: number;
  /** Shown next to a block, and in the detail line when the node is selected. */
  label: string;
  /** Put the label under the block (for blocks with a wire arriving from above). */
  labelBelow?: boolean;
  /** The real bytes at this point of the circuit, if any. */
  value?: Uint8Array;
  /** The step in which this node receives its value. */
  step: number;
}

export interface DiagramWire {
  /** SVG path. */
  path: string;
  /** The step in which data flows through this wire. */
  step: number;
}

export interface Diagram {
  height: number;
  nodes: DiagramNode[];
  wires: DiagramWire[];
  /** One sentence per step. */
  steps: string[];
  /** y of the horizontal "same key" rail through the AES boxes. */
  keyRailY: number;
}

const COLUMNS = [70, 180, 290];
const BLOCK = 52;
const HALF = BLOCK / 2;
const SMALL = 30;
const XOR_RADIUS = 11;
const AES_HALF_HEIGHT = 15;

const vertical = (x: number, fromY: number, toY: number) => `M${x} ${fromY}V${toY}`;
const horizontal = (fromX: number, toX: number, y: number) => `M${fromX} ${y}H${toX}`;

export function buildDiagram(mode: AesMode, trace: BlockTrace[]): Diagram {
  return { ECB: buildEcb, CBC: buildCbc, CTR: buildCtr }[mode](trace);
}

/** ECB: three independent lanes. Plaintext → AES → ciphertext. */
function buildEcb(trace: BlockTrace[]): Diagram {
  const rows = { plain: 50, aes: 150, cipher: 250 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    nodes.push(
      { id: `p${n}`, kind: 'block', x, y: rows.plain, label: `Plaintext ${n}`, value: block.plaintext, step: 0 },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: 'AES-256', step: 1 },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 2
      }
    );
    wires.push(
      { path: vertical(x, rows.plain + HALF, rows.aes - AES_HALF_HEIGHT), step: 1 },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.cipher - HALF), step: 2 }
    );
  });

  return {
    height: 310,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'The picture is cut into 16-byte blocks. These are its first three.',
      'Every block enters AES separately, all with the same key. No block knows about the others.',
      'Each lane produces its ciphertext. The same block in always gives the same block out.'
    ]
  };
}

/** CBC: each block is XORed with the previous ciphertext (the IV for block 1) before AES. */
function buildCbc(trace: BlockTrace[]): Diagram {
  const rows = { plain: 50, xor: 125, aes: 185, cipher: 270 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];
  const ivX = 22;

  nodes.push({
    id: 'iv',
    kind: 'block',
    x: ivX,
    y: rows.xor,
    size: SMALL,
    label: 'IV',
    value: trace[0].chainInput,
    step: 1
  });
  wires.push({ path: horizontal(ivX + SMALL / 2, COLUMNS[0] - XOR_RADIUS, rows.xor), step: 1 });

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    // Block n is mixed in step 2n-1 and encrypted in step 2n... except that
    // blocks 2 and 3 do both in one step to keep the walkthrough short.
    const mixStep = index === 0 ? 1 : index + 2;
    const encryptStep = index === 0 ? 2 : index + 2;

    nodes.push(
      { id: `p${n}`, kind: 'block', x, y: rows.plain, label: `Plaintext ${n}`, value: block.plaintext, step: 0 },
      { id: `xor${n}`, kind: 'xor', x, y: rows.xor, label: `After XOR ${n}`, value: block.aesInput, step: mixStep },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: 'AES-256', step: encryptStep },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: encryptStep
      }
    );
    wires.push(
      { path: vertical(x, rows.plain + HALF, rows.xor - XOR_RADIUS), step: mixStep },
      { path: vertical(x, rows.xor + XOR_RADIUS, rows.aes - AES_HALF_HEIGHT), step: encryptStep },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.cipher - HALF), step: encryptStep }
    );

    // The chain: this ciphertext travels up and across to the next block's XOR.
    const nextX = COLUMNS[index + 1];
    if (nextX) {
      const turnX = x + HALF + 29;
      wires.push({ path: `M${x + HALF} ${rows.cipher}H${turnX}V${rows.xor}H${nextX - XOR_RADIUS}`, step: index + 3 });
    }
  });

  return {
    height: 330,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'The picture is cut into 16-byte blocks. These are its first three.',
      'Block 1 is XORed with the IV: 16 random bytes chosen fresh for this encryption.',
      'AES encrypts the mixed block. That gives ciphertext 1.',
      'Ciphertext 1 travels to block 2 and is XORed in before AES. This link is the chain.',
      'Ciphertext 2 does the same for block 3. Every block now depends on all the blocks before it.'
    ]
  };
}

/** CTR: AES encrypts a counter into keystream; the picture only meets it at the XOR. */
function buildCtr(trace: BlockTrace[]): Diagram {
  const rows = { counter: 50, aes: 135, xor: 200, cipher: 275 };
  const nodes: DiagramNode[] = [];
  const wires: DiagramWire[] = [];

  trace.forEach((block, index) => {
    const x = COLUMNS[index];
    const n = index + 1;
    const plainX = x - 44;
    nodes.push(
      { id: `ctr${n}`, kind: 'block', x, y: rows.counter, label: `Counter ${n}`, value: block.counter, step: 0 },
      { id: `aes${n}`, kind: 'aes', x, y: rows.aes, label: `Keystream ${n}`, value: block.aesOutput, step: 1 },
      {
        id: `p${n}`,
        kind: 'block',
        x: plainX,
        y: rows.xor,
        size: SMALL,
        label: `P${n}`,
        value: block.plaintext,
        step: 2
      },
      {
        id: `xor${n}`,
        kind: 'xor',
        x,
        y: rows.xor,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 2
      },
      {
        id: `c${n}`,
        kind: 'block',
        x,
        y: rows.cipher,
        label: `Ciphertext ${n}`,
        labelBelow: true,
        value: block.ciphertext,
        step: 3
      }
    );
    wires.push(
      { path: vertical(x, rows.counter + HALF, rows.aes - AES_HALF_HEIGHT), step: 1 },
      { path: vertical(x, rows.aes + AES_HALF_HEIGHT, rows.xor - XOR_RADIUS), step: 2 },
      { path: horizontal(plainX + SMALL / 2, x - XOR_RADIUS, rows.xor), step: 2 },
      { path: vertical(x, rows.xor + XOR_RADIUS, rows.cipher - HALF), step: 3 }
    );
  });

  return {
    height: 335,
    nodes,
    wires,
    keyRailY: rows.aes,
    steps: [
      'CTR starts from a random 16-byte counter and adds one for each block. Look at the last byte of each.',
      'AES encrypts the counters, not the picture. The output is a keystream of random-looking bytes. Tap an AES box to see it.',
      'Now the picture comes in from the side. Each plaintext block (P) is XORed with its keystream block.',
      'The XOR result is the ciphertext. No padding is needed, and the same operation decrypts.'
    ]
  };
}
```

## src/lib/image.ts

```ts
/** Turning image files into raw RGB bytes and back. Browser only (uses canvas). */

const RGB_CHANNELS = 3;
const MAX_PIXELS = 12_000_000;

export interface LoadedImage {
  name: string;
  mimeType: string;
  width: number;
  height: number;
  /** Raw pixels, 3 bytes each (red, green, blue), row by row. */
  pixels: Uint8Array;
}

/** Decodes any image the browser understands into raw RGB pixels. */
export async function loadImage(file: Blob, name: string): Promise<LoadedImage> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image. Choose a PNG, JPG or WebP.');

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  if (width * height > MAX_PIXELS) {
    bitmap.close();
    throw new Error('That image is larger than 12 megapixels. Choose a smaller one.');
  }

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  // Transparent areas become white: RGB has no alpha channel.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  const rgba = context.getImageData(0, 0, width, height).data;
  const pixels = new Uint8Array(width * height * RGB_CHANNELS);
  for (let source = 0, target = 0; target < pixels.length; source += 4, target += RGB_CHANNELS) {
    pixels[target] = rgba[source];
    pixels[target + 1] = rgba[source + 1];
    pixels[target + 2] = rgba[source + 2];
  }
  return { name, mimeType: file.type, width, height, pixels };
}

export async function loadImageFromUrl(url: string, name: string): Promise<LoadedImage> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the sample image.');
  return loadImage(await response.blob(), name);
}

/**
 * Paints bytes as RGB pixels. Works for real pixels and for ciphertext alike:
 * ciphertext is simply shown as if it were a picture of the same size.
 */
export function paintPixels(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  bytes: Uint8Array,
  width: number,
  height: number
): void {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const image = context.createImageData(width, height);
  for (let source = 0, target = 0; target < image.data.length; source += RGB_CHANNELS, target += 4) {
    image.data[target] = bytes[source] ?? 0;
    image.data[target + 1] = bytes[source + 1] ?? 0;
    image.data[target + 2] = bytes[source + 2] ?? 0;
    image.data[target + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

export function pixelsToPng(bytes: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  paintPixels(canvas, bytes, width, height);
  return canvas.convertToBlob({ type: 'image/png' });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** "tux-penguin.png" → "tux-penguin" */
export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || 'image';
}
```

## src/lib/modes.ts

```ts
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
```

## src/lib/passphrase.ts

```ts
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
```

## src/lib/theme.ts

```ts
import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const STORAGE_KEY = 'aes-image-lab-theme';

/** Light or dark. Starts from the saved choice, otherwise from the system setting. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Storage can be blocked (private mode); the theme then lasts for this visit only.
    }
  }, [theme]);

  return { theme, toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') };
}

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // fall through to the system setting
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
```

## src/main.tsx

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

## src/screens/CompareScreen.tsx

```tsx
import { useEffect, useState } from 'react';
import { Histogram } from '../components/Histogram';
import { ImagePicker } from '../components/ImagePicker';
import { PixelView } from '../components/PixelView';
import { WipeCompare } from '../components/WipeCompare';
import { AES_MODES, cryptoWorker, type AesMode, type ByteStats } from '../crypto';
import type { LoadedImage } from '../lib/image';
import { MODE_INFO } from '../lib/modes';
import { useLab } from '../state/LabContext';

type View = { bytes: Uint8Array; stats: ByteStats };
type Views = Partial<Record<'original' | AesMode, View>>;

/** The same picture under all three modes, with the numbers that explain the difference. */
export function CompareScreen() {
  const { image } = useLab();
  const views = useModeViews(image);
  const [mode, setMode] = useState<AesMode>('ECB');

  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">One picture, three AES modes</h1>
        <p className="text-muted">
          Same cipher, same key size, yet one mode still shows the picture. Drag the divider across the image, then
          switch modes.
        </p>
      </header>

      <ImagePicker />

      {image && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,26rem)_1fr]">
          {/* On phones the mode cards sit below the picture, so the switch is repeated above it. */}
          <div className="grid grid-cols-3 gap-2 lg:hidden">
            {AES_MODES.map(option => (
              <button
                key={option}
                onClick={() => setMode(option)}
                aria-pressed={mode === option}
                className={`min-h-11 rounded-md border bg-surface text-sm font-semibold ${
                  mode === option ? `${MODE_INFO[option].border} ${MODE_INFO[option].text}` : 'border-line text-muted'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
          <WipeCompare
            original={image.pixels}
            encrypted={views[mode]?.bytes ?? null}
            width={image.width}
            height={image.height}
            encryptedLabel={`${mode} ciphertext`}
            color={MODE_INFO[mode].color}
          />

          <div className="space-y-3">
            <div
              className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3"
              role="radiogroup"
              aria-label="Mode shown in the viewer"
            >
              {AES_MODES.map(option => (
                <ModeCard
                  key={option}
                  mode={option}
                  selected={mode === option}
                  view={views[option]}
                  image={image}
                  onSelect={() => setMode(option)}
                />
              ))}
            </div>
            {views.original && <OriginalStats stats={views.original.stats} />}
            {views.original && views.ECB && <Verdict original={views.original.stats} ecb={views.ECB.stats} />}
          </div>
        </div>
      )}
    </div>
  );
}

/** Encrypts the image in every mode (in the worker) whenever the image changes. */
function useModeViews(image: LoadedImage | null): Views {
  const [views, setViews] = useState<Views>({});

  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    setViews({});

    async function addView(name: keyof Views, bytes: Uint8Array) {
      const stats = await cryptoWorker.analyzeBytes(bytes);
      if (!cancelled) setViews(previous => ({ ...previous, [name]: { bytes, stats } }));
    }

    addView('original', image.pixels);
    for (const mode of AES_MODES) {
      cryptoWorker.encryptForPreview(mode, image.pixels).then(ciphertext => addView(mode, ciphertext));
    }
    return () => {
      cancelled = true;
    };
  }, [image]);

  return views;
}

interface ModeCardProps {
  mode: AesMode;
  selected: boolean;
  view: View | undefined;
  image: LoadedImage;
  onSelect: () => void;
}

/** A mode's thumbnail and statistics. Selecting it shows that mode in the big viewer. */
function ModeCard({ mode, selected, view, image, onSelect }: ModeCardProps) {
  const info = MODE_INFO[mode];
  const stats = view?.stats;
  return (
    <button
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-testid={`panel-${mode}`}
      className={`rounded-lg border bg-surface p-3 text-left transition-colors ${selected ? `${info.border} ring-1 ring-current ${info.text}` : 'border-line hover:border-muted'}`}
    >
      <span className="flex items-center gap-3">
        <span className="w-14 shrink-0">
          <PixelView bytes={view?.bytes ?? null} width={image.width} height={image.height} label="" />
        </span>
        <span>
          <span className={`block text-lg font-semibold ${info.text}`}>{mode}</span>
          <span className="block text-xs text-muted">{info.fullName}</span>
        </span>
      </span>
      <span className="mt-3 block space-y-1 text-sm text-ink">
        <Stat label="Entropy" value={stats ? `${stats.entropyBitsPerByte.toFixed(2)} / 8` : '…'} />
        <Stat label="Repeated blocks" value={stats ? formatPercent(stats.repeatedBlockRatio) : '…'} />
      </span>
      <span className="mt-2 block">{stats && <Histogram counts={stats.histogram} colorClass={info.text} />}</span>
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className="font-mono text-xs leading-5">{value}</span>
    </span>
  );
}

function OriginalStats({ stats }: { stats: ByteStats }) {
  return (
    <p className="text-sm text-muted" data-testid="panel-Original">
      Original picture: entropy <span className="font-mono text-ink">{stats.entropyBitsPerByte.toFixed(2)} / 8</span>{' '}
      bits per byte, <span className="font-mono text-ink">{formatPercent(stats.repeatedBlockRatio)}</span> repeated
      16-byte blocks. Random data scores 8 and 0%.
    </p>
  );
}

/** One plain sentence that reads the numbers for the viewer. */
function Verdict({ original, ecb }: { original: ByteStats; ecb: ByteStats }) {
  const leaks = ecb.repeatedBlockRatio > 0.05;
  return (
    <p className="rounded-lg border-l-4 border-ecb bg-surface p-4 text-sm leading-6">
      {leaks ? (
        <>
          <strong>ECB leaks the outline.</strong> {formatPercent(original.repeatedBlockRatio)} of this picture&rsquo;s
          blocks are copies of another block. ECB turns equal blocks into equal ciphertext, so{' '}
          {formatPercent(ecb.repeatedBlockRatio)} still repeat after encryption. CBC and CTR leave none.
        </>
      ) : (
        <>
          <strong>This picture has few repeated blocks,</strong> so ECB hides it better here. Try Tux: large flat areas
          are where ECB gives the picture away.
        </>
      )}
    </p>
  );
}

function formatPercent(ratio: number): string {
  if (ratio === 0) return '0%';
  return ratio < 0.001 ? '< 0.1%' : `${(ratio * 100).toFixed(1)}%`;
}
```

## src/screens/DecryptScreen.tsx

```tsx
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DamageZoom } from '../components/DamageZoom';
import { PassphraseField } from '../components/PassphraseField';
import { PixelView } from '../components/PixelView';
import { Button, CopyButton, Notice, Panel } from '../components/ui';
import {
  MIN_PASSPHRASE_LENGTH,
  cryptoWorker,
  isPng,
  parsePackage,
  type AesPackage,
  type DecryptionResult,
  type OpenSslExport,
  type TamperResult
} from '../crypto';
import { NOT_AN_ENCRYPTED_IMAGE } from '../crypto/messages';
import { baseName, downloadBlob, pixelsToPng } from '../lib/image';
import { useLab, type PackageFile } from '../state/LabContext';
import { PackageContents } from './EncryptScreen';

/** Open a `.aes` file, verify it and recover the image. */
export function DecryptScreen() {
  const { packageFile, setPackageFile } = useLab();
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DecryptionResult | null>(null);

  const [fileError, setFileError] = useState('');

  /** Accepts the encrypted PNG or the .aes package; both become the same package text. */
  async function openFile(file: File) {
    setFileError('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (file.type.startsWith('image/') && !isPng(bytes)) throw new Error(NOT_AN_ENCRYPTED_IMAGE);
      const json = isPng(bytes) ? await cryptoWorker.pngToPackage(bytes) : new TextDecoder().decode(bytes);
      setPackageFile({ fileName: file.name, json });
    } catch (problem) {
      setPackageFile(null);
      setFileError(problem instanceof Error ? problem.message : 'Could not read that file.');
    }
  }

  // Reading the header needs no passphrase: mode, IV and size are public.
  const parsed = useMemo(() => readPackage(packageFile), [packageFile]);

  useEffect(() => {
    setResult(null);
    setError('');
    setPassphrase(packageFile?.passphrase ?? '');
  }, [packageFile]);

  async function decrypt(file: PackageFile) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await cryptoWorker.decryptImage(file.json, passphrase));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Decryption failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Decrypt an image</h1>
        <p className="text-muted">
          The mode, IV and image size are read from the file. You only supply the passphrase; it unlocks the AES key.
        </p>
      </header>

      <Panel className="space-y-5">
        <FileDrop current={packageFile?.fileName} onFile={openFile} />
        {fileError && <Notice kind="error">{fileError}</Notice>}

        {parsed.error && <Notice kind="error">{parsed.error}</Notice>}

        {parsed.container && packageFile && (
          <>
            <PackageSummary container={parsed.container} />
            <div>
              <label htmlFor="decrypt-passphrase" className="mb-2 block font-semibold">
                Passphrase
              </label>
              <PassphraseField
                id="decrypt-passphrase"
                value={passphrase}
                onChange={setPassphrase}
                placeholder="From the sender"
              />
              {packageFile.passphrase && passphrase === packageFile.passphrase && (
                <p className="mt-1 text-xs text-muted">Filled in from the image you just encrypted.</p>
              )}
            </div>
            <Button
              variant="primary"
              disabled={busy || passphrase.length < MIN_PASSPHRASE_LENGTH}
              onClick={() => decrypt(packageFile)}
              className="w-full sm:w-auto"
            >
              {busy ? 'Decrypting…' : 'Decrypt and verify'}
            </Button>
          </>
        )}
        {error && <Notice kind="error">{error}</Notice>}
      </Panel>

      {result && packageFile && (
        <>
          <Recovered result={result} />
          <TamperTest file={packageFile} passphrase={passphrase} result={result} />
          <OtherTools file={packageFile} passphrase={passphrase} result={result} />
        </>
      )}
    </div>
  );
}

/** Click to choose a file, or drag one onto the box. */
function FileDrop({ current, onFile }: { current: string | undefined; onFile: (file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  return (
    <label
      onDragOver={event => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
      className={`block cursor-pointer rounded-md border border-dashed p-6 text-center focus-within:outline-2 focus-within:outline-cobalt ${dragging ? 'border-cobalt bg-paper' : 'border-muted hover:border-ink'}`}
    >
      <span className="font-medium">{current ?? 'Choose the encrypted image'}</span>
      <span className="mt-1 block text-sm text-muted">
        {current ? 'Choose a different file' : 'Drop it here or click. Accepts the encrypted .png or the .aes file.'}
      </span>
      <input
        type="file"
        accept=".png,.aes,image/png,application/json"
        className="sr-only"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function readPackage(file: PackageFile | null): { container?: AesPackage; error?: string } {
  if (!file) return {};
  try {
    return { container: parsePackage(file.json) };
  } catch (problem) {
    return { error: problem instanceof Error ? problem.message : 'Could not read that file.' };
  }
}

function PackageSummary({ container }: { container: AesPackage }) {
  const { image } = container;
  return (
    <div className="space-y-3">
      <p className="text-sm">
        <strong>AES-256-{container.mode}</strong> image, {image.width} × {image.height} px, originally named{' '}
        {image.name}.
      </p>
      <PackageContents container={container} />
    </div>
  );
}

function Recovered({ result }: { result: DecryptionResult }) {
  const { image, pixels } = result;
  const checks = [
    'AES key unlocked with the passphrase',
    'HMAC-SHA256 tag matches: the file was not altered',
    'SHA-256 of the pixels matches the original'
  ];

  async function save() {
    downloadBlob(await pixelsToPng(pixels, image.width, image.height), `${baseName(image.name)}-recovered.png`);
  }

  return (
    <Panel className="grid gap-5 sm:grid-cols-[minmax(0,16rem)_1fr]">
      <PixelView bytes={pixels} width={image.width} height={image.height} label="Recovered image" />
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Image recovered, bit for bit</h2>
        <ul className="space-y-1 text-sm">
          {checks.map(check => (
            <li key={check} className="flex gap-2">
              <span className="text-ok" aria-hidden>
                ✓
              </span>
              {check}
            </li>
          ))}
        </ul>
        <Button onClick={save}>Save as PNG</Button>
      </div>
    </Panel>
  );
}

interface ToolProps {
  file: PackageFile;
  passphrase: string;
  result: DecryptionResult;
}

/** Flip one bit of the ciphertext and watch what the integrity check does. */
function TamperTest({ file, passphrase, result }: ToolProps) {
  const [outcome, setOutcome] = useState<TamperResult | null>(null);
  const { image, mode } = result;

  const explanation = {
    ECB: 'In ECB the flipped bit scrambles its own 16-byte block and nothing else.',
    CBC: 'In CBC the flipped bit scrambles its own block and flips the same bit in the next block.',
    CTR: 'In CTR the flipped bit changes exactly the same bit of the picture: an attacker could edit pixels on purpose.'
  }[mode];

  return (
    <Collapsible title="Tamper test" summary="Flip one bit of the ciphertext and see what happens">
      <div className="max-w-2xl space-y-1">
        <p className="text-sm text-muted">
          ECB, CBC and CTR hide data but do not notice when it is changed. This flips a single bit in the middle of the
          ciphertext and tries again.
        </p>
      </div>
      <Button onClick={async () => setOutcome(await cryptoWorker.tamperWithPackage(file.json, passphrase))}>
        Flip one bit and decrypt
      </Button>

      {outcome && (
        <div className="space-y-4">
          <p className={outcome.rejectedByHmac ? 'text-sm font-medium text-ok' : 'text-sm font-medium text-bad'}>
            {outcome.rejectedByHmac
              ? 'Rejected: the HMAC tag no longer matches, so the lab refuses this file.'
              : 'Not detected.'}
          </p>
          <p className="max-w-2xl text-sm leading-6">
            Without that check AES would have returned a picture with{' '}
            <strong>
              {outcome.damagedBytes} wrong {outcome.damagedBytes === 1 ? 'byte' : 'bytes'}
            </strong>{' '}
            and no warning. {explanation} The changed pixels are outlined in red:
          </p>
          <DamageZoom
            original={result.pixels}
            tampered={outcome.pixels}
            width={image.width}
            height={image.height}
            firstDamagedByte={outcome.firstDamagedByte}
          />
          <p className="font-mono text-xs text-muted">
            Flipped the top bit of ciphertext byte {outcome.flippedByteIndex.toLocaleString()}
          </p>
        </div>
      )}
    </Collapsible>
  );
}

/** Proof that the file is ordinary AES: decrypt it with Python or OpenSSL instead of this lab. */
function OtherTools({ file, passphrase, result }: ToolProps) {
  const [exported, setExported] = useState<OpenSslExport | null>(null);
  const { image } = result;
  const binName = `${baseName(baseName(file.fileName))}.bin`;
  const pythonCommand = `python decrypt_aes_image.py ${file.fileName} --output recovered.png`;
  const viewCommand = `python -c "from PIL import Image; Image.frombytes('RGB', (${image.width}, ${image.height}), open('pixels.rgb','rb').read()).save('recovered.png')"`;

  return (
    <Collapsible title="Decrypt it without this lab" summary="With Python or OpenSSL">
      <div className="max-w-2xl space-y-1">
        <p className="text-sm text-muted">
          The file format is documented, and the ciphertext is standard AES. Two independent ways to open it:
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Python</h3>
        <p className="text-sm text-muted">
          A short script using the <code className="font-mono">cryptography</code> library. It asks for the passphrase.{' '}
          <a href="/interop/decrypt_aes_image.py" download className="font-medium text-cobalt hover:underline">
            Download the script
          </a>
        </p>
        <Command text="python -m pip install cryptography pillow" />
        <Command text={pythonCommand} />
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">OpenSSL</h3>
        <p className="text-sm text-muted">
          OpenSSL works with a raw key, so this reveals the unlocked AES key on your screen. Use it for demonstration
          only.
        </p>
        {!exported && (
          <Button
            onClick={async () => setExported(await cryptoWorker.exportForOpenSsl(file.json, passphrase, binName))}
          >
            Reveal key and build the command
          </Button>
        )}
        {exported && (
          <>
            <Button onClick={() => downloadBlob(new Blob([exported.ciphertext.slice()]), binName)}>
              Download {binName}
            </Button>
            <Command text={exported.command} />
            <p className="text-sm text-muted">That writes the raw RGB pixels. To turn them into a PNG:</p>
            <Command text={viewCommand} />
          </>
        )}
      </div>
    </Collapsible>
  );
}

/** A panel that starts closed, to keep the page short until the tool is wanted. */
function Collapsible({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
        <span>
          <span className="block text-xl font-semibold">{title}</span>
          <span className="block text-sm text-muted">{summary}</span>
        </span>
        <span className="text-2xl leading-none text-muted group-open:rotate-45" aria-hidden>
          +
        </span>
      </summary>
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </details>
  );
}

function Command({ text }: { text: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md bg-ink px-3 py-2.5">
      <code className="font-mono text-xs leading-5 break-all text-paper">{text}</code>
      <span className="rounded bg-surface px-2 py-0.5">
        <CopyButton value={text} />
      </span>
    </div>
  );
}
```

## src/screens/EncryptScreen.tsx

```tsx
import { useEffect, useState, type ReactNode } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { PassphraseField } from '../components/PassphraseField';
import { PixelView } from '../components/PixelView';
import { Button, Notice, Panel, ValueRow } from '../components/ui';
import {
  AES_MODES,
  MIN_PASSPHRASE_LENGTH,
  cryptoWorker,
  fromBase64,
  fromHex,
  generateIvBase64,
  randomBytes,
  toBase64,
  toBase64Url,
  toHex,
  type AesMode,
  type AesPackage,
  type EncryptionResult
} from '../crypto';
import { baseName, downloadBlob, type LoadedImage } from '../lib/image';
import { MODE_INFO } from '../lib/modes';
import { useLab } from '../state/LabContext';

/** Encrypt an image into a portable, passphrase-protected `.aes` file. */
export function EncryptScreen() {
  const { image, setPackageFile, goTo } = useLab();
  const [mode, setMode] = useState<AesMode>('CBC');
  const [ivHex, setIvHex] = useState(() => newIvHex('CBC'));
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<EncryptionResult | null>(null);

  // A result belongs to one image; picking another image clears it.
  useEffect(() => setResult(null), [image]);

  function chooseMode(next: AesMode) {
    setMode(next);
    setIvHex(newIvHex(next));
    setResult(null);
  }

  const ivProblem = MODE_INFO[mode].ivLabel ? validateIv(ivHex) : '';
  const ready = image && !busy && !ivProblem && passphrase.length >= MIN_PASSPHRASE_LENGTH;

  async function encrypt(source: LoadedImage) {
    setBusy(true);
    setError('');
    try {
      const { pixels, ...details } = source;
      const ivB64 = MODE_INFO[mode].ivLabel ? toBase64(fromHex(ivHex)) : null;
      setResult(await cryptoWorker.encryptImage({ pixels, image: details, mode, passphrase, ivB64 }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  }

  const fileName = image ? `${baseName(image.name)}-${mode.toLowerCase()}.aes` : '';

  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Encrypt an image</h1>
        <p className="text-muted">
          A fresh 256-bit key is generated for every image. The key itself is then encrypted with your passphrase, so
          the file you send never contains a usable key.
        </p>
      </header>

      <Panel className="space-y-6">
        <Step number={1} title="Choose the image">
          <ImagePicker />
        </Step>

        <Step number={2} title="Choose the mode">
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="AES mode">
            {AES_MODES.map(option => (
              <button
                key={option}
                role="radio"
                aria-checked={mode === option}
                onClick={() => chooseMode(option)}
                className={`rounded-md border p-3 text-left transition-colors ${
                  mode === option ? `${MODE_INFO[option].border} bg-paper` : 'border-line hover:border-muted'
                }`}
              >
                <span className={`font-semibold ${MODE_INFO[option].text}`}>{option}</span>
                <span className="ml-2 text-sm text-muted">{MODE_INFO[option].fullName}</span>
                <span className="mt-1 block text-xs leading-5 text-muted">{MODE_INFO[option].summary}</span>
              </button>
            ))}
          </div>
        </Step>

        <Step number={3} title={MODE_INFO[mode].ivLabel ?? 'Initialization vector'}>
          {MODE_INFO[mode].ivLabel ? (
            <div>
              <div className="flex flex-col gap-x-3 rounded-md border border-line px-3 focus-within:border-cobalt sm:flex-row sm:items-center">
                <input
                  aria-label={`${MODE_INFO[mode].ivLabel}, 32 hexadecimal characters`}
                  value={ivHex}
                  onChange={event => setIvHex(event.target.value.trim())}
                  spellCheck={false}
                  className="min-w-0 flex-1 bg-transparent py-2.5 font-mono text-xs outline-none sm:text-sm"
                />
                <button
                  onClick={() => setIvHex(newIvHex(mode))}
                  className="pb-2 text-left text-sm font-medium text-cobalt hover:underline sm:pb-0"
                >
                  New random value
                </button>
              </div>
              <p className={`mt-1 text-xs ${ivProblem ? 'text-bad' : 'text-muted'}`}>
                {ivProblem ||
                  '16 random bytes, shown in hex. Not secret: it is stored in the file. It must be new for every encryption.'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted">ECB has no IV. That is exactly why equal blocks give equal ciphertext.</p>
          )}
        </Step>

        <Step number={4} title="Set a passphrase to protect the key">
          <PassphraseField
            id="encrypt-passphrase"
            value={passphrase}
            onChange={setPassphrase}
            placeholder={`${MIN_PASSPHRASE_LENGTH}+ characters`}
            onGenerate={() => setPassphrase(toBase64Url(randomBytes(24)))}
          />
          <p className="mt-1 text-xs text-muted">
            The receiver needs this passphrase. Send it separately from the file.
          </p>
        </Step>

        <Button
          variant="primary"
          disabled={!ready}
          onClick={() => image && encrypt(image)}
          className="w-full sm:w-auto"
        >
          {busy ? 'Encrypting…' : `Encrypt with AES-256-${mode}`}
        </Button>
        {error && <Notice kind="error">{error}</Notice>}
      </Panel>

      {result && image && (
        <EncryptionOutcome
          result={result}
          image={image}
          fileName={fileName}
          onDecrypt={() => {
            setPackageFile({ fileName, json: result.packageJson, passphrase });
            goTo('decrypt');
          }}
        />
      )}
    </div>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 flex items-baseline gap-2 font-semibold">
        <span className="font-mono text-sm text-muted">{number}</span>
        {title}
      </h2>
      {children}
    </div>
  );
}

interface OutcomeProps {
  result: EncryptionResult;
  image: LoadedImage;
  fileName: string;
  onDecrypt: () => void;
}

function EncryptionOutcome({ result, image, fileName, onDecrypt }: OutcomeProps) {
  const { container, ciphertext, packageJson } = result;

  const pngName = `${baseName(fileName)}.encrypted.png`;

  async function downloadEncryptedPng() {
    const png = await cryptoWorker.packageToPng(packageJson);
    downloadBlob(new Blob([png.slice()], { type: 'image/png' }), pngName);
  }

  return (
    <Panel className="space-y-5">
      <Notice kind="success">Encrypted with AES-256-{container.mode}.</Notice>

      <div className="grid grid-cols-2 gap-3 sm:max-w-xl">
        <figure>
          <PixelView bytes={image.pixels} width={image.width} height={image.height} label="Original image" />
          <figcaption className="mt-1 text-xs text-muted">Original</figcaption>
        </figure>
        <figure>
          <PixelView bytes={ciphertext} width={image.width} height={image.height} label="Encrypted image" />
          <figcaption className="mt-1 text-xs text-muted">Encrypted image: its pixels are the ciphertext</figcaption>
        </figure>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={downloadEncryptedPng}>
            Download encrypted image (.png)
          </Button>
          <Button onClick={() => downloadBlob(new Blob([packageJson], { type: 'application/json' }), fileName)}>
            Download as {fileName}
          </Button>
          <Button onClick={onDecrypt}>Decrypt it now</Button>
        </div>
        <p className="max-w-2xl text-xs leading-5 text-muted">
          Both files hold the same data and both can be decrypted. Send the PNG as a file or document: chat apps that
          compress photos change the pixels, and the integrity check will then reject it.
        </p>
      </div>

      <PackageContents container={container} />
    </Panel>
  );
}

/** Every value stored in the `.aes` file, so nothing about the process is hidden. */
export function PackageContents({ container }: { container: AesPackage }) {
  const { keyEnvelope, image } = container;
  return (
    <details className="rounded-md border border-line px-4">
      <summary className="cursor-pointer py-3 text-sm font-medium">What is inside the file</summary>
      <ValueRow label="Mode and padding" value={`AES-256-${container.mode}, padding: ${container.padding}`} />
      {container.ivB64 && (
        <ValueRow
          label={MODE_INFO[container.mode].ivLabel!}
          value={toHex(fromBase64(container.ivB64))}
          hint="Public. Needed to decrypt."
        />
      )}
      <ValueRow
        label="Encrypted AES key"
        value={keyEnvelope.wrappedKeyB64}
        hint="The 256-bit image key, encrypted with AES-256-GCM. Useless without the passphrase."
      />
      <ValueRow
        label="PBKDF2 salt"
        value={keyEnvelope.saltB64}
        hint={`Passphrase is stretched with ${keyEnvelope.iterations.toLocaleString()} rounds of PBKDF2-HMAC-SHA256.`}
      />
      <ValueRow label="GCM nonce" value={keyEnvelope.nonceB64} />
      <ValueRow
        label="HMAC-SHA256 tag"
        value={container.authentication.tagB64}
        hint="Detects any change to the file."
      />
      <ValueRow
        label="SHA-256 of the original pixels"
        value={image.sha256}
        hint="Proves the recovered image is identical."
      />
    </details>
  );
}

function newIvHex(mode: AesMode): string {
  const ivB64 = generateIvBase64(mode);
  return ivB64 ? toHex(fromBase64(ivB64)) : '';
}

function validateIv(ivHex: string): string {
  return /^[0-9a-f]{32}$/i.test(ivHex) ? '' : 'Enter exactly 32 hexadecimal characters (16 bytes).';
}
```

## src/screens/LearnScreen.tsx

```tsx
import { useEffect, useMemo, useState } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { ModeDiagram } from '../components/ModeDiagram';
import { Button, Panel } from '../components/ui';
import {
  AES_BLOCK_BYTES,
  AES_KEY_BYTES,
  AES_MODES,
  modeUsesIv,
  randomBytes,
  toHex,
  traceMode,
  type AesMode,
  type BlockTrace
} from '../crypto';
import { buildDiagram } from '../lib/diagrams';
import { MODE_INFO } from '../lib/modes';
import { useLab } from '../state/LabContext';

const BLOCKS_SHOWN = 3;

/** Walks through a mode with the real bytes of the chosen picture. */
export function LearnScreen() {
  const { image } = useLab();
  const [mode, setMode] = useState<AesMode>('ECB');
  const [key, setKey] = useState(() => randomBytes(AES_KEY_BYTES));
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const trace = useMemo(() => {
    if (!image) return null;
    const iv = modeUsesIv(mode) ? randomBytes(AES_BLOCK_BYTES) : null;
    return traceMode(mode, key, iv, image.pixels.slice(0, BLOCKS_SHOWN * AES_BLOCK_BYTES));
  }, [image, mode, key]);

  const diagram = useMemo(() => (trace ? buildDiagram(mode, trace) : null), [mode, trace]);
  const lastStep = diagram ? diagram.steps.length - 1 : 0;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Start over whenever the inputs change.
  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [image, mode, key]);

  // Auto-play: advance one step at a time, then stop at the end.
  useEffect(() => {
    if (!playing) return;
    if (step >= lastStep) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), 1600);
    return () => clearTimeout(timer);
  }, [playing, step, lastStep]);

  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">How each mode works</h1>
        <p className="text-muted">
          The circuit below runs on the real first three blocks of the selected picture and a real random key. Each
          square is one block: 16 cells, one per byte, coloured by value.
        </p>
      </header>

      <ImagePicker />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="AES mode">
        {AES_MODES.map(option => (
          <button
            key={option}
            role="tab"
            aria-selected={mode === option}
            onClick={() => setMode(option)}
            className={`min-h-11 rounded-md border px-5 py-2 text-sm font-semibold ${
              mode === option
                ? `${MODE_INFO[option].border} ${MODE_INFO[option].text} bg-surface`
                : 'border-line text-muted hover:border-muted'
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      {trace && diagram && (
        <Panel className="space-y-5">
          <p className="min-h-12 max-w-2xl text-sm leading-6" aria-live="polite">
            <span className="font-mono text-muted">
              Step {step + 1} of {diagram.steps.length}.
            </span>{' '}
            {diagram.steps[step]}
          </p>

          <ModeDiagram
            diagram={diagram}
            step={step}
            color={MODE_INFO[mode].color}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />

          {step === lastStep && <Conclusion mode={mode} trace={trace} />}

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setStep(step - 1)} disabled={step === 0}>
              Back
            </Button>
            <Button variant="primary" onClick={() => setStep(step + 1)} disabled={step === lastStep}>
              Next step
            </Button>
            <Button onClick={() => (step === lastStep ? (setStep(0), setPlaying(true)) : setPlaying(!playing))}>
              {playing ? 'Pause' : step === lastStep ? 'Replay' : 'Play'}
            </Button>
            <Button onClick={() => setKey(randomBytes(AES_KEY_BYTES))}>New random key</Button>
          </div>
          <p className="font-mono text-xs break-all text-muted">Key: {toHex(key)}</p>
        </Panel>
      )}

      <AesRoundNote />
    </div>
  );
}

/** Reads the result for the viewer: did equal inputs stay equal? */
function Conclusion({ mode, trace }: { mode: AesMode; trace: BlockTrace[] }) {
  const same = (a: Uint8Array, b: Uint8Array) => toHex(a) === toHex(b);
  const equalInputs = same(trace[0].plaintext, trace[1].plaintext);
  const equalOutputs = same(trace[0].ciphertext, trace[1].ciphertext);

  let message: string;
  if (!equalInputs) {
    message =
      'These plaintext blocks are all different, so every mode gives different ciphertext here. Pick Tux to see equal blocks: its top-left corner is plain white.';
  } else if (equalOutputs) {
    message =
      'Plaintext 1 and 2 are identical, and so are ciphertext 1 and 2. Anyone can see which parts of the picture are the same. This is the ECB leak.';
  } else {
    message = `Plaintext 1 and 2 are identical, but their ciphertext is completely different. ${mode} hides the repetition.`;
  }
  return (
    <p className={`max-w-2xl rounded-md border-l-4 bg-paper p-3 text-sm leading-6 ${MODE_INFO[mode].border}`}>
      {message}
    </p>
  );
}

function AesRoundNote() {
  const operations = [
    ['SubBytes', 'replaces every byte using a fixed lookup table'],
    ['ShiftRows', 'rotates the rows of the 4 × 4 block'],
    ['MixColumns', 'blends the four bytes of each column'],
    ['AddRoundKey', 'XORs the block with a key derived for this round']
  ];
  return (
    <Panel className="max-w-2xl">
      <h2 className="text-xl font-semibold">Inside the AES box</h2>
      <p className="mt-1 text-sm leading-6 text-muted">
        Every arrow marked AES-256 above is the same block cipher. It treats the 16 bytes as a 4 × 4 grid and runs 14
        rounds of four operations (the last round skips MixColumns):
      </p>
      <ol className="mt-3 space-y-1 text-sm">
        {operations.map(([name, description], index) => (
          <li key={name} className="flex gap-3">
            <span className="font-mono text-muted">{index + 1}</span>
            <span>
              <strong>{name}</strong> {description}.
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
```

## src/state/LabContext.tsx

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadImageFromUrl, type LoadedImage } from '../lib/image';

/** State shared by all screens: the picture being worked on and the last package made. */

export interface PackageFile {
  fileName: string;
  json: string;
  /** Set only when coming straight from the Encrypt screen, to save retyping. */
  passphrase?: string;
}

export type Screen = 'compare' | 'encrypt' | 'decrypt' | 'learn';

interface Lab {
  image: LoadedImage | null;
  setImage: (image: LoadedImage) => void;
  packageFile: PackageFile | null;
  setPackageFile: (file: PackageFile | null) => void;
  screen: Screen;
  goTo: (screen: Screen) => void;
}

export const SAMPLES = [
  { name: 'tux-penguin.png', label: 'Tux', url: '/samples/tux-penguin.png' },
  { name: 'alice.png', label: 'Alice', url: '/samples/alice.png' }
];

const SCREENS: Screen[] = ['compare', 'encrypt', 'decrypt', 'learn'];
const LabContext = createContext<Lab | null>(null);

function screenFromHash(): Screen {
  const hash = window.location.hash.slice(1) as Screen;
  return SCREENS.includes(hash) ? hash : 'compare';
}

export function LabProvider({ children }: { children: ReactNode }) {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [packageFile, setPackageFile] = useState<PackageFile | null>(null);
  const [screen, setScreen] = useState<Screen>(screenFromHash);

  // Start with the assignment's penguin so no screen is ever empty.
  useEffect(() => {
    loadImageFromUrl(SAMPLES[0].url, SAMPLES[0].name).then(setImage, () => undefined);
  }, []);

  // The current screen lives in the URL hash, so the back button and links work.
  useEffect(() => {
    const onHashChange = () => setScreen(screenFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const goTo = (next: Screen) => {
    window.location.hash = next;
    window.scrollTo({ top: 0 });
  };

  return (
    <LabContext.Provider value={{ image, setImage, packageFile, setPackageFile, screen, goTo }}>
      {children}
    </LabContext.Provider>
  );
}

export function useLab(): Lab {
  const lab = useContext(LabContext);
  if (!lab) throw new Error('useLab must be used inside <LabProvider>.');
  return lab;
}
```

## public/interop/decrypt_aes_image.py

```python
#!/usr/bin/env python3
"""Decrypt SCE422E-AES-IMAGE v2 packages created by AES Image Lab.

Install:  python -m pip install cryptography pillow
Run:      python decrypt_aes_image.py photo-ecb.png --output recovered.png
          (works with the encrypted .png and with the .aes package)
The passphrase is requested interactively unless --password is supplied.
"""

from __future__ import annotations

import argparse
import base64
import getpass
import hashlib
import hmac
import json
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes, padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from PIL import Image

FORMAT = "SCE422E-AES-IMAGE"
VERSION = 2
KEY_WRAP_AAD = b"SCE422E-KEY-WRAP-v1"
PBKDF2_ITERATIONS = 600_000
HKDF_SALT = b"SCE422E-AES-IMAGE-V2"
HKDF_INFO = b"HMAC-SHA256"


def b64d(value: str) -> bytes:
    return base64.b64decode(value, validate=True)


def b64e(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")


def make_mac_header(package: dict) -> bytes:
    image = package["image"]
    envelope = package["keyEnvelope"]
    name_b64 = b64e(image["name"].encode("utf-8"))
    mime_b64 = b64e(image["mimeType"].encode("utf-8"))
    fields = [
        FORMAT,
        str(VERSION),
        "AES-256",
        package["mode"],
        package["padding"],
        package["counterFormat"],
        package["ivB64"] if package["ivB64"] is not None else "-",
        str(image["width"]),
        str(image["height"]),
        name_b64,
        mime_b64,
        str(image["originalSize"]),
        image["sha256"],
        str(envelope["iterations"]),
        envelope["saltB64"],
        envelope["nonceB64"],
        envelope["wrappedKeyB64"],
    ]
    # This exact ASCII header + LF + raw ciphertext bytes is the HMAC input.
    return ("|".join(fields) + "\n").encode("ascii")


def unlock_data_key(envelope: dict, passphrase: str) -> bytes:
    if envelope.get("scheme") != "PBKDF2-HMAC-SHA256+A256GCM":
        raise ValueError("Unsupported key envelope scheme")
    if envelope.get("iterations") != PBKDF2_ITERATIONS or envelope.get("aad") != KEY_WRAP_AAD.decode("ascii"):
        raise ValueError("Unsupported key envelope parameters")
    salt = b64d(envelope["saltB64"])
    nonce = b64d(envelope["nonceB64"])
    wrapped_key = b64d(envelope["wrappedKeyB64"])
    if len(salt) != 16 or len(nonce) != 12:
        raise ValueError("Invalid key-wrapping salt or nonce length")
    wrapping_key = PBKDF2HMAC(
        algorithm=hashes.SHA256(), length=32, salt=salt, iterations=PBKDF2_ITERATIONS
    ).derive(passphrase.encode("utf-8"))
    try:
        data_key = AESGCM(wrapping_key).decrypt(nonce, wrapped_key, KEY_WRAP_AAD)
    except InvalidTag as exc:
        raise ValueError("Wrong passphrase or damaged encrypted key envelope") from exc
    if len(data_key) != 32:
        raise ValueError("Unwrapped AES key is not 256 bits")
    return data_key


def authenticate_package(package: dict, data_key: bytes, ciphertext: bytes) -> None:
    derived_mac_key = HKDF(
        algorithm=hashes.SHA256(), length=32, salt=HKDF_SALT, info=HKDF_INFO
    ).derive(data_key)
    actual = hmac.new(derived_mac_key, make_mac_header(package) + ciphertext, hashlib.sha256).digest()
    supplied = b64d(package["authentication"]["tagB64"])
    if not hmac.compare_digest(actual, supplied):
        raise ValueError("HMAC verification failed: package or metadata was changed")


def decrypt_payload(package: dict, data_key: bytes, ciphertext: bytes) -> bytes:
    mode_name = package["mode"]
    if mode_name == "ECB":
        decryptor = Cipher(algorithms.AES(data_key), modes.ECB()).decryptor()
        padded = decryptor.update(ciphertext) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return unpadder.update(padded) + unpadder.finalize()
    if mode_name == "CBC":
        iv = b64d(package["ivB64"])
        if len(iv) != 16:
            raise ValueError("CBC IV must be 16 bytes")
        decryptor = Cipher(algorithms.AES(data_key), modes.CBC(iv)).decryptor()
        padded = decryptor.update(ciphertext) + decryptor.finalize()
        unpadder = padding.PKCS7(128).unpadder()
        return unpadder.update(padded) + unpadder.finalize()
    if mode_name == "CTR":
        iv = b64d(package["ivB64"])
        if len(iv) != 16:
            raise ValueError("CTR initial counter must be 16 bytes")
        decryptor = Cipher(algorithms.AES(data_key), modes.CTR(iv)).decryptor()
        # Standard 128-bit big-endian counter, the same as the web app
        # (src/crypto/ctr-mode.ts), so every counter value decrypts correctly.
        return decryptor.update(ciphertext) + decryptor.finalize()
    raise ValueError(f"Unsupported mode: {mode_name}")


PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_TEXT_KEY = "SCE422E-AES-IMAGE"


def load_package(path: Path) -> dict:
    """Read either a .aes JSON package or an encrypted PNG made by the lab.

    In the PNG form the ciphertext is stored as the picture's RGB pixels and
    the rest of the package travels in a PNG text chunk (Base64 of the JSON).
    """
    raw = path.read_bytes()
    if not raw.startswith(PNG_SIGNATURE):
        return json.loads(raw.decode("utf-8"))

    with Image.open(path) as picture:
        header_b64 = getattr(picture, "text", {}).get(PNG_TEXT_KEY)
        if header_b64 is None:
            raise ValueError("This PNG is not an encrypted image from AES Image Lab")
        pixel_bytes = picture.convert("RGB").tobytes()

    package = json.loads(b64d(header_b64).decode("utf-8"))
    ciphertext = pixel_bytes[: int(package.pop("ciphertextLength"))]
    package["ciphertextB64"] = base64.b64encode(ciphertext).decode("ascii")
    return package


def main() -> int:
    parser = argparse.ArgumentParser(description="Decrypt an SCE422E AES image package using Python.")
    parser.add_argument("package", type=Path, help=".aes package or encrypted .png")
    parser.add_argument("--output", type=Path, help="Output PNG path (default: <name>-recovered.png)")
    parser.add_argument("--password", help="Passphrase (less safe than the interactive prompt)")
    args = parser.parse_args()

    try:
        package = load_package(args.package)
        if package.get("format") != FORMAT or package.get("version") != VERSION:
            raise ValueError("Expected SCE422E-AES-IMAGE package version 2")
        if package.get("algorithm") != "AES-256" or package.get("counterFormat") != "128-bit big-endian":
            raise ValueError("Unsupported algorithm or counter format")
        if package.get("mode") not in ("ECB", "CBC", "CTR"):
            raise ValueError("Unsupported AES mode")
        expected_padding = "NONE" if package["mode"] == "CTR" else "PKCS7"
        if package.get("padding") != expected_padding:
            raise ValueError("Padding declaration does not match the selected mode")
        if package.get("image", {}).get("pixelFormat") != "RGB8" or package["image"].get("channels") != 3:
            raise ValueError("Only RGB8 pixel packages are supported")
        passphrase = args.password if args.password is not None else getpass.getpass("Package passphrase: ")
        if len(passphrase) < 12:
            raise ValueError("Passphrase must contain at least 12 characters")

        ciphertext = b64d(package["ciphertextB64"])
        data_key = unlock_data_key(package["keyEnvelope"], passphrase)
        authenticate_package(package, data_key, ciphertext)
        pixels = decrypt_payload(package, data_key, ciphertext)

        image_meta = package["image"]
        expected_size = int(image_meta["width"]) * int(image_meta["height"]) * 3
        if len(pixels) != expected_size or len(pixels) != int(image_meta["originalSize"]):
            raise ValueError("Recovered RGB byte length does not match image dimensions")
        digest = hashlib.sha256(pixels).hexdigest()
        if not hmac.compare_digest(digest, image_meta["sha256"]):
            raise ValueError("SHA-256 mismatch: recovered pixels do not match sender's pixels")

        output_path = args.output or args.package.with_name(Path(image_meta["name"]).stem + "-recovered.png")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        image = Image.frombytes("RGB", (int(image_meta["width"]), int(image_meta["height"])), pixels)
        image.save(output_path, format="PNG")
        print("\nDECRYPTION SUCCESS")
        print(f"Mode:       AES-256-{package['mode']}")
        print("HMAC:       VERIFIED")
        print("SHA-256:    MATCHED")
        print(f"Dimensions: {image_meta['width']} x {image_meta['height']}")
        print(f"Output:     {output_path.resolve()}")
        return 0
    except Exception as exc:  # noqa: BLE001 - command-line tool reports actionable errors
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
```
