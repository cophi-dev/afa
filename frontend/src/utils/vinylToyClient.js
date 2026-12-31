import {
  applyLocalOverlayPipeline,
  buildForegroundLayerSearchParams,
  isLocalHatAsset,
  isLocalOutfitAsset,
  isLocalHandAsset,
  isLocalBackgroundExtraAsset,
  resolveForegroundForLocalOverlays,
  stripLocalOverlaysFromSearchParams,
} from './localOverlays';

/** Re-encode raster blobs as lossless full-resolution PNG for Gemini input. */
export async function ensurePngSourceBlob(imageBlob) {
  const type = imageBlob && imageBlob.type ? imageBlob.type : '';
  if (type === 'image/png') {
    return imageBlob;
  }
  const objectUrl = URL.createObjectURL(imageBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image_decode_failed'));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_unavailable');
    ctx.drawImage(img, 0, 0);
    return new Promise((resolve, reject) => {
      canvas.toBlob((out) => {
        if (!out) reject(new Error('png_export_failed'));
        else resolve(out);
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('read_failed'));
        return;
      }
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('read_failed'));
    reader.readAsDataURL(blob);
  });
}

export function buildLookFingerprint({
  tokenId,
  selectedAsset,
  secondAsset,
  thirdAsset,
  mouthAsset,
  hatAsset,
  eyesAsset,
  clubAsset,
}) {
  return [
    tokenId,
    selectedAsset || '',
    secondAsset || '',
    thirdAsset || '',
    mouthAsset || '',
    hatAsset || '',
    eyesAsset || '',
    clubAsset || '',
  ].join('|');
}

export function overlaysFromLook({
  selectedAsset,
  secondAsset,
  thirdAsset,
  mouthAsset,
  hatAsset,
  eyesAsset,
  clubAsset,
}) {
  return [
    selectedAsset,
    secondAsset,
    thirdAsset,
    mouthAsset,
    hatAsset,
    eyesAsset,
    clubAsset,
  ].filter(Boolean);
}

export async function fetchComposed2dBlob({
  tokenId,
  previewOnly,
  selectedAsset,
  secondAsset,
  thirdAsset,
  mouthAsset,
  hatAsset,
  eyesAsset,
  clubAsset,
  fetchFromAnyBase,
  pickerTilePathFn,
}) {
  const localHat = isLocalHatAsset(hatAsset) ? hatAsset : '';
  const localOutfit = isLocalOutfitAsset(secondAsset) ? secondAsset : '';
  const localHand = isLocalHandAsset(selectedAsset) ? selectedAsset : '';
  const localBgExtra = isLocalBackgroundExtraAsset(thirdAsset) ? thirdAsset : '';
  const assetForServer = localHand ? 'AFA' : (selectedAsset || 'AFA');
  const thirdForServer = localBgExtra ? '' : (thirdAsset || '');
  const {
    fetchAssetType,
    fetchThirdAsset,
    foregroundHand,
    foregroundExtra,
  } = resolveForegroundForLocalOverlays({
    assetType: assetForServer,
    thirdAssetType: thirdForServer,
    localHat,
    localOutfit,
    localHand,
    localBgExtra,
  });
  const queryParams = new URLSearchParams({
    tokenId: String(tokenId),
    assetType: fetchAssetType,
    secondAssetType: localOutfit ? '' : (secondAsset || ''),
    thirdAssetType: fetchThirdAsset || '',
    mouthAssetType: mouthAsset || '',
    eyesAssetType: eyesAsset || '',
    hatAssetType: localHat ? '' : (hatAsset || ''),
    clubAssetType: clubAsset || '',
  });
  stripLocalOverlaysFromSearchParams(queryParams);
  const endpointName = previewOnly ? 'get-asset-preview' : 'get-asset';
  const rawBlob = await fetchFromAnyBase(
    pickerTilePathFn(endpointName, queryParams.toString()),
    (response) => response.blob(),
  );
  return applyLocalOverlayPipeline(rawBlob, {
    localHat,
    localOutfit,
    localHand,
    localBgExtra,
    foregroundHand,
    foregroundExtra,
    fetchForegroundBlob: foregroundHand || foregroundExtra
      ? () => {
        const fgQ = buildForegroundLayerSearchParams({
          tokenId,
          foregroundHand,
          foregroundExtra,
        });
        return fetchFromAnyBase(
          pickerTilePathFn(endpointName, fgQ.toString()),
          (response) => response.blob(),
        );
      }
      : null,
  });
}

export function formatCgiButtonLabel({ cached, loading, generating, stage }) {
  if (stage === 'compose') return 'Composing preview…';
  if (generating) return 'Rendering 3D…';
  if (loading) return 'Checking cache…';
  if (cached) return 'View 3D Render (cached · free)';
  return 'Generate 3D';
}

/** Hero CTA primary row label (icon + badge carry cache/quota cues). */
export function formatCgiHeroPrimaryLabel({ cached, loading, generating, stage }) {
  if (stage === 'compose') return 'Composing preview…';
  if (generating) return 'Rendering 3D…';
  if (loading) return 'Checking cache…';
  if (cached) return 'View 3D Render';
  return 'Create 3D Render';
}

export function formatCgiHeroBadge({ cached, quota, loading, generating }) {
  if (loading || generating) return null;
  if (cached) return 'FREE · CACHED';
  if (!quota || typeof quota.remaining !== 'number') return null;
  const remaining = Math.max(0, quota.remaining);
  return `${remaining} LEFT`;
}

