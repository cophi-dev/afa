/** Client-only overlay assets (not on App Engine). Keep overlay id strings in sync with 3D cache seeding. */
export const LOCAL_OVERLAY_IDS = {
  HAT: 'xmas_cap',
  OUTFIT: 'xmas_jacket',
  HAND_BALLOON: 'silvester_balloon_2027',
  BG_CONFETTI: 'silvester_confetti_burst',
};

const HAT_LOCAL = new Set([LOCAL_OVERLAY_IDS.HAT]);
const OUTFIT_LOCAL = new Set([LOCAL_OVERLAY_IDS.OUTFIT]);
const HAND_LOCAL = new Set([LOCAL_OVERLAY_IDS.HAND_BALLOON]);
const BG_EXTRA_LOCAL = new Set([LOCAL_OVERLAY_IDS.BG_CONFETTI]);

/** Server-rendered foreground traits that must stay above client-side Xmas overlays. */
export const FOREGROUND_HAND_ASSETS = new Set(['candle']);
export const FOREGROUND_EXTRA_ASSETS = new Set(['snow']);

const publicUrl = (p) => `${process.env.PUBLIC_URL || ''}${p}`;

export const LOCAL_OVERLAY_IMAGE_SRC = {
  [LOCAL_OVERLAY_IDS.HAT]: publicUrl('/assets/xmas_cap.png'),
  [LOCAL_OVERLAY_IDS.OUTFIT]: publicUrl('/assets/xmas_jacket.png'),
  [LOCAL_OVERLAY_IDS.HAND_BALLOON]: publicUrl('/assets/silvester_balloon_2027.webp'),
  [LOCAL_OVERLAY_IDS.BG_CONFETTI]: publicUrl('/assets/silvester_confetti_burst.webp'),
};

const overlayImageCache = new Map();

async function loadOverlayImage(id) {
  if (!id) throw new Error('missing_overlay');
  if (overlayImageCache.has(id)) return overlayImageCache.get(id);
  const src = LOCAL_OVERLAY_IMAGE_SRC[id];
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`overlay_load_failed:${id}`));
    img.src = src;
  });
  overlayImageCache.set(id, promise);
  return promise;
}

/** Clear overlay image cache (tests). */
export function resetLocalOverlayCacheForTests() {
  overlayImageCache.clear();
}

export function isLocalHatAsset(value) {
  return HAT_LOCAL.has(value);
}

export function isLocalOutfitAsset(value) {
  return OUTFIT_LOCAL.has(value);
}

export function isLocalHandAsset(value) {
  return HAND_LOCAL.has(value);
}

export function isLocalBackgroundExtraAsset(value) {
  return BG_EXTRA_LOCAL.has(value);
}

/**
 * Strip client-only overlay query params from a get-asset URL path (`/img/get-asset?...`).
 */
export function stripLocalOverlaysFromPath(pathWithQuery) {
  const qIndex = pathWithQuery.indexOf('?');
  const basePath = qIndex >= 0 ? pathWithQuery.slice(0, qIndex) : pathWithQuery;
  const params = new URLSearchParams(qIndex >= 0 ? pathWithQuery.slice(qIndex + 1) : '');
  const localHat = isLocalHatAsset(params.get('hatAssetType')) ? params.get('hatAssetType') : '';
  const localOutfit = isLocalOutfitAsset(params.get('secondAssetType')) ? params.get('secondAssetType') : '';
  const localHand = isLocalHandAsset(params.get('assetType')) ? params.get('assetType') : '';
  const localBgExtra = isLocalBackgroundExtraAsset(params.get('thirdAssetType'))
    ? params.get('thirdAssetType')
    : '';
  if (localHat) params.set('hatAssetType', '');
  if (localOutfit) params.set('secondAssetType', '');
  if (localHand) params.set('assetType', 'AFA');
  if (localBgExtra) params.set('thirdAssetType', '');
  const qs = params.toString();
  return {
    path: qs ? `${basePath}?${qs}` : basePath,
    localHat,
    localOutfit,
    localHand,
    localBgExtra,
  };
}

