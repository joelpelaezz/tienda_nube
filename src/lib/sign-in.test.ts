import { describe, expect, it, vi } from 'vitest';
import { SIGN_IN_ERRORS, signInWithRetry } from './sign-in';

const credentials = { email: 'a@b.com', password: 'x' };

describe('signInWithRetry', () => {
  it('signs in without retrying when the first attempt works', async () => {
    const signIn = vi.fn().mockResolvedValue({ ok: true });
    expect(await signInWithRetry(signIn, credentials)).toEqual({ ok: true });
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledWith('credentials', { ...credentials, redirect: false });
  });

  it('retries once when the CSRF cookie was replaced', async () => {
    const signIn = vi.fn().mockResolvedValueOnce({ error: 'MissingCSRF' }).mockResolvedValueOnce({ ok: true });
    expect(await signInWithRetry(signIn, credentials)).toEqual({ ok: true });
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it('gives up after one retry without blaming the password', async () => {
    const signIn = vi.fn().mockResolvedValue({ error: 'MissingCSRF' });
    expect(await signInWithRetry(signIn, credentials)).toEqual({ ok: false, message: SIGN_IN_ERRORS.unavailable });
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it('never retries wrong credentials', async () => {
    const signIn = vi.fn().mockResolvedValue({ error: 'CredentialsSignin' });
    expect(await signInWithRetry(signIn, credentials)).toEqual({ ok: false, message: SIGN_IN_ERRORS.credentials });
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('says when there were too many attempts, without retrying', async () => {
    const signIn = vi.fn().mockResolvedValue({ error: 'CredentialsSignin', code: 'too_many_attempts' });
    expect(await signInWithRetry(signIn, credentials)).toEqual({ ok: false, message: SIGN_IN_ERRORS.tooMany });
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a server error', () => Promise.resolve({ error: 'Configuration' })],
    ['no response', () => Promise.resolve(undefined)],
    ['a network failure', () => Promise.reject(new Error('offline'))],
  ])('reports %s as unavailable', async (_name, result) => {
    expect(await signInWithRetry(vi.fn(result), credentials)).toEqual({ ok: false, message: SIGN_IN_ERRORS.unavailable });
  });
});
