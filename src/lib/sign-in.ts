export const SIGN_IN_ERRORS = {
  credentials: 'Email o contraseña incorrectos',
  unavailable: 'No pudimos iniciar sesión. Esperá unos segundos y probá de nuevo.',
};

type SignIn = (
  provider: 'credentials',
  options: { email: string; password: string; redirect: false },
) => Promise<{ error?: string | null } | undefined>;

export type SignInOutcome = { ok: true } | { ok: false; message: string };

/**
 * Signs in with email and password. Concurrent session requests on a first
 * visit can replace the CSRF cookie before the form is sent, so that error is
 * retried once with a fresh token. Wrong credentials are never retried.
 */
export async function signInWithRetry(
  signIn: SignIn,
  credentials: { email: string; password: string },
): Promise<SignInOutcome> {
  const attempt = () => signIn('credentials', { ...credentials, redirect: false });
  try {
    let result = await attempt();
    if (result?.error === 'MissingCSRF') result = await attempt();
    if (result && !result.error) return { ok: true };
    return {
      ok: false,
      message: result?.error === 'CredentialsSignin' ? SIGN_IN_ERRORS.credentials : SIGN_IN_ERRORS.unavailable,
    };
  } catch {
    return { ok: false, message: SIGN_IN_ERRORS.unavailable };
  }
}
