const P = process.env.PUBLIC_URL || '';

/** Local grid art IDs used when mint thumbs fail or list is short (always under /landing/art). */
export const LANDING_MINT_WALL_FALLBACK_IDS = [
  '2326', '2372', '2700', '681', '2703', '698', '674', '675', '677', '678',
  '679', '680', '683', '697', '699', '700', '2615', '2681', '2695', '2696',
  '2697', '2698', '2701', '2702',
];

export const LANDING_MINT_WALL_TILE_COUNT = 24;

export function mintThumbnailUrl(tokenId) {
  return `/images/${tokenId}.webp`;
}

export function mintThumbnailFallbackUrl(tokenId, stage = 0) {
  if (stage === 0) return `/images/${tokenId}.png`;
  if (stage === 1) return `${P}/landing/art/grid/${tokenId}.jpg`;
  return `${P}/landing/art/hover/${tokenId}.jpg`;
}

/**
 * @param {number[]} mintedNewestFirst — token IDs, newest first
 * @param {number} tileCount
 */
export function pickMintWallIds(mintedNewestFirst, tileCount = LANDING_MINT_WALL_TILE_COUNT) {
  const seen = new Set();
  const picked = [];

  const push = (id) => {
    const n = Number(id);
    if (!Number.isInteger(n) || seen.has(n)) return;
    seen.add(n);
    picked.push(n);
  };

  mintedNewestFirst.forEach(push);
  LANDING_MINT_WALL_FALLBACK_IDS.forEach((id) => {
    if (picked.length >= tileCount) return;
    push(Number(id));
  });

  return picked.slice(0, tileCount);
}