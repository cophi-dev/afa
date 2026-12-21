const { buildLookCacheKey, normalizeOverlayList, PROMPT_VERSION } = require('../lib/vinylToy');
const { readCachedLookRender, isBlobConfigured } = require('../lib/cgiBlobStore');

function parseQuery(req) {
  try {
    const base = req.headers && (req.headers['x-forwarded-host'] || req.headers.host);
    return new URL(req.url || '/', `https://${base || 'localhost'}`);
  } catch (e) {
    return new URL(req.url || '/', 'http://localhost');
  }
}

function resolveLookKey(searchParams) {
  const explicit = searchParams.get('cacheKey') || searchParams.get('lookKey');
  if (explicit && /^[a-f0-9]{64}$/i.test(explicit.trim())) {
    return explicit.trim().toLowerCase();
  }
  const apeId = searchParams.get('apeId');
  if (!apeId || !String(apeId).trim()) {
    return { error: 'missing_ape_id' };
  }
  const overlaysRaw = searchParams.get('overlays');
  const overlays = overlaysRaw ? normalizeOverlayList(overlaysRaw) : [];
  return { lookKey: buildLookCacheKey(apeId, overlays), apeId: String(apeId).trim(), overlays };
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

  const url = parseQuery(req);
  const resolved = resolveLookKey(url.searchParams);
  if (resolved.error) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({
      error: resolved.error,
      message: 'Provide cacheKey (sha256 hex) or apeId with optional overlays query.',
    });
  }

  const { lookKey, apeId, overlays } = resolved;

  if (!isBlobConfigured()) {
    return res.status(200).json({
      cached: false,
      lookKey,
      apeId: apeId || undefined,
      overlays: overlays || undefined,
      blobStorage: false,
      promptVersion: PROMPT_VERSION,
      free: false,
    });
  }

  const hit = await readCachedLookRender(lookKey);
  return res.status(200).json({
    cached: Boolean(hit && hit.imageUrl),
    lookKey,
    apeId: apeId || (hit && hit.metadata && hit.metadata.apeId) || undefined,
    overlays: overlays || (hit && hit.metadata && hit.metadata.overlays) || undefined,
    blobStorage: true,
    promptVersion: PROMPT_VERSION,
    free: Boolean(hit && hit.imageUrl),
    imageUrl: hit && hit.imageUrl ? hit.imageUrl : undefined,
  });
};