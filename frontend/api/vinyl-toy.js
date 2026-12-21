const {
  PROMPT_VERSION,
  PROMPT_VERSION_LABEL,
  DEFAULT_GEMINI_IMAGE_MODEL,
  buildVinylToyPrompt,
  getClientIp,
  formatRateLimitMessage,
  readMemoryLookCache,
  writeMemoryLookCache,
  parseImagePayload,
  callGeminiImageTransform,
} = require('../lib/vinylToy');

const {
  parseVisitorCookie,
  createVisitorCookieValue,
  buildVisitorKey,
  quotaHmacSecret,
  getUserQuotaState,
  tryConsumeUserQuota,
  getGlobalRenderQuotaState,
  tryConsumeGlobalRenderQuota,
  appendVisitorCookie,
} = require('../lib/cgiQuota');

const {
  readCachedLookRender,
  persistLookRender,
  fetchImageBase64FromUrl,
  isBlobConfigured,
} = require('../lib/cgiBlobStore');

const UPSTREAM_TIMEOUT_MS = 90000;

function noStore(res) {
  res.setHeader('Cache-Control', 'no-store');
}

function attachQuotaHeaders(res, quota) {
  if (!quota) return;
  res.setHeader('X-CGI-Quota-Remaining', String(quota.remaining));
  res.setHeader('X-CGI-Quota-Limit', String(quota.limit));
  if (quota.resetAt) res.setHeader('X-CGI-Quota-Reset', quota.resetAt);
}

function quotaJson(quota) {
  if (!quota) return undefined;
  return {
    limit: quota.limit,
    remaining: quota.remaining,
    used: quota.used,
    resetAt: quota.resetAt,
  };
}

async function resolveVisitor(req, res) {
  const secret = quotaHmacSecret();
  let visitorId = parseVisitorCookie(req.headers && req.headers.cookie, secret);
  let issuedCookie = null;
  if (!visitorId) {
    const created = createVisitorCookieValue(secret);
    visitorId = created.visitorId;
    issuedCookie = created.cookieValue;
  }
  const ip = getClientIp(req);
  const visitorKey = buildVisitorKey(visitorId, ip);
  return { visitorId, visitorKey, issuedCookie, ip };
}

function maybeSetVisitorCookie(res, issuedCookie) {
  if (issuedCookie) appendVisitorCookie(res, issuedCookie);
}

function globalQuotaJson(globalQuota) {
  if (!globalQuota) return undefined;
  return {
    limit: globalQuota.limit,
    remaining: globalQuota.remaining,
    used: globalQuota.used,
    resetAt: globalQuota.resetAt,
  };
}

function sendRateLimitResponse(res, denial, extra = {}) {
  noStore(res);
  if (denial.retryAfterSec) res.setHeader('Retry-After', String(denial.retryAfterSec));
  attachQuotaHeaders(res, denial);
  const message = denial.message || formatRateLimitMessage(denial);
  return res.status(429).json({
    error: 'rate_limited',
    reason: denial.reason || 'user_daily_limit',
    message,
    retryAfterSec: denial.retryAfterSec || undefined,
    resetAt: denial.resetAt,
    quota: quotaJson(denial.limit != null && denial.remaining != null ? denial : extra.quota),
    globalQuota: globalQuotaJson(extra.globalQuota),
  });
}

async function respondWithCachedRender(res, {
  mimeType,
  imageBase64,
  imageUrl,
  cachedNote,
  quota,
  issuedCookie,
}) {
  noStore(res);
  maybeSetVisitorCookie(res, issuedCookie);
  attachQuotaHeaders(res, quota);
  res.setHeader('X-CGI-Cache', 'HIT');
  const body = {
    mimeType: mimeType || 'image/png',
    cached: true,
    cacheNote: cachedNote || 'cached — didn\'t use a render',
    promptVersion: PROMPT_VERSION,
    quota: quotaJson(quota),
  };
  if (imageUrl) body.imageUrl = imageUrl;
  if (imageBase64) body.image = imageBase64;
  return res.status(200).json(body);
}

