import {
  XMAS_2026_ENABLED,
  XMAS_SHOWCASE_LOOKS,
  XMAS_SPOTLIGHT_EXTRAS,
  XMAS_SPOTLIGHT_HANDS,
} from './xmas2026';

describe('xmas2026', () => {
  it('keeps the holiday editor theme disabled', () => {
    expect(XMAS_2026_ENABLED).toBe(false);
  });

  it('features full Xmas set look first in the showcase', () => {
    expect(XMAS_SHOWCASE_LOOKS[0].id).toBe('6634');
    expect(XMAS_SHOWCASE_LOOKS[0].hand).toBe('candle');
    expect(XMAS_SHOWCASE_LOOKS[0].extra).toBe('snow');
    expect(XMAS_SHOWCASE_LOOKS[0].image).toBe('3d_05_6634.jpg');
  });

  it('includes six curated 3D renders', () => {
    expect(XMAS_SHOWCASE_LOOKS).toHaveLength(6);
    expect(XMAS_SHOWCASE_LOOKS.some((l) => l.id === '420')).toBe(true);
  });

  it('spotlights snow and candle in the pickers', () => {
    expect(XMAS_SPOTLIGHT_EXTRAS).toEqual(['snow']);
    expect(XMAS_SPOTLIGHT_HANDS).toEqual(['candle']);
  });
});