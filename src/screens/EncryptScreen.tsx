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
