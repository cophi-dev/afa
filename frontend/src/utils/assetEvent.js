/**
 * Cookieless anonymous asset/trait counters (same-origin, sendBeacon, no await).
 */
const ENDPOINT = '/api/asset-event';

const CATEGORY_FIELDS = {
  outfit: 'secondAsset',
  mouth: 'mouthAsset',
  hat: 'hatAsset',
  eyes: 'eyesAsset',
  hand: 'hand',
  extra: 'extra',
  club: 'club',
};

export function trackAssetEvent(payload) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return;
    if (!payload || !payload.type || !payload.category || !payload.asset) return;
    const body = JSON.stringify({
      type: payload.type,
      category: payload.category,
      asset: String(payload.asset),
    });
    navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }));
  } catch (e) {
    // must never block UI
  }
}

export function trackAssetClick(category, asset) {
  if (!asset) return;
  trackAssetEvent({ type: 'asset_click', category, asset: String(asset) });
}

export function trackLookRender3d(look) {
  if (!look || typeof look !== 'object') return;
  for (const [category, field] of Object.entries(CATEGORY_FIELDS)) {
    const value = look[field];
    if (!value) continue;
    trackAssetEvent({ type: 'render_3d', category, asset: String(value) });
  }
}