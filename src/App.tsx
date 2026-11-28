import { useState } from 'react';
import { AES_MODES, type AesMode } from './crypto';
import { decryptImage, encryptImage } from './crypto/client';

type CheckResult = { mode: AesMode; ok: boolean; milliseconds: number };

/**
 * Temporary screen for the foundation phase: it proves that the crypto engine
 * and its Web Worker run in the browser. The real interface replaces it next.
 */
export function App() {
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);

  async function runSelfCheck() {
    setRunning(true);
    setResults([]);
    const width = 256;
    const height = 256;
    const image = { name: 'self-check.png', mimeType: 'image/png', width, height };

    try {
      for (const mode of AES_MODES) {
        const pixels = Uint8Array.from({ length: width * height * 3 }, (_, index) => (index * 31) % 251);
        const started = performance.now();
        const { packageJson } = await encryptImage({ pixels, image, mode, passphrase: 'self-check passphrase' });
        const restored = await decryptImage(packageJson, 'self-check passphrase');
        const ok = restored.pixels.every((byte, index) => byte === pixels[index]);
        setResults(previous => [...previous, { mode, ok, milliseconds: Math.round(performance.now() - started) }]);
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">AES Image Lab</h1>
        <p className="text-sm text-neutral-500">Foundation build. The interface is next.</p>
      </header>

      <button
        onClick={runSelfCheck}
        disabled={running}
        className="rounded-lg bg-neutral-900 px-4 py-3 font-medium text-white disabled:opacity-50"
      >
        {running ? 'Running…' : 'Run engine self-check'}
      </button>

      <ul className="space-y-2">
        {results.map(result => (
          <li
            key={result.mode}
            data-testid={`check-${result.mode}`}
            className="flex justify-between rounded-lg border p-3 text-sm"
          >
            <span>AES-256-{result.mode}</span>
            <span>{result.ok ? `✓ round trip · ${result.milliseconds} ms` : '✗ failed'}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
