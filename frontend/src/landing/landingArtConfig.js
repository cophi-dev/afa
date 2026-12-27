/** Default 3×3 art grid cells (image tiles). */
export const LANDING_GRID_IMAGES = [
  { id: '2326' },
  { id: '2372' },
  { id: '2700' },
  { id: '681' },
  { id: '2703' },
  { id: '698' },
];

/** Hover-swap pool (under public/landing/art/swap/). */
export const LANDING_SWAP_IDS = [
  '168',
  '674',
  '675',
  '677',
  '678',
  '679',
  '680',
  '683',
  '697',
  '699',
  '700',
  '2080',
  '2179',
  '2504',
  '2615',
  '2681',
  '2695',
  '2696',
  '2697',
  '2698',
  '2701',
  '2702',
  '2705',
];

export function landingGridSrc(id) {
  return `${process.env.PUBLIC_URL || ''}/landing/art/grid/${id}.jpg`;
}

export function landingSwapSrc(id) {
  return `${process.env.PUBLIC_URL || ''}/landing/art/swap/${id}.jpg`;
}

export function randomSwapId(exclude = []) {
  const excludeSet = new Set(exclude);
  const pool = LANDING_SWAP_IDS.filter((id) => !excludeSet.has(id));
  const pick = pool.length ? pool : LANDING_SWAP_IDS;
  return pick[Math.floor(Math.random() * pick.length)];
}