export function stripLocalOverlaysFromSearchParams(params) {
  const localHat = isLocalHatAsset(params.get('hatAssetType')) ? params.get('hatAssetType') : '';
  const localOutfit = isLocalOutfitAsset(params.get('secondAssetType')) ? params.get('secondAssetType') : '';
  const localHand = isLocalHandAsset(params.get('assetType')) ? params.get('assetType') : '';
  const localBgExtra = isLocalBackgroundExtraAsset(params.get('thirdAssetType'))
    ? params.get('thirdAssetType')
    : '';
  if (localHat) params.set('hatAssetType', '');
  if (localOutfit) params.set('secondAssetType', '');
  if (localHand) params.set('assetType', 'AFA');
  if (localBgExtra) params.set('thirdAssetType', '');
  return { localHat, localOutfit, localHand, localBgExtra };
}

/**
 * When compositing local hat/jacket, peel candle/snow off the main fetch and re-stack them on top.
 */
export function resolveForegroundForLocalOverlays({
  assetType = '',
  thirdAssetType = '',
  localHat = '',
  localOutfit = '',
  localHand = '',
  localBgExtra = '',
} = {}) {
  const hasLocal = Boolean(localHat || localOutfit || localHand || localBgExtra);
  if (!hasLocal) {
    return {
      fetchAssetType: assetType,
      fetchThirdAsset: thirdAssetType,
      foregroundHand: '',
      foregroundExtra: '',
    };
  }
  const resolvedHand = isLocalHandAsset(assetType) ? '' : assetType;
  const resolvedThird = isLocalBackgroundExtraAsset(thirdAssetType) ? '' : thirdAssetType;
  const foregroundHand = FOREGROUND_HAND_ASSETS.has(resolvedHand) ? resolvedHand : '';
  const foregroundExtra = FOREGROUND_EXTRA_ASSETS.has(resolvedThird) ? resolvedThird : '';
  const peelHand = foregroundHand || isLocalHandAsset(assetType);
  const peelExtra = foregroundExtra || isLocalBackgroundExtraAsset(thirdAssetType);
  return {
    fetchAssetType: peelHand ? 'AFA' : assetType,
    fetchThirdAsset: peelExtra ? '' : thirdAssetType,
    foregroundHand,
    foregroundExtra,
  };
}

