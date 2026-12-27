/** Random hover pool from original site (excluding default grid token ids). */
export const GRID_DEFAULTS = new Set(['2326', '2372', '2700', '681', '2703', '698']);

const RAW_IDS = [
  '674', '675', '677', '678', '679', '680', '681', '683', '697', '698', '699', '700',
  '2080', '2179', '2326', '2372', '2504', '2615', '2681', '2695', '2696', '2697', '2698',
  '2700', '2701', '2702', '2703', '2705', '2706', '2707', '2708', '2709', '2711', '2712',
  '2713', '2714', '2862', '2864', '3188', '3190', '3348', '3369', '3568', '3884', '4387',
  '4514', '4672', '4684', '4885', '5371', '6250', '6291', '6747', '6820', '6884', '7180',
  '7580', '7824', '8565', '8697', '8798', '8846', '8860', '9332',
];

export const HOVER_POOL = RAW_IDS.filter((id) => !GRID_DEFAULTS.has(id)).map(
  (id) => `${process.env.PUBLIC_URL || ''}/landing/art/hover/${id}.jpg`,
);

export function pickHoverImage() {
  if (!HOVER_POOL.length) return '';
  return HOVER_POOL[Math.floor(Math.random() * HOVER_POOL.length)];
}

export function pickHoverImageExcluding(excludeSrcs = []) {
  const exclude = new Set(excludeSrcs.filter(Boolean));
  let pool = HOVER_POOL.filter((src) => !exclude.has(src));
  if (!pool.length) pool = HOVER_POOL;
  if (!pool.length) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}