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
  const resolvedBaseAsset = selectedAsset || 'AFA';
  const queryParams = new URLSearchParams({
    tokenId: String(tokenId),
    assetType: resolvedBaseAsset,
    secondAssetType: secondAsset || '',
    thirdAssetType: thirdAsset || '',
    mouthAssetType: mouthAsset || '',
    eyesAssetType: eyesAsset || '',
    hatAssetType: hatAsset || '',
    clubAssetType: clubAsset || '',
  });
  const endpointName = previewOnly ? 'get-asset-preview' : 'get-asset';
  return fetchFromAnyBase(
    pickerTilePathFn(endpointName, queryParams.toString()),
    (response) => response.blob(),
  );
}

export function formatCgiQuotaLabel(quota) {
  if (!quota || typeof quota.limit !== 'number') return null;
  const remaining = Math.max(0, quota.remaining != null ? quota.remaining : 0);
  const limit = quota.limit;
  if (remaining <= 0) {
    const resetLabel = formatResetCountdown(quota.resetAt);
    return resetLabel
      ? `0 / ${limit} free renders left today — resets in ${resetLabel}`
      : `0 / ${limit} free renders left today — resets at midnight UTC`;
  }
  return `${remaining} / ${limit} free Cinema CGI renders left today`;
}

export function formatResetCountdown(resetAtIso) {
  if (!resetAtIso) return null;
  const ms = Date.parse(resetAtIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const hours = Math.ceil(ms / (60 * 60 * 1000));
  if (hours < 1) return '<1h';
  return `${hours}h`;
}

export function formatVinylToyClientError(data = {}) {
  if (data.message) return data.message;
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

async function blobFromApiPayload(data) {
  if (data.imageUrl) {
    const imgRes = await fetch(data.imageUrl);
    if (!imgRes.ok) throw new Error('Missing generated image');
    return new Blob([await imgRes.blob()], { type: data.mimeType || imgRes.headers.get('content-type') || 'image/png' });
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