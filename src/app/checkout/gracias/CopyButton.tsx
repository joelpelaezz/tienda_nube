'use client';

import { useState } from 'react';

export default function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The value stays on screen, so it can still be selected by hand.
    }
  };
  return (
    <button type="button" className="ch-bank-copy" onClick={copy} aria-label={`Copiar ${label}`}>
      <span aria-live="polite">{copied ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}
