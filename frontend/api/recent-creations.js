const { BLOB_PREFIX, isBlobConfigured } = require('../lib/cgiBlobStore');
const { lookFromOrderedOverlays } = require('../lib/assetAnalytics');

const META_SUFFIX = '.meta.json';
const DEFAULT_LIMIT = 16;
const MAX_LIMIT = 24;

function parseLimit(raw) {
  const n = Number.parseInt(String(raw || DEFAULT_LIMIT), 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, n);
}

async function fetchMetaJson(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  try {
    return await res.json();
  } catch (e) {
    return null;
  }
}

function overlaysCount(overlays) {
  if (!Array.isArray(overlays)) return 0;
  return overlays.filter((v) => v && String(v).trim()).length;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

  if (!isBlobConfigured()) {
    return res.status(200).json({
      available: false,
      creations: [],
    });
  }

  try {
    const { list } = require('@vercel/blob');
    const url = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
    const limit = parseLimit(url.searchParams.get('limit'));
    const prefix = `${BLOB_PREFIX}/`;
    const candidates = [];
    let cursor;
    let pages = 0;

    while (candidates.length < limit * 3 && pages < 6) {
      // eslint-disable-next-line no-await-in-loop
      const page = await list({ prefix, limit: 1000, cursor });
      pages += 1;
      for (const blob of page.blobs || []) {
        if (!blob.pathname || !blob.pathname.endsWith(META_SUFFIX)) continue;
        candidates.push({
          pathname: blob.pathname,
          uploadedAt: blob.uploadedAt ? Date.parse(blob.uploadedAt) : 0,
          metaUrl: blob.url,
        });
      }
      if (!page.hasMore || !page.cursor) break;
      cursor = page.cursor;
    }

    candidates.sort((a, b) => b.uploadedAt - a.uploadedAt);

    const creations = [];
    for (const candidate of candidates) {
      if (creations.length >= limit) break;
      // eslint-disable-next-line no-await-in-loop
      const meta = await fetchMetaJson(candidate.metaUrl);
      if (!meta) continue;

      const apeId = meta.apeId != null ? String(meta.apeId) : '';
      const overlays = Array.isArray(meta.overlays) ? meta.overlays.map((v) => String(v)) : [];
      const imageUrl = meta.imageUrl || null;

      if (!imageUrl && !apeId) continue;

      creations.push({
        apeId,
        overlays,
        look: lookFromOrderedOverlays(overlays),
        imageUrl,
        createdAt: meta.createdAt || meta.storedAt || (candidate.uploadedAt
          ? new Date(candidate.uploadedAt).toISOString()
          : new Date().toISOString()),
        customTraits: overlaysCount(overlays) > 0,
      });
    }

    creations.sort((a, b) => {
      const customDiff = Number(b.customTraits) - Number(a.customTraits);
      if (customDiff !== 0) return customDiff;
      return Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0);
    });

    return res.status(200).json({
      available: true,
      creations: creations.slice(0, limit),
    });
  } catch (e) {
    console.warn('recent-creations failed', e && e.message);
    return res.status(200).json({
      available: false,
      creations: [],
      error: 'unavailable',
    });
  }
};