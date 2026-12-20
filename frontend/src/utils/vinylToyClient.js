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

export function formatVinylToyClientError(data = {}) {
  if (data.message) return data.message;
  if (data.reason === 'global_daily_limit' || data.reason === 'ip_daily_limit') {
    const reset = data.dailyLimitResetsAt ? ` Resets ${data.dailyLimitResetsAt}.` : ' Resets at midnight UTC.';
    return `Daily generation limit reached.${reset}`;
  }
  const mins = data.retryAfterMinutes
    || (data.retryAfterSec ? Math.max(1, Math.ceil(data.retryAfterSec / 60)) : null);
  if (mins) {
    return `Generation limit reached. Try again in about ${mins} minute${mins === 1 ? '' : 's'}.`;
  }
  return 'Generation limit reached. Please try again later.';
}

export async function requestVinylToyTransform(imageBlob) {
  const pngBlob = await ensurePngSourceBlob(imageBlob);
  const base64 = await blobToBase64(pngBlob);
  const mimeType = 'image/png';

  const response = await fetch('/api/vinyl-toy', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ image: base64, mimeType }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = formatVinylToyClientError(data) || data.error || `HTTP ${response.status}`;
    const err = new Error(message);
    err.code = data.error;
    err.reason = data.reason;
    err.retryAfterSec = data.retryAfterSec;
    err.retryAfterMinutes = data.retryAfterMinutes;
    err.dailyLimitResetsAt = data.dailyLimitResetsAt;
    throw err;
  }

  if (!data.image) {
    throw new Error('Missing generated image');
  }

  const outMime = data.mimeType || 'image/png';
  const binary = atob(data.image);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return {
    blob: new Blob([bytes], { type: outMime }),
    cached: Boolean(data.cached),
  };
}