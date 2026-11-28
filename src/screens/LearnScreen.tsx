import { useEffect, useMemo, useState } from 'react';
import { BlockGlyph } from '../components/BlockGlyph';
import { ImagePicker } from '../components/ImagePicker';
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
import { MODE_INFO } from '../lib/modes';
import { useLab } from '../state/LabContext';

const BLOCKS_SHOWN = 3;

/** One row of the diagram: which value of each block it shows, and what happened to produce it. */
interface Row {
  label: (blockNumber: number) => string;
  value: (block: BlockTrace) => Uint8Array;
  /** The operation that leads to this row, shown between it and the row above. */
  operation?: string;
  explanation: string;
}

const ROWS: Record<AesMode, Row[]> = {
  ECB: [
    {
      label: n => `Plaintext ${n}`,
      value: block => block.plaintext,
      explanation: 'The picture is cut into 16-byte blocks. These are the first three.'
    },
    {
      label: n => `Ciphertext ${n}`,
      value: block => block.ciphertext,
      operation: 'AES-256 with the key',
      explanation: 'Each block goes through AES by itself. The same block in always gives the same block out.'
    }
  ],
  CBC: [
    {
      label: n => `Plaintext ${n}`,
      value: block => block.plaintext,
      explanation: 'The picture is cut into 16-byte blocks. These are the first three.'
    },
    {
      label: n => (n === 1 ? 'IV' : `Ciphertext ${n - 1}`),
      value: block => block.chainInput!,
      operation: 'take',
      explanation:
        'Block 1 is paired with the random IV. Every later block is paired with the ciphertext of the block before it.'
    },
    {
      label: () => 'After XOR',
      value: block => block.aesInput,
      operation: 'XOR the two',
      explanation: 'XOR mixes the pair. Equal plaintext blocks are now different, because their partners differ.'
    },
    {
      label: n => `Ciphertext ${n}`,
      value: block => block.ciphertext,
      operation: 'AES-256 with the key',
      explanation:
        'AES encrypts the mixed block. This output is also the partner for the next block: that is the chain.'
    }
  ],
  CTR: [
    {
      label: n => `Counter ${n}`,
      value: block => block.counter!,
      explanation:
        'CTR never feeds the picture into AES. It starts from a random 16-byte counter and adds one for each block.'
    },
    {
      label: n => `Keystream ${n}`,
      value: block => block.aesOutput,
      operation: 'AES-256 with the key',
      explanation: 'AES encrypts each counter. The result is a stream of random-looking bytes called the keystream.'
    },
    {
      label: n => `Plaintext ${n}`,
      value: block => block.plaintext,
      operation: 'take',
      explanation: 'Now the picture comes in, one block at a time.'
    },
    {
      label: n => `Ciphertext ${n}`,
      value: block => block.ciphertext,
      operation: 'XOR with the keystream',
      explanation: 'Plaintext XOR keystream gives the ciphertext. No padding is needed, and XORing again decrypts.'
    }
  ]
};

/** Walks through a mode with the real bytes of the chosen picture. */
export function LearnScreen() {
  const { image } = useLab();
  const [mode, setMode] = useState<AesMode>('ECB');
  const [key, setKey] = useState(() => randomBytes(AES_KEY_BYTES));
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const rows = ROWS[mode];
  const lastStep = rows.length - 1;

  const trace = useMemo(() => {
    if (!image) return null;
    const iv = modeUsesIv(mode) ? randomBytes(AES_BLOCK_BYTES) : null;
    return traceMode(mode, key, iv, image.pixels.slice(0, BLOCKS_SHOWN * AES_BLOCK_BYTES));
  }, [image, mode, key]);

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
          These are the real first three blocks of the selected picture and a real random key. Each square is one block:
          16 cells, one per byte.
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
            className={`rounded-md border px-4 py-2 text-sm font-semibold ${
              mode === option
                ? `${MODE_INFO[option].border} ${MODE_INFO[option].text} bg-surface`
                : 'border-line text-muted hover:border-muted'
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      {trace && (
        <Panel className="space-y-5">
          <p className="min-h-12 max-w-2xl text-sm leading-6" aria-live="polite">
            <span className="font-mono text-muted">
              Step {step + 1} of {rows.length}.
            </span>{' '}
            {rows[step].explanation}
          </p>

          <div className="space-y-3">
            {rows.slice(0, step + 1).map((row, rowIndex) => (
              <div key={rowIndex}>
                {row.operation && (
                  <p className={`mb-2 text-xs font-medium ${MODE_INFO[mode].text}`}>↓ {row.operation}</p>
                )}
                <div className="grid grid-cols-3 gap-3 sm:max-w-md">
                  {trace.map((block, blockIndex) => (
                    <div key={blockIndex}>
                      <p className="mb-1 text-xs font-medium">{row.label(blockIndex + 1)}</p>
                      <BlockGlyph block={row.value(block)} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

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
