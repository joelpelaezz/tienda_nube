import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultSiteUrl, normalizeSiteUrl } from './site-url';

describe('public address of the store', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('cleans the address and rejects what is not one', () => {
    expect(normalizeSiteUrl('https://www.mitienda.com/ ')).toBe('https://www.mitienda.com');
    expect(normalizeSiteUrl('www.mitienda.com')).toBe('https://www.mitienda.com');
    expect(normalizeSiteUrl('')).toBe('');
    expect(normalizeSiteUrl('javascript:alert(1)')).toBe('');
  });
  it('uses the deployment address until one is saved', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'www.mitienda.com');
    expect(getDefaultSiteUrl()).toBe('https://www.mitienda.com');
  });
});
