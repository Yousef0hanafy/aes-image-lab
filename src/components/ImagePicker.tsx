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
