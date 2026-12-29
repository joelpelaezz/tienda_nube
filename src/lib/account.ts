export const MIN_PASSWORD_LENGTH = 8;
// bcrypt ignores everything after 72 bytes.
const MAX_PASSWORD_BYTES = 72;

/** C4-TRACE: only pages of this store, so a link to the login cannot send the customer to another site. */
export function getSafeCallbackUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, 'http://store.invalid');
    if (url.origin !== 'http://store.invalid' || url.pathname.startsWith('//')) return '/';
    if (/^\/(ingresar|registro)(\/|$)/.test(url.pathname)) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

/** Address of the login or sign-up page that comes back to `callbackUrl` afterwards. */
export const withCallback = (page: '/ingresar' | '/registro', callbackUrl: string) =>
  callbackUrl === '/' ? page : `${page}?callbackUrl=${encodeURIComponent(callbackUrl)}`;

/** Null when the password can be used. */
export function getPasswordError(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return 'La contraseña es demasiado larga. Usá una más corta.';
  return null;
}

export type Registration = { name: string; email: string; password: string };

export function parseRegistration(body: unknown): { ok: true; data: Registration } | { ok: false; error: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!name || name.length > 120) return { ok: false, error: 'Ingresá tu nombre.' };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 180) return { ok: false, error: 'Ingresá un email válido.' };
  const passwordError = getPasswordError(password);
  if (passwordError) return { ok: false, error: passwordError };
  return { ok: true, data: { name, email, password } };
}

/** Counts attempts in memory: it slows abuse down, but each server instance keeps its own count. */
export function createAttemptLimiter(limit: number, windowMs: number) {
  const attempts = new Map<string, { count: number; until: number }>();
  return (key: string, now = Date.now()): boolean => {
    if (attempts.size > 5000) for (const [other, { until }] of attempts) if (until <= now) attempts.delete(other);
    const current = attempts.get(key);
    if (!current || current.until <= now) {
      attempts.set(key, { count: 1, until: now + windowMs });
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };
}
