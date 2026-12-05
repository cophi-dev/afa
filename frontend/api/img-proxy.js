// Edge-cached same-origin proxy for the GAE image compositor.
// Replaces the direct Vercel rewrite (which returned x-vercel-cache: MISS because GAE sends
// Vary: Origin + Access-Control-Allow-Credentials). Handles GAE cold starts (retry with backoff)
// and freshly minted apes (auto-triggers /api/minted-token-ids?refresh=1 on 403).

const GAE_ORIGIN = (process.env.GAE_IMAGE_ORIGIN || 'https://afa-editor.ew.r.appspot.com').replace(/\/$/, '');
const ALLOWED_ENDPOINTS = new Set(['get-asset', 'get-asset-preview']);
const ALLOWED_PARAMS = [
  'tokenId',
  'assetType',
  'secondAssetType',
  'thirdAssetType',
  'mouthAssetType',
  'hatAssetType',
  'eyesAssetType',
  'clubAssetType',
  'size',
];

const UPSTREAM_TIMEOUT_MS = 15000;
const MAX_RETRIES = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const firstValue = (value) => (Array.isArray(value) ? value[0] : value);

function buildUpstreamParams(query) {
  const params = new URLSearchParams();
  for (const key of ALLOWED_PARAMS) {
    const raw = firstValue(query && query[key]);
    if (raw == null || raw === '') continue;
    params.set(key, String(raw));
  }
  return params;
}

async function fetchWithTimeout(url, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'image/webp,image/png,image/*;q=0.8,*/*;q=0.5' },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUpstreamWithRetry(url) {
  let lastError = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url);
      if (response.status >= 500 && attempt < MAX_RETRIES) {
        await sleep(400 * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await sleep(400 * (attempt + 1));
      }
    }
  }
  throw lastError || new Error('upstream_failed');
}

async function triggerGaeMintRefresh() {
  try {
    await fetchWithTimeout(`${GAE_ORIGIN}/api/minted-token-ids?refresh=1`, 8000);
  } catch {
    // Best-effort refresh; retry will still pass refresh=1 to get-asset.
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const endpoint = firstValue(req.query && req.query.endpoint);
  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: 'invalid_endpoint' });
  }

  const params = buildUpstreamParams(req.query);
  const tokenId = params.get('tokenId');
  if (!tokenId || !/^\d{1,4}$/.test(tokenId) || Number(tokenId) > 9999) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: 'invalid_token_id' });
  }

  const upstreamUrl = `${GAE_ORIGIN}/api/${endpoint}?${params.toString()}`;

  try {
    let upstream = await fetchUpstreamWithRetry(upstreamUrl);

    // Freshly minted ape: GAE may still have a stale cache or negative-cached the ID.
    // Trigger a GAE mint-list refresh and retry once with refresh=1 before returning 403.
    if (endpoint === 'get-asset' && upstream.status === 403) {
      await triggerGaeMintRefresh();
      const refreshParams = new URLSearchParams(params);
      refreshParams.set('refresh', '1');
      upstream = await fetchUpstreamWithRetry(`${GAE_ORIGIN}/api/get-asset?${refreshParams.toString()}`);
    }

    if (!upstream.ok) {
      const contentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
      const body = await upstream.text();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(upstream.status).send(body);
    }

    const contentType = upstream.headers.get('content-type') || 'image/png';
    const etag = upstream.headers.get('etag');
    const renderCache = upstream.headers.get('x-render-cache');
    const buffer = Buffer.from(await upstream.arrayBuffer());

    res.setHeader('Content-Type', contentType);
    if (etag) res.setHeader('ETag', etag);
    if (renderCache) res.setHeader('X-Render-Cache', renderCache);

    if (endpoint === 'get-asset') {
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
      res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=300');
      res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300');
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(buffer.length));
      return res.status(200).end();
    }
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('img-proxy failed', endpoint, tokenId, String(error && error.message));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'image_upstream_unavailable' });
  }
};
