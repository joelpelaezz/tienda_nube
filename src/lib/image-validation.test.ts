import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config.js';
import { isUploadedImageUrl } from './image-validation';

describe('uploaded images', () => {
  it('accepts only files stored by the upload route', () => {
    expect(isUploadedImageUrl('https://abc.public.blob.vercel-storage.com/tienda-nube/production/product-images/x.webp')).toBe(true);
    expect(isUploadedImageUrl('http://abc.public.blob.vercel-storage.com/tienda-nube/x.webp')).toBe(false);
    expect(isUploadedImageUrl('https://abc.public.blob.vercel-storage.com/otra-app/x.webp')).toBe(false);
    expect(isUploadedImageUrl('https://public.blob.vercel-storage.com.evil.com/tienda-nube/x.webp')).toBe(false);
    expect(isUploadedImageUrl('javascript:alert(1)')).toBe(false);
  });

  it('lets next/image serve them in the storefront', () => {
    expect(nextConfig.images?.remotePatterns).toContainEqual(expect.objectContaining({ hostname: '**.public.blob.vercel-storage.com', pathname: '/tienda-nube/**' }));
  });
});