/** Single compact caption under the hero 3D button. */
export function formatCgiHeroMetaLine({ cached, quota, cacheCheckDone, cacheNote }) {
  if (cacheNote) return cacheNote;
  if (!cacheCheckDone || !quota || typeof quota.limit !== 'number') return null;
  const remaining = Math.max(0, quota.remaining != null ? quota.remaining : 0);
  const limit = quota.limit;
  const quotaPart = `${remaining} / ${limit} fresh renders left today`;
  if (cached) {
    return `Instant load · doesn't use daily quota · ${quotaPart}`;
  }
  if (remaining <= 0) {
    const resetLabel = formatResetCountdown(quota.resetAt);
    return resetLabel
      ? `0 / ${limit} fresh renders left today — resets in ${resetLabel}`
      : `0 / ${limit} fresh renders left today — resets at midnight UTC`;
  }
  return quotaPart;
}

export function formatCgiUnlockHint({ cached, quota, cacheCheckDone }) {
  if (!cacheCheckDone) return null;
  if (cached) {
    return 'Instant load — does not use your daily renders.';
  }
  const remaining = quota && quota.remaining != null ? Math.max(0, quota.remaining) : 0;
  const limit = quota && quota.limit != null ? quota.limit : 2;
  return `This combo hasn't been rendered yet — use 1 of your daily renders to unlock it (${remaining}/${limit} left today)`;
}

export function formatCgiQuotaLabel(quota, { cached } = {}) {
  if (!quota || typeof quota.limit !== 'number') return null;
  const remaining = Math.max(0, quota.remaining != null ? quota.remaining : 0);
  const limit = quota.limit;
  if (cached) {
    return `Cached · free — ${remaining} / ${limit} renders left for new combos today`;
  }
  if (remaining <= 0) {
    const resetLabel = formatResetCountdown(quota.resetAt);
    return resetLabel
      ? `0 / ${limit} free renders left today — resets in ${resetLabel}`
      : `0 / ${limit} free renders left today — resets at midnight UTC`;
  }
  return `${remaining} / ${limit} free renders left today`;
}

export function formatResetCountdown(resetAtIso) {
  if (!resetAtIso) return null;
  const ms = Date.parse(resetAtIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  if (hours < 1) return '<1h';
  return `${hours}h`;
}

export async function fetchRender3dCacheStatus({ apeId, overlays, signal } = {}) {
  if (apeId == null || !String(apeId).trim()) {
    return { cached: false, lookKey: null };
  }
  const params = new URLSearchParams({ apeId: String(apeId) });
  const list = (overlays || []).map((v) => String(v).trim()).filter(Boolean);
  if (list.length) params.set('overlays', list.join(','));
  const response = await fetch(`/api/render-3d?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `HTTP ${response.status}`);
  }
  return {
    cached: Boolean(data.cached),
    lookKey: data.lookKey || null,
    free: Boolean(data.free),
    imageUrl: data.imageUrl || null,
  };
}

export function formatVinylToyClientError(data = {}) {
  if (data.message) return data.message;
  if (data.reason === 'render_global_daily_limit') {
    return data.message
      || 'Daily 3D render pool is full for today — cached renders are still free, fresh renders reset tomorrow!';
  }
  if (data.reason === 'user_daily_limit' || data.reason === 'global_daily_limit' || data.reason === 'ip_daily_limit') {
    const reset = data.resetAt || data.dailyLimitResetsAt;
    const resetMsg = reset ? ` Resets ${reset} (midnight UTC).` : ' Resets at midnight UTC.';
    return `Daily Cinema CGI render limit reached.${resetMsg}`;
  }
  const mins = data.retryAfterMinutes
    || (data.retryAfterSec ? Math.max(1, Math.ceil(data.retryAfterSec / 60)) : null);
  if (mins) {
    return `Generation limit reached. Try again in about ${mins} minute${mins === 1 ? '' : 's'}.`;
  }
  return 'Generation limit reached. Please try again later.';
}

export async function fetchCinemaCgiQuota() {
  const response = await fetch('/api/vinyl-toy', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `HTTP ${response.status}`);
  }
  return data.quota || null;
}

export async function blobFromCgiImageUrl(imageUrl, mimeType = 'image/png') {
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) throw new Error('Missing generated image');
  return new Blob([await imgRes.blob()], {
    type: mimeType || imgRes.headers.get('content-type') || 'image/png',
  });
}

async function blobFromApiPayload(data) {
  if (data.imageUrl) {
    return blobFromCgiImageUrl(data.imageUrl, data.mimeType);
  }
  if (!data.image) {
    throw new Error('Missing generated image');
  }
  const outMime = data.mimeType || 'image/png';
  const binary = atob(data.image);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: outMime });
}

export async function requestVinylToyTransform(imageBlob, { apeId, overlays } = {}) {
  const pngBlob = await ensurePngSourceBlob(imageBlob);
  const base64 = await blobToBase64(pngBlob);
  const mimeType = 'image/png';

  const response = await fetch('/api/vinyl-toy', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    credentials: 'same-origin',
    body: JSON.stringify({
      image: base64,
      mimeType,
      apeId: apeId != null ? String(apeId) : '',
      overlays: overlays || [],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = formatVinylToyClientError(data) || data.error || `HTTP ${response.status}`;
    const err = new Error(message);
    err.code = data.error;
    err.reason = data.reason;
    err.retryAfterSec = data.retryAfterSec;
    err.retryAfterMinutes = data.retryAfterMinutes;
    err.resetAt = data.resetAt || data.dailyLimitResetsAt;
    err.quota = data.quota;
    throw err;
  }

  const blob = await blobFromApiPayload(data);
  return {
    blob,
    cached: Boolean(data.cached),
    cacheNote: data.cacheNote || null,
    quota: data.quota || null,
  };
}