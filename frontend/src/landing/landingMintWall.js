const P = process.env.PUBLIC_URL || '';

/** Local grid art IDs used when mint thumbs fail or list is short (always under /landing/art). */
export const LANDING_MINT_WALL_FALLBACK_IDS = [
  '2326', '2372', '2700', '681', '2703', '698', '674', '675', '677', '678',
  '679', '680', '683', '697', '699', '700', '2615', '2681', '2695', '2696',
  '2697', '2698', '2701', '2702',
];

export const LANDING_MINT_WALL_TILE_COUNT = 24;

const MIN_MINTED_TILES = 10;
const MAX_MINTED_TILES = 14;

/** High-res minted AFA (same sources as /progress detail & warmAfaHires). */
export function mintHiresLocalUrl(tokenId) {
  return `/hires/${tokenId}.webp`;
}

export function mintHiresServerUrl(tokenId) {
  return `/api/afa-image?tokenId=${tokenId}`;
}

export function mintThumbnailUrl(tokenId) {
  return `/images/${tokenId}.webp`;
}

export function mintThumbnailFallbackUrl(tokenId, stage = 0) {
  if (stage === 0) return `/images/${tokenId}.png`;
  if (stage === 1) return `${P}/landing/art/grid/${tokenId}.jpg`;
  return `${P}/landing/art/hover/${tokenId}.jpg`;
}

export function unmintedPreviewUrl(tokenId) {
  return `/api/blur-preview?id=${tokenId}`;
}

/**
 * @typedef {{ id: number, minted: boolean }} MintWallTile
 */

/**
 * Build a compelling slice: ~10–14 sharp minted apes beside unminted neighbors / gaps.
 * @param {number[]} mintedNewestFirst
 * @param {Set<number>} mintedSet
 * @param {number} tileCount
 * @returns {MintWallTile[]}
 */
export function pickMintWallTiles(mintedNewestFirst, mintedSet, tileCount = LANDING_MINT_WALL_TILE_COUNT) {
  const tiles = [];
  const seen = new Set();

  const push = (id, minted) => {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 0 || n > 9999) return;
    if (seen.has(n) || tiles.length >= tileCount) return;
    seen.add(n);
    tiles.push({ id: n, minted: mintedSet.has(n) ? true : Boolean(minted) });
  };

  const targetMinted = Math.min(
    MAX_MINTED_TILES,
    Math.max(MIN_MINTED_TILES, Math.floor(tileCount / 2)),
    mintedNewestFirst.length,
  );

  mintedNewestFirst.slice(0, targetMinted).forEach((id) => push(id, true));

  [...tiles].forEach(({ id, minted }) => {
    if (!minted) return;
    [-2, -1, 1, 2, 3].forEach((off) => {
      const neighbor = id + off;
      if (neighbor >= 0 && neighbor <= 9999 && !mintedSet.has(neighbor)) {
        push(neighbor, false);
      }
    });
  });

  let mintedCount = tiles.filter((t) => t.minted).length;
  for (const id of mintedNewestFirst) {
    if (tiles.length >= tileCount || mintedCount >= MAX_MINTED_TILES) break;
    if (!seen.has(id)) {
      push(id, true);
      mintedCount += 1;
    }
  }

  for (const raw of LANDING_MINT_WALL_FALLBACK_IDS) {
    if (tiles.length >= tileCount) break;
    const id = Number(raw);
    if (!mintedSet.has(id)) push(id, false);
  }

  for (const id of mintedNewestFirst) {
    if (tiles.length >= tileCount) break;
    push(id, true);
  }

  return tiles
    .map((t) => ({ ...t, minted: mintedSet.has(t.id) }))
    .sort((a, b) => a.id - b.id)
    .slice(0, tileCount);
}