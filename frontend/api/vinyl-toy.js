const {
  PROMPT_VERSION,
  PROMPT_VERSION_LABEL,
  DEFAULT_GEMINI_IMAGE_MODEL,
  buildVinylToyPrompt,
  fetchMouthTraitForToken,
  getClientIp,
  formatRateLimitMessage,
  readMemoryLookCache,
  writeMemoryLookCache,
  parseImagePayload,
  callGeminiImageTransformWithRetry,
  DEFAULT_GEMINI_DEADLINE_MS,
  getGeminiDiagnostics,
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
  isBlobConfigured,
} = require('../lib/cgiBlobStore');

/** Slightly above Gemini retry deadline so the handler can return a JSON 504 before Vercel hard-kills at 60s. */
const HANDLER_ABORT_MS = DEFAULT_GEMINI_DEADLINE_MS + 5000;

function scheduleBackground(task) {
  try {
    const { waitUntil } = require('@vercel/functions');
    if (typeof waitUntil === 'function') {
      waitUntil(task);
      return true;
    }
  } catch (e) {
    // @vercel/functions optional in local dev
  }
  return false;
}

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
    return respondWithCachedRender(res, {
      mimeType: 'image/png',
      imageUrl: blobHit.imageUrl,
      cachedNote: 'cached — didn\'t use a render',
      quota: quotaBefore,
      issuedCookie,
    });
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HANDLER_ABORT_MS);

  let mouthTrait = parsed.mouthTrait;
  if (!mouthTrait && parsed.apeId) {
    try {
      mouthTrait = await fetchMouthTraitForToken(parsed.apeId, { signal: controller.signal });
    } catch (traitErr) {
      if (traitErr && traitErr.name !== 'AbortError') {
        console.warn('vinyl-toy mouth trait lookup failed', traitErr.message);
      }
    }
  }
  const prompt = buildVinylToyPrompt({ mouthTrait });
  const inputBase64 = parsed.buffer.toString('base64');

  try {
    const result = await callGeminiImageTransformWithRetry({
      apiKey,
      model,
      prompt,
      mimeType: parsed.mimeType,
      imageBase64: inputBase64,
      signal: controller.signal,
      deadlineMs: DEFAULT_GEMINI_DEADLINE_MS,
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
    const persistPayload = {
      apeId: parsed.apeId,
      overlays: parsed.overlays,
      promptVersion: PROMPT_VERSION,
      createdAt: new Date().toISOString(),
    };
    const persistPromise = persistLookRender(parsed.lookKey, outBuffer, persistPayload);
    const backgroundPersist = scheduleBackground(
      persistPromise.catch((blobErr) => {
        console.error('Cinema CGI blob persist failed (background)', parsed.lookKey, blobErr.message);
      }),
    );
    if (!backgroundPersist) {
      try {
        const stored = await persistPromise;
        if (stored && stored.imageUrl) imageUrl = stored.imageUrl;
      } catch (blobErr) {
        console.error('Cinema CGI blob persist failed', parsed.lookKey, blobErr.message);
      }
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
    const diagnostics = (error && error.diagnostics) || getGeminiDiagnostics(error && error.geminiResponse);
    console.error('vinyl-toy generation failed', {
      ip: getClientIp(req),
      message: error && error.message,
      status: error && error.status,
      attempts: error && error.attempts,
      attempt: error && error.attempt,
      totalElapsedMs: error && error.totalElapsedMs,
      finishReason: diagnostics.finishReason,
      blockReason: diagnostics.blockReason,
    });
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