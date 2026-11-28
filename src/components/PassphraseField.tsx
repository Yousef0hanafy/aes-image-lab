import { useState } from 'react';
import { MIN_PASSPHRASE_LENGTH } from '../crypto';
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
      {tooShort && <p className="mt-1 text-xs text-bad">Use at least {MIN_PASSPHRASE_LENGTH} characters.</p>}
    </div>
  );
}
