/** Blue Ape #2622 — matches verified `3d_2622_frog.jpg` (v7.3+ stubble-safe 3D). */
export const SHOWCASE_TOKEN_ID = '2622';

/** Full-res editor composite for Retina landing tiles (~140px CSS × 2–3 DPR). */
export const SHOWCASE_RENDER_SIZE = 768;

export const IMG_3D_CINEMA = `${process.env.PUBLIC_URL || ''}/landing/editor/3d_2622_frog.jpg`;

const LOOK_PARAM = {
  hat: 'hatAssetType',
  outfit: 'secondAssetType',
  eyes: 'eyesAssetType',
  hand: 'assetType',
  mouth: 'mouthAssetType',
  scene: 'thirdAssetType',
};

/**
 * @typedef {{ hat?: string, outfit?: string, eyes?: string, mouth?: string, hand?: string, scene?: string }} ShowcaseLook
 */

export function lookToQueryParams(look = {}) {
  const out = {
    tokenId: SHOWCASE_TOKEN_ID,
    assetType: 'AFA',
    size: String(SHOWCASE_RENDER_SIZE),
  };
  Object.entries(look).forEach(([key, value]) => {
    if (!value) return;
    const param = LOOK_PARAM[key];
    if (param) out[param] = value;
  });
  if (!out.assetType) out.assetType = 'AFA';
  return out;
}

function showcaseImgPrefix() {
  if (process.env.REACT_APP_PICKER_IMG_PREFIX) return process.env.REACT_APP_PICKER_IMG_PREFIX;
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    return '/api';
  }
  return '/img';
}

export function buildShowcaseImageUrl(look = {}) {
  const q = new URLSearchParams(lookToQueryParams(look));
  return `${showcaseImgPrefix()}/get-asset?${q.toString()}`;
}

export const SHOWCASE_MODES = [
  { id: 'dress', label: 'Dress up 2D' },
  { id: 'cinema', label: '3D Cinema CGI' },
];

export const SHOWCASE_CATEGORIES = [
  {
    id: 'hat',
    label: 'Hat',
    options: [
      { id: 'none', label: 'No hat', patch: { hat: '' } },
      { id: 'beret', label: 'Beret', patch: { hat: 'beret' } },
      { id: 'glitter_cowboy_hat', label: 'Glitter Cowboy', patch: { hat: 'glitter_cowboy_hat' } },
      { id: 'vegas', label: 'Vegas BAYC', patch: { hat: 'vegas' } },
      { id: 'cats_hat', label: 'Cool Cats', patch: { hat: 'cats_hat' } },
    ],
  },
  {
    id: 'outfit',
    label: 'Outfit',
    options: [
      { id: 'default', label: 'Default', patch: { outfit: '' } },
      { id: 'cheetah_hoodie', label: 'Cheetah Hoodie', patch: { outfit: 'cheetah_hoodie' } },
      { id: 'french_stripes', label: 'French Stripes', patch: { outfit: 'french_stripes' } },
      { id: 'vegas', label: 'Vegas BAYC', patch: { outfit: 'vegas' } },
      { id: 'btc_hoodie', label: 'BTC Hoodie', patch: { outfit: 'btc_hoodie' } },
    ],
  },
  {
    id: 'eyes',
    label: 'Eyes',
    options: [
      { id: 'default', label: 'Default', patch: { eyes: '' } },
      { id: 'star_glasses', label: 'Star Glasses', patch: { eyes: 'star_glasses' } },
      { id: 'vision_pro', label: 'Vision Pro', patch: { eyes: 'vision_pro' } },
      { id: 'btc_eyes', label: 'BTC Eyes', patch: { eyes: 'btc_eyes' } },
    ],
  },
  {
    id: 'scene',
    label: 'Scene',
    options: [
      { id: 'default', label: 'Studio', patch: { scene: '' } },
      { id: 'snow', label: 'Snow', patch: { scene: 'snow' } },
      { id: 'hex_dark', label: 'Hex Dark', patch: { scene: 'hex_dark' } },
      { id: 'confetti', label: 'Confetti', patch: { scene: 'confetti' } },
    ],
  },
];

export function mergeShowcaseLook(base, patch) {
  return { ...base, ...patch };
}

export function activeOptionId(category, look) {
  const cat = SHOWCASE_CATEGORIES.find((c) => c.id === category);
  if (!cat) return 'default';
  const current = look[category] || '';
  const match = cat.options.find((opt) => (look[category] || '') === (opt.patch[category] || ''));
  return match ? match.id : cat.options[0].id;
}