const decodeCache = new Map();

export function isImageDecoded(src) {
  const entry = decodeCache.get(src);
  return Boolean(entry && entry.ok);
}

export function preloadGalleryImage(src) {
  if (!src) return Promise.resolve(false);
  const cached = decodeCache.get(src);
  if (cached) return cached.promise;

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const finish = (ok) => {
      decodeCache.set(src, { ok, promise: Promise.resolve(ok) });
      resolve(ok);
    };
    img.onload = () => {
      finish(Boolean(img.complete && img.naturalWidth > 0));
    };
    img.onerror = () => finish(false);
    img.src = src;
    if (img.complete) {
      finish(img.naturalWidth > 0);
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