module.exports = async (req, res) => {
  const { visitorKey, issuedCookie, ip } = await resolveVisitor(req, res);
  const quotaOpts = { ip };

  if (req.method === 'GET') {
    noStore(res);
    maybeSetVisitorCookie(res, issuedCookie);
    const quota = await getUserQuotaState(visitorKey, quotaOpts);
    attachQuotaHeaders(res, quota);
    return res.status(200).json({
      ok: true,
      promptVersion: PROMPT_VERSION,
      promptLabel: PROMPT_VERSION_LABEL,
      blobStorage: isBlobConfigured(),
      quota: quotaJson(quota),
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    noStore(res);
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const parsed = parseImagePayload(req.body);
  if (parsed.error) {
    noStore(res);
    maybeSetVisitorCookie(res, issuedCookie);
    const messages = {
      invalid_body: 'Request body must be JSON with apeId, overlays, and a base64 image field.',
      missing_image: 'Missing image data.',
      missing_ape_id: 'Missing apeId (token ID) for this render.',
      invalid_image_encoding: 'Image data is not valid base64.',
      empty_image: 'Image data is empty.',
      image_too_large: 'Image is too large. Try a smaller composed preview.',
    };
    return res.status(400).json({
      error: parsed.error,
      message: messages[parsed.error] || 'Invalid render payload.',
    });
  }

  const quotaBefore = await getUserQuotaState(visitorKey, quotaOpts);

  const blobHit = await readCachedLookRender(parsed.lookKey);
  if (blobHit && blobHit.imageUrl) {
    try {
      const fetched = await fetchImageBase64FromUrl(blobHit.imageUrl);
      writeMemoryLookCache(parsed.lookKey, fetched.mimeType, fetched.imageBase64);
      return respondWithCachedRender(res, {
        mimeType: fetched.mimeType,
        imageBase64: fetched.imageBase64,
        imageUrl: blobHit.imageUrl,
        quota: quotaBefore,
        issuedCookie,
      });
    } catch (e) {
      console.warn('vinyl-toy blob cache read failed, continuing to generate', parsed.lookKey, e.message);
    }
  }

  const memoryHit = readMemoryLookCache(parsed.lookKey);
  if (memoryHit) {
    return respondWithCachedRender(res, {
      mimeType: memoryHit.mimeType,
      imageBase64: memoryHit.imageBase64,
      quota: quotaBefore,
      issuedCookie,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    noStore(res);
    maybeSetVisitorCookie(res, issuedCookie);
    return res.status(503).json({
      error: 'gemini_not_configured',
      message: 'Cinema CGI generation is not configured yet (missing GEMINI_API_KEY).',
      quota: quotaJson(quotaBefore),
    });
  }

  if (quotaBefore.remaining <= 0) {
    return sendRateLimitResponse(res, {
      allowed: false,
      reason: 'user_daily_limit',
      message: `You've used your ${quotaBefore.limit} free Cinema CGI renders for today. Resets at midnight UTC.`,
      ...quotaBefore,
      retryAfterSec: quotaBefore.retryAfterSec,
    }, { quota: quotaBefore });
  }

  const globalBefore = await getGlobalRenderQuotaState();
  if (globalBefore.remaining <= 0) {
    return sendRateLimitResponse(res, {
      allowed: false,
      reason: 'render_global_daily_limit',
      message: 'Daily 3D render pool is full for today — cached renders are still free, fresh renders reset tomorrow!',
      ...globalBefore,
      retryAfterSec: globalBefore.retryAfterSec,
    }, { quota: quotaBefore, globalQuota: globalBefore });
  }

  const model = (process.env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();
  const prompt = buildVinylToyPrompt();
  const inputBase64 = parsed.buffer.toString('base64');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const result = await callGeminiImageTransform({
      apiKey,
      model,
      prompt,
      mimeType: parsed.mimeType,
      imageBase64: inputBase64,
      signal: controller.signal,
    });

    let consumedUser;
    let consumedGlobal;
    try {
      consumedUser = await tryConsumeUserQuota(visitorKey, quotaOpts);
    } catch (quotaErr) {
      console.warn('vinyl-toy user quota write failed after generation; continuing', quotaErr.message);
      consumedUser = { allowed: true };
    }
    try {
      consumedGlobal = await tryConsumeGlobalRenderQuota();
    } catch (globalQuotaErr) {
      console.warn('vinyl-toy global quota write failed after generation; continuing', globalQuotaErr.message);
      consumedGlobal = { allowed: true };
    }
    const quotaAfter = consumedUser.allowed
      ? (consumedUser.limit != null ? consumedUser : await getUserQuotaState(visitorKey, quotaOpts))
      : await getUserQuotaState(visitorKey, quotaOpts);

    const outBuffer = Buffer.from(result.imageBase64, 'base64');
    writeMemoryLookCache(parsed.lookKey, result.mimeType, result.imageBase64);

    let imageUrl;
    try {
      const stored = await persistLookRender(parsed.lookKey, outBuffer, {
        apeId: parsed.apeId,
        overlays: parsed.overlays,
        promptVersion: PROMPT_VERSION,
        createdAt: new Date().toISOString(),
      });
      if (stored && stored.imageUrl) imageUrl = stored.imageUrl;
    } catch (blobErr) {
      console.error('Cinema CGI blob persist failed', parsed.lookKey, blobErr.message);
    }

    noStore(res);
    maybeSetVisitorCookie(res, issuedCookie);
    attachQuotaHeaders(res, quotaAfter);
    res.setHeader('X-CGI-Cache', 'MISS');
    return res.status(200).json({
      mimeType: result.mimeType,
      image: result.imageBase64,
      imageUrl: imageUrl || undefined,
      cached: false,
      promptVersion: PROMPT_VERSION,
      quota: quotaJson(quotaAfter),
    });
  } catch (error) {
    console.error('vinyl-toy generation failed', getClientIp(req), String(error && error.message));
    noStore(res);
    maybeSetVisitorCookie(res, issuedCookie);
    attachQuotaHeaders(res, quotaBefore);
    const status = Number(error && error.status);
    if (status === 429) {
      return res.status(429).json({
        error: 'gemini_rate_limited',
        message: 'Image generation is temporarily rate-limited. Please try again in a minute.',
        retryAfterSec: 60,
        quota: quotaJson(quotaBefore),
      });
    }
    if (error && error.name === 'AbortError') {
      return res.status(504).json({
        error: 'generation_timeout',
        message: 'Cinema CGI generation timed out. Please try again.',
        quota: quotaJson(quotaBefore),
      });
    }
    return res.status(502).json({
      error: 'generation_failed',
      message: 'Could not generate the Cinema CGI image right now. Please try again.',
      quota: quotaJson(quotaBefore),
    });
  } finally {
    clearTimeout(timer);
  }
};