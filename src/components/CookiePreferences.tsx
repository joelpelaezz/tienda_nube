'use client';

import { useSyncExternalStore } from 'react';
import { getCookieChoice, setCookieChoice, subscribeToCookieChoice } from '@/lib/analytics';

/** Lets the visitor change the answer given in the cookie notice. */
export default function CookiePreferences() {
  const choice = useSyncExternalStore(subscribeToCookieChoice, getCookieChoice, () => null);
  if (!choice) return null;
  return (
    <p className="mt-8">
      {choice === 'all' ? 'Aceptaste las cookies de medición. ' : 'Elegiste solo las cookies necesarias. '}
      <button type="button" className="underline text-primary" onClick={() => setCookieChoice(null)}>Cambiar mi respuesta</button>
    </p>
  );
}