export async function stackForegroundOnBlob(baseBlob, foregroundBlob) {
  if (!foregroundBlob) return baseBlob;
  const baseUrl = URL.createObjectURL(baseBlob);
  const fgUrl = URL.createObjectURL(foregroundBlob);
  try {
    const load = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('foreground_decode_failed'));
      img.src = src;
    });
    const [base, fg] = await Promise.all([load(baseUrl), load(fgUrl)]);
    const w = base.naturalWidth || 1000;
    const h = base.naturalHeight || 1000;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_unavailable');
    ctx.drawImage(base, 0, 0, w, h);
    ctx.drawImage(fg, 0, 0, w, h);
    return new Promise((resolve, reject) => {
      canvas.toBlob((out) => {
        if (!out) reject(new Error('foreground_stack_export_failed'));
        else resolve(out);
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(baseUrl);
    URL.revokeObjectURL(fgUrl);
  }
}

async function stackOverlayImageOnBlob(baseBlob, overlayId, { under = false } = {}) {
  if (!overlayId) return baseBlob;
  const overlay = await loadOverlayImage(overlayId);
  const baseUrl = URL.createObjectURL(baseBlob);
  try {
    const base = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('base_decode_failed'));
      img.src = baseUrl;
    });
    const w = base.naturalWidth || 1000;
    const h = base.naturalHeight || 1000;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_unavailable');
    if (under) {
      ctx.drawImage(overlay, 0, 0, w, h);
      ctx.drawImage(base, 0, 0, w, h);
    } else {
      ctx.drawImage(base, 0, 0, w, h);
      ctx.drawImage(overlay, 0, 0, w, h);
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob((out) => {
        if (!out) reject(new Error('overlay_stack_export_failed'));
        else resolve(out);
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(baseUrl);
  }
}

export async function compositeLocalOverlays(blob, { localHat = '', localOutfit = '' } = {}) {
  if (!localHat && !localOutfit) return blob;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const base = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('base_decode_failed'));
      img.src = objectUrl;
    });
    const w = base.naturalWidth || 1000;
    const h = base.naturalHeight || 1000;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_unavailable');
    ctx.drawImage(base, 0, 0, w, h);
    const layers = [];
    if (localOutfit) layers.push(localOutfit);
    if (localHat) layers.push(localHat);
    for (const id of layers) {
      const overlay = await loadOverlayImage(id);
      ctx.drawImage(overlay, 0, 0, w, h);
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob((out) => {
        if (!out) reject(new Error('composite_export_failed'));
        else resolve(out);
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function applyLocalOverlayPipeline(
  rawBlob,
  {
    localHat = '',
    localOutfit = '',
    localHand = '',
    localBgExtra = '',
    foregroundHand = '',
    foregroundExtra = '',
    fetchForegroundBlob = null,
  } = {},
) {
  let composed = rawBlob;
  if (localBgExtra) {
    composed = await stackOverlayImageOnBlob(composed, localBgExtra, { under: true });
  }
  if (localHat || localOutfit) {
    composed = await compositeLocalOverlays(composed, { localHat, localOutfit });
  }
  if ((foregroundHand || foregroundExtra) && fetchForegroundBlob) {
    const fg = await fetchForegroundBlob({ foregroundHand, foregroundExtra });
    composed = await stackForegroundOnBlob(composed, fg);
  }
  if (localHand) {
    composed = await stackOverlayImageOnBlob(composed, localHand, { under: false });
  }
  return composed;
}

export async function fetchBlobWithLocalOverlays(pathWithQuery, fetchBlob) {
  const { path, localHat, localOutfit, localHand, localBgExtra } = stripLocalOverlaysFromPath(pathWithQuery);
  const params = new URLSearchParams(path.indexOf('?') >= 0 ? path.split('?')[1] : '');
  const assetType = params.get('assetType') || 'AFA';
  const thirdAssetType = params.get('thirdAssetType') || '';
  const {
    fetchAssetType,
    fetchThirdAsset,
    foregroundHand,
    foregroundExtra,
  } = resolveForegroundForLocalOverlays({
    assetType,
    thirdAssetType,
    localHat,
    localOutfit,
  });
  if (fetchAssetType !== assetType) params.set('assetType', fetchAssetType);
  if (fetchThirdAsset !== thirdAssetType) params.set('thirdAssetType', fetchThirdAsset);
  const basePath = path.indexOf('?') >= 0 ? path.slice(0, path.indexOf('?')) : path;
  const qs = params.toString();
  const fetchPath = qs ? `${basePath}?${qs}` : basePath;
  const raw = await fetchBlob(fetchPath);
  const tokenId = params.get('tokenId');
  return applyLocalOverlayPipeline(raw, {
    localHat,
    localOutfit,
    localHand,
    localBgExtra,
    foregroundHand,
    foregroundExtra,
    fetchForegroundBlob: foregroundHand || foregroundExtra
      ? () => {
        const fgParams = new URLSearchParams({
          tokenId: tokenId || '',
          assetType: foregroundHand || 'AFA',
          thirdAssetType: foregroundExtra || 'transparent',
          secondAssetType: '',
          mouthAssetType: '',
          eyesAssetType: '',
          hatAssetType: '',
          clubAssetType: '',
        });
        if (params.get('size')) fgParams.set('size', params.get('size'));
        const fgQs = fgParams.toString();
        const fgPath = fgQs ? `${basePath}?${fgQs}` : basePath;
        return fetchBlob(fgPath);
      }
      : null,
  });
}

export function buildForegroundLayerSearchParams({ tokenId, foregroundHand = '', foregroundExtra = '' }) {
  return new URLSearchParams({
    tokenId: String(tokenId),
    assetType: foregroundHand || 'AFA',
    thirdAssetType: foregroundExtra || 'transparent',
    secondAssetType: '',
    mouthAssetType: '',
    eyesAssetType: '',
    hatAssetType: '',
    clubAssetType: '',
  });
}