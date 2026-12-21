/** Client-only overlay assets (not on App Engine). Keep overlay id strings in sync with 3D cache seeding. */
export const LOCAL_OVERLAY_IDS = {
  HAT: 'xmas_cap',
  OUTFIT: 'xmas_jacket',
};

const HAT_LOCAL = new Set([LOCAL_OVERLAY_IDS.HAT]);
const OUTFIT_LOCAL = new Set([LOCAL_OVERLAY_IDS.OUTFIT]);

const publicUrl = (p) => `${process.env.PUBLIC_URL || ''}${p}`;

export const LOCAL_OVERLAY_IMAGE_SRC = {
  [LOCAL_OVERLAY_IDS.HAT]: publicUrl('/assets/xmas_cap.png'),
  [LOCAL_OVERLAY_IDS.OUTFIT]: publicUrl('/assets/xmas_jacket.png'),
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

/**
 * Strip local-only overlay query params from a get-asset URL path (`/img/get-asset?...`).
 */
export function stripLocalOverlaysFromPath(pathWithQuery) {
  const qIndex = pathWithQuery.indexOf('?');
  const basePath = qIndex >= 0 ? pathWithQuery.slice(0, qIndex) : pathWithQuery;
  const params = new URLSearchParams(qIndex >= 0 ? pathWithQuery.slice(qIndex + 1) : '');
  const localHat = isLocalHatAsset(params.get('hatAssetType')) ? params.get('hatAssetType') : '';
  const localOutfit = isLocalOutfitAsset(params.get('secondAssetType')) ? params.get('secondAssetType') : '';
  if (localHat) params.set('hatAssetType', '');
  if (localOutfit) params.set('secondAssetType', '');
  const qs = params.toString();
  return {
    path: qs ? `${basePath}?${qs}` : basePath,
    localHat,
    localOutfit,
  };
}

export function stripLocalOverlaysFromSearchParams(params) {
  const localHat = isLocalHatAsset(params.get('hatAssetType')) ? params.get('hatAssetType') : '';
  const localOutfit = isLocalOutfitAsset(params.get('secondAssetType')) ? params.get('secondAssetType') : '';
  if (localHat) params.set('hatAssetType', '');
  if (localOutfit) params.set('secondAssetType', '');
  return { localHat, localOutfit };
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

export async function fetchBlobWithLocalOverlays(pathWithQuery, fetchBlob) {
  const { path, localHat, localOutfit } = stripLocalOverlaysFromPath(pathWithQuery);
  const raw = await fetchBlob(path);
  return compositeLocalOverlays(raw, { localHat, localOutfit });
}