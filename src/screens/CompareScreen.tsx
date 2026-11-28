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
