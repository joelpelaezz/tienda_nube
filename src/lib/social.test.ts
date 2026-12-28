import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { getSocialLinks, normalizeSocialUrl } from './social';

const url = (network: Parameters<typeof normalizeSocialUrl>[0], value: string) => normalizeSocialUrl(network, value).url;
const error = (network: Parameters<typeof normalizeSocialUrl>[0], value: string) => normalizeSocialUrl(network, value).error;

describe('social profiles', () => {
  it('accepts a user name, with or without @', () => {
    expect(url('instagram', ' @mi.tienda_24 ')).toBe('https://www.instagram.com/mi.tienda_24');
    expect(url('facebook', 'mitienda')).toBe('https://www.facebook.com/mitienda');
    expect(url('twitter', '@mitienda')).toBe('https://x.com/mitienda');
    expect(url('tiktok', 'mitienda')).toBe('https://www.tiktok.com/@mitienda');
    expect(url('youtube', '@mitienda')).toBe('https://www.youtube.com/@mitienda');
    expect(url('pinterest', 'mitienda')).toBe('https://www.pinterest.com/mitienda');
  });

  it('cleans copied links: tracking, http and missing protocol', () => {
    expect(url('instagram', 'https://www.instagram.com/mi.tienda/?fbclid=abc&igsh=1#x')).toBe('https://www.instagram.com/mi.tienda');
    expect(url('instagram', 'instagram.com/mi.tienda')).toBe('https://instagram.com/mi.tienda');
    expect(url('twitter', 'http://twitter.com/mitienda')).toBe('https://twitter.com/mitienda');
  });

  it('keeps the id of Facebook pages without a user name', () => {
    expect(url('facebook', 'https://www.facebook.com/profile.php?id=615&sk=about')).toBe('https://www.facebook.com/profile.php?id=615');
    expect(error('facebook', 'https://www.facebook.com/profile.php')).toBeTruthy();
  });

  it('accepts country and short addresses of each network', () => {
    expect(url('pinterest', 'https://ar.pinterest.com/mitienda/')).toBe('https://ar.pinterest.com/mitienda');
    expect(url('youtube', 'https://www.youtube.com/channel/UC1')).toBe('https://www.youtube.com/channel/UC1');
  });

  it('rejects other sites, the network home page and unsafe values', () => {
    expect(error('instagram', 'https://facebook.com/mitienda')).toMatch(/Instagram/);
    expect(error('instagram', 'https://instagram.com.evil.com/x')).toBeTruthy();
    expect(error('instagram', 'https://evilinstagram.com/x')).toBeTruthy();
    expect(error('instagram', 'https://instagram.com/')).toMatch(/usuario/);
    expect(error('instagram', 'instagram.com')).toBeTruthy();
    expect(error('instagram', 'javascript:alert(1)')).toBeTruthy();
    expect(error('instagram', 'mi tienda')).toBeTruthy();
  });

  it('treats empty as not configured', () => {
    expect(normalizeSocialUrl('instagram', '  ')).toEqual({ url: '' });
    expect(getSocialLinks({})).toEqual([]);
  });

  it('lists only the valid configured profiles, in a fixed order', () => {
    const links = getSocialLinks({ facebookUrl: 'mitienda', instagramUrl: 'https://instagram.com/a?fbclid=1', twitterUrl: 'https://otro.com/x', tiktokUrl: '' });
    expect(links).toEqual([
      { id: 'instagram', label: 'Instagram', url: 'https://instagram.com/a' },
      { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/mitienda' },
    ]);
  });

  it('has no store profile written in the code', () => {
    const found = execSync("grep -rnE 'tendenciashop22|(instagram|facebook|tiktok|youtube)\\.com/[a-z0-9.]*tendencia' src --include=*.ts --include=*.tsx --exclude=social.test.ts || true").toString();
    expect(found).toBe('');
  });
});
