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
