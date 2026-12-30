'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import {
  getCookieChoice, isPrivatePath, normalizeAnalyticsId, setCookieChoice, startAnalytics, stopAnalytics, subscribeToCookieChoice,
} from '@/lib/analytics';

const NOTICE_KEY = 'cookies-accepted';
const getNoticeSeen = () => localStorage.getItem(NOTICE_KEY) !== null;

/** Cookie notice. With Google Analytics configured it asks first, and nothing is loaded without a yes. */
export default function CookieBar() {
  const pathname = usePathname();
  const [analyticsId, setAnalyticsId] = useState<string | null>(null); // null while loading
  const choice = useSyncExternalStore(subscribeToCookieChoice, getCookieChoice, () => null);
  const noticeSeen = useSyncExternalStore(subscribeToCookieChoice, getNoticeSeen, () => true);

  useEffect(() => {
    let active = true;
    fetch('/api/store-settings')
      .then((response) => response.json())
      .then((settings) => active && setAnalyticsId(normalizeAnalyticsId(String(settings.googleAnalyticsId ?? '')).value))
      .catch(() => active && setAnalyticsId(''));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!analyticsId) return;
    if (choice === 'all' && !isPrivatePath(pathname)) startAnalytics(analyticsId);
    else stopAnalytics(analyticsId, { forget: choice === 'necessary' });
  }, [analyticsId, choice, pathname]);

  // This bar is not shown in the back office, where nothing is measured.
  useEffect(() => () => { if (analyticsId) stopAnalytics(analyticsId); }, [analyticsId]);

  if (analyticsId === null || (analyticsId ? choice !== null : noticeSeen)) return null;

  const closeNotice = () => {
    localStorage.setItem(NOTICE_KEY, 'true');
    window.dispatchEvent(new Event('storage'));
  };

  return (
    <div className="cookie-bar" role="region" aria-label="Aviso de cookies">
      <div className="cookie-bar-content">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="cookie-bar-icon" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
        {analyticsId ? (
          <>
            <p className="cookie-bar-text">
              Usamos cookies para que la tienda funcione y, si aceptás, para saber cómo se usa y mejorarla. <a href="/privacidad">Más información</a>
            </p>
            <div className="cookie-bar-actions">
              <button onClick={() => setCookieChoice('necessary')} className="cookie-bar-btn cookie-bar-btn--secondary">Solo necesarias</button>
              <button onClick={() => setCookieChoice('all')} className="cookie-bar-btn">Aceptar</button>
            </div>
          </>
        ) : (
          <>
            <p className="cookie-bar-text">
              Al navegar por este sitio <strong>aceptás el uso de cookies</strong> para agilizar tu experiencia de compra.
            </p>
            <button onClick={closeNotice} className="cookie-bar-btn">Entendido</button>
          </>
        )}
      </div>
    </div>
  );
}
