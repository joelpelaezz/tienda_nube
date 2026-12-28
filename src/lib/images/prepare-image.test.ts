import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES, checkSourceFile, cropSquare, fitWithin, getSizeWarning } from './prepare-image';

const file = (type: string, size = 1000, name = 'foto.jpg') => ({ type, size, name });

describe('image preparation rules', () => {
  it('shrinks large photos keeping their proportions and never enlarges small ones', () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1200, 3000, 2000)).toEqual({ width: 800, height: 2000 });
    expect(fitWithin(600, 400, 2000)).toEqual({ width: 600, height: 400 });
  });

  it('crops a square inside the photo', () => {
    expect(cropSquare(1000, 600, { zoom: 1, x: 50, y: 50 })).toEqual({ x: 200, y: 0, size: 600 });
    expect(cropSquare(1000, 600, { zoom: 2, x: 100, y: 100 })).toEqual({ x: 700, y: 300, size: 300 });
  });

  it('accepts web formats and explains what to do with the rest', () => {
    expect(checkSourceFile(file('image/png'))).toBeNull();
    expect(checkSourceFile(file('image/heic', 1000, 'IMG.HEIC'))).toMatch(/JPG/);
    expect(checkSourceFile(file('application/pdf'))).toMatch(/JPG/);
    expect(checkSourceFile(file('image/jpeg', 30 * 1024 * 1024))).toMatch(/25 MB/);
    // Animated GIFs are uploaded untouched, so they must already fit in the request.
    expect(checkSourceFile(file('image/gif', MAX_UPLOAD_BYTES + 1))).toMatch(/GIF/);
  });

  it('warns only when the photo is too small to zoom', () => {
    expect(getSizeWarning(799, 2000)).toMatch(/799/);
    expect(getSizeWarning(800, 800)).toBeNull();
  });
});
