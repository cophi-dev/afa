import { pickMintWallTiles, LANDING_MINT_WALL_TILE_COUNT } from './landingMintWall';

describe('pickMintWallTiles', () => {
  it('returns a mix of minted and unminted slots', () => {
    const mintedSet = new Set([100, 101, 102, 200, 201]);
    const tiles = pickMintWallTiles([102, 101, 100, 201, 200], mintedSet, 12);
    expect(tiles.length).toBe(12);
    const minted = tiles.filter((t) => t.minted);
    const unminted = tiles.filter((t) => !t.minted);
    expect(minted.length).toBeGreaterThan(0);
    expect(unminted.length).toBeGreaterThan(0);
  });

  it('fills to tile count with unique ids', () => {
    const mintedSet = new Set([42]);
    const tiles = pickMintWallTiles([42], mintedSet, LANDING_MINT_WALL_TILE_COUNT);
    expect(tiles).toHaveLength(LANDING_MINT_WALL_TILE_COUNT);
    expect(new Set(tiles.map((t) => t.id)).size).toBe(tiles.length);
    expect(tiles.some((t) => t.minted)).toBe(true);
    expect(tiles.some((t) => !t.minted)).toBe(true);
  });
});