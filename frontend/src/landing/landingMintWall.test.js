import { pickMintWallIds, LANDING_MINT_WALL_TILE_COUNT } from './landingMintWall';

describe('pickMintWallIds', () => {
  it('returns newest mints first up to tile count', () => {
    const ids = pickMintWallIds([9, 8, 7, 6, 5], 5);
    expect(ids).toEqual([9, 8, 7, 6, 5]);
  });

  it('pads with local fallbacks when fewer mints exist', () => {
    const ids = pickMintWallIds([42], LANDING_MINT_WALL_TILE_COUNT);
    expect(ids[0]).toBe(42);
    expect(ids).toHaveLength(LANDING_MINT_WALL_TILE_COUNT);
    expect(new Set(ids).size).toBe(ids.length);
  });
});