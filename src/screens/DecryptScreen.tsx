import { useEffect, useMemo, useState } from 'react';
import { PassphraseField } from '../components/PassphraseField';
import { PixelView } from '../components/PixelView';
import { Button, CopyButton, Notice, Panel } from '../components/ui';
import {
  MIN_PASSPHRASE_LENGTH,
  cryptoWorker,
  parsePackage,
  type AesPackage,
  type DecryptionResult,
  type OpenSslExport,
  type TamperResult
} from '../crypto';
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

  // Reading the header needs no passphrase: mode, IV and size are public.
  const parsed = useMemo(() => readPackage(packageFile), [packageFile]);

  useEffect(() => {
    setResult(null);
    setError('');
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
        <h1 className="text-3xl font-semibold tracking-tight">Decrypt a file</h1>
        <p className="text-muted">
          The mode, IV and image size are read from the file. You only supply the passphrase; it unlocks the AES key.
        </p>
      </header>

      <Panel className="space-y-5">
        <label className="block cursor-pointer rounded-md border border-dashed border-muted p-5 text-center hover:border-ink focus-within:outline-2 focus-within:outline-cobalt">
          <span className="font-medium">{packageFile ? packageFile.fileName : 'Choose a .aes file'}</span>
          <span className="mt-1 block text-sm text-muted">
            {packageFile ? 'Choose a different file' : 'Made by this lab or by anyone following the file format'}
          </span>
          <input
            type="file"
            accept=".aes,application/json"
            className="sr-only"
            onChange={async event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) setPackageFile({ fileName: file.name, json: await file.text() });
            }}
          />
        </label>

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
    <Panel className="space-y-4">
      <div className="max-w-2xl space-y-1">
        <h2 className="text-xl font-semibold">Tamper test</h2>
        <p className="text-sm text-muted">
          ECB, CBC and CTR hide data but do not notice when it is changed. This flips a single bit in the middle of the
          ciphertext and tries again.
        </p>
      </div>
      <Button onClick={async () => setOutcome(await cryptoWorker.tamperWithPackage(file.json, passphrase))}>
        Flip one bit and decrypt
      </Button>

      {outcome && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_1fr]">
          <PixelView
            bytes={outcome.pixels}
            width={image.width}
            height={image.height}
            label="Image decrypted from tampered ciphertext"
          />
          <div className="space-y-2 text-sm leading-6">
            <p className={outcome.rejectedByHmac ? 'font-medium text-ok' : 'font-medium text-bad'}>
              {outcome.rejectedByHmac
                ? 'Rejected: the HMAC tag no longer matches, so the lab refuses this file.'
                : 'Not detected.'}
            </p>
            <p>
              Without that check AES would have returned the picture on the left with{' '}
              <strong>
                {outcome.damagedBytes} wrong {outcome.damagedBytes === 1 ? 'byte' : 'bytes'}
              </strong>{' '}
              and no warning. {explanation}
            </p>
            <p className="font-mono text-xs text-muted">
              Flipped bit 0 of ciphertext byte {outcome.flippedByteIndex.toLocaleString()}
            </p>
          </div>
        </div>
      )}
    </Panel>
  );
}

/** Proof that the file is ordinary AES: decrypt it with Python or OpenSSL instead of this lab. */
function OtherTools({ file, passphrase, result }: ToolProps) {
  const [exported, setExported] = useState<OpenSslExport | null>(null);
  const { image } = result;
  const binName = `${baseName(file.fileName)}.bin`;
  const pythonCommand = `python decrypt_aes_image.py ${file.fileName} --output recovered.png`;
  const viewCommand = `python -c "from PIL import Image; Image.frombytes('RGB', (${image.width}, ${image.height}), open('pixels.rgb','rb').read()).save('recovered.png')"`;

  return (
    <Panel className="space-y-5">
      <div className="max-w-2xl space-y-1">
        <h2 className="text-xl font-semibold">Decrypt it without this lab</h2>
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
    </Panel>
  );
}

function Command({ text }: { text: string }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md bg-ink px-3 py-2.5">
      <code className="font-mono text-xs leading-5 break-all text-white">{text}</code>
      <span className="rounded bg-white px-2 py-0.5">
        <CopyButton value={text} />
      </span>
    </div>
  );
}
