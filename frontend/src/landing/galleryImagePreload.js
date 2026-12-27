const decodeCache = new Map();

export function isImageDecoded(src) {
  const entry = decodeCache.get(src);
  return Boolean(entry && entry.ok);
}

/** Decode a mounted <img> (or Image()) — required on iOS before opacity crossfades. */
export async function decodeGalleryImage(img) {
  if (!img) return false;

  const tryDecode = async () => {
    try {
      if (typeof img.decode === 'function') await img.decode();
    } catch {
      /* decode() can reject on corrupted images; still show if loaded */
    }
    return img.naturalWidth > 0;
  };

  if (img.complete && img.naturalWidth > 0) {
    return tryDecode();
  }

  return new Promise((resolve) => {
    const onLoad = async () => {
      resolve(await tryDecode());
    };
    img.addEventListener('load', onLoad, { once: true });
    img.addEventListener('error', () => resolve(false), { once: true });
  });
}

export function preloadGalleryImage(src) {
  if (!src) return Promise.resolve(false);
  const cached = decodeCache.get(src);
  if (cached?.ok) return Promise.resolve(true);
  if (cached?.promise) return cached.promise;

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      decodeCache.set(src, { ok, promise: Promise.resolve(ok) });
      resolve(ok);
    };
    const onReady = () => {
      Promise.resolve()
        .then(() => decodeGalleryImage(img))
        .then((ok) => finish(ok))
        .catch(() => finish(img.naturalWidth > 0));
    };
    img.onload = onReady;
    img.onerror = () => finish(false);
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      onReady();
    }
  });

  decodeCache.set(src, { ok: false, promise });
  return promise;
}

export function preloadGalleryImages(sources) {
  const unique = [...new Set(sources.filter(Boolean))];
  return Promise.all(unique.map((src) => preloadGalleryImage(src)));
}

export function pickGallerySrc(pool, exclude = []) {
  const excludeSet = new Set(exclude.filter(Boolean));
  let candidates = pool.filter((src) => !excludeSet.has(src));
  if (!candidates.length) candidates = pool;
  if (!candidates.length) return '';
  return candidates[Math.floor(Math.random() * candidates.length)];
}