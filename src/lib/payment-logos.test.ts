import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STORE_LOGO_URL } from './brand';
import { PAYMENT_LOGO_IDS, getPaymentLogo } from './payment-logos';

describe('getPaymentLogo', () => {
  it('uses the file of this store, whatever address was saved', () => {
    expect(getPaymentLogo('visa', 'https://d26lpennugtm8s.cloudfront.net/visa.png')).toBe('/images/payments/visa.png');
    expect(getPaymentLogo('transferencia')).toBeNull();
    expect(getPaymentLogo('otro', 'https://cdn.com/otro.png')).toBe('https://cdn.com/otro.png');
  });
  it('has a file for each logo', () => {
    for (const path of [STORE_LOGO_URL, ...PAYMENT_LOGO_IDS.map((id) => getPaymentLogo(id)!)]) {
      expect(existsSync(join('public', path)), path).toBe(true);
    }
  });
});

it('the store does not load or link anything from Tiendanube', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
  const found = ['src/app', 'src/components', 'src/lib'].flatMap(files)
    // Photos of old products may still be there, so their address stays allowed.
    .filter((path) => /\.(tsx?|css)$/.test(path) && !path.includes('.test.') && !path.endsWith('image-validation.ts'))
    .filter((path) => /tiendanube\.com|d26lpennugtm8s/.test(readFileSync(path, 'utf8')));
  expect(found).toEqual([]);
});
