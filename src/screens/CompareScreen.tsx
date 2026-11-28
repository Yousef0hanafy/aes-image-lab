import { useEffect, useState } from 'react';
import { Histogram } from '../components/Histogram';
import { ImagePicker } from '../components/ImagePicker';
import { PixelView } from '../components/PixelView';
import { AES_MODES, cryptoWorker, type AesMode, type ByteStats } from '../crypto';
import type { LoadedImage } from '../lib/image';
import { MODE_INFO } from '../lib/modes';
import { useLab } from '../state/LabContext';

type View = { bytes: Uint8Array; stats: ByteStats };
type Views = Partial<Record<'original' | AesMode, View>>;

/** The same picture under all three modes, side by side, with the numbers that explain the difference. */
export function CompareScreen() {
  const { image } = useLab();
  const views = useModeViews(image);

  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">One picture, three AES modes</h1>
        <p className="text-muted">
          The same key size and the same cipher, yet one of these still shows the picture. Each panel draws the
          encrypted bytes as if they were pixels.
        </p>
      </header>

      <ImagePicker />

      {image && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ComparePanel
            title="Original"
            subtitle="The pixels before encryption"
            colorClass="text-ink"
            view={views.original}
            image={image}
          />
          {AES_MODES.map(mode => (
            <ComparePanel
              key={mode}
              title={mode}
              subtitle={MODE_INFO[mode].fullName}
              colorClass={MODE_INFO[mode].text}
              view={views[mode]}
              image={image}
            />
          ))}
        </div>
      )}

      {views.original && views.ECB && <Verdict original={views.original.stats} ecb={views.ECB.stats} />}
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

interface PanelProps {
  title: string;
  subtitle: string;
  colorClass: string;
  view: View | undefined;
  image: LoadedImage;
}

function ComparePanel({ title, subtitle, colorClass, view, image }: PanelProps) {
  const stats = view?.stats;
  return (
    <article className="rounded-lg border border-line bg-surface p-3" data-testid={`panel-${title}`}>
      <h2 className={`text-lg font-semibold ${colorClass}`}>{title}</h2>
      <p className="mb-3 text-xs text-muted">{subtitle}</p>
      <PixelView
        bytes={view?.bytes ?? null}
        width={image.width}
        height={image.height}
        label={`${title} view of ${image.name}`}
      />
      <dl className="mt-3 space-y-1 text-sm">
        <Stat label="Entropy" value={stats ? `${stats.entropyBitsPerByte.toFixed(2)} of 8 bits` : '…'} />
        <Stat label="Repeated blocks" value={stats ? formatPercent(stats.repeatedBlockRatio) : '…'} />
      </dl>
      <div className="mt-2">{stats && <Histogram counts={stats.histogram} colorClass={colorClass} />}</div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-between gap-x-2 sm:flex-row">
      <dt className="text-muted">{label}</dt>
      <dd className="font-mono text-xs leading-5">{value}</dd>
    </div>
  );
}

/** One plain sentence that reads the numbers for the viewer. */
function Verdict({ original, ecb }: { original: ByteStats; ecb: ByteStats }) {
  const leaks = ecb.repeatedBlockRatio > 0.05;
  return (
    <p className="max-w-2xl rounded-lg border-l-4 border-ecb bg-surface p-4 text-sm leading-6">
      {leaks ? (
        <>
          <strong>ECB leaks the outline.</strong> {formatPercent(original.repeatedBlockRatio)} of this picture&rsquo;s
          16-byte blocks are copies of another block, and ECB turns equal blocks into equal ciphertext, so{' '}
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
