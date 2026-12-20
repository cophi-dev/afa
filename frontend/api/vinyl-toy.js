const {
  PROMPT_VERSION,
  DEFAULT_GEMINI_IMAGE_MODEL,
  buildVinylToyPrompt,
  cacheKeyForImage,
  getClientIp,
  tryConsumeGenerationSlot,
  formatRateLimitMessage,
  readCachedResult,
  writeCachedResult,
  parseImagePayload,
  callGeminiImageTransform,
} = require('../lib/vinylToy');

const UPSTREAM_TIMEOUT_MS = 90000;

function sendRateLimitResponse(res, denial) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Retry-After', String(denial.retryAfterSec));
  return res.status(429).json({
    error: 'rate_limited',
    reason: denial.reason,
    message: formatRateLimitMessage(denial),
    retryAfterSec: denial.retryAfterSec,
    retryAfterMinutes: denial.retryAfterMinutes,
    dailyLimitResetsAt: denial.dailyLimitResetsAt || undefined,
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const ip = getClientIp(req);

  const parsed = parseImagePayload(req.body);
  if (parsed.error) {
    res.setHeader('Cache-Control', 'no-store');
    const messages = {
      invalid_body: 'Request body must be JSON with a base64 image field.',
      missing_image: 'Missing image data.',
      invalid_image_encoding: 'Image data is not valid base64.',
      empty_image: 'Image data is empty.',
      image_too_large: 'Image is too large. Try a smaller composed preview.',
    };
    return res.status(400).json({
      error: parsed.error,
      message: messages[parsed.error] || 'Invalid image payload.',
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({
      error: 'gemini_not_configured',
      message: '3D Vinyl Toy generation is not configured yet (missing GEMINI_API_KEY).',
    });
  }

  const cacheKey = cacheKeyForImage(parsed.buffer);
  const cached = readCachedResult(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Vinyl-Cache', 'HIT');
    return res.status(200).json({
      mimeType: cached.mimeType,
      image: cached.imageBase64,
      cached: true,
      promptVersion: PROMPT_VERSION,
    });
  }

  const quota = tryConsumeGenerationSlot(ip);
  if (!quota.allowed) {
    return sendRateLimitResponse(res, quota);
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
    writeCachedResult(cacheKey, result.mimeType, result.imageBase64);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Vinyl-Cache', 'MISS');
    return res.status(200).json({
      mimeType: result.mimeType,
      image: result.imageBase64,
      cached: false,
      promptVersion: PROMPT_VERSION,
    });
  } catch (error) {
    console.error('vinyl-toy generation failed', ip, String(error && error.message));
    res.setHeader('Cache-Control', 'no-store');
    const status = Number(error && error.status);
    if (status === 429) {
      return res.status(429).json({
        error: 'gemini_rate_limited',
        message: 'Image generation is temporarily rate-limited. Please try again in a minute.',
        retryAfterSec: 60,
        retryAfterMinutes: 1,
      });
    }
    if (error && error.name === 'AbortError') {
      return res.status(504).json({
        error: 'generation_timeout',
        message: '3D Vinyl Toy generation timed out. Please try again.',
      });
    }
    return res.status(502).json({
      error: 'generation_failed',
      message: 'Could not generate the 3D Vinyl Toy image right now. Please try again.',
    });
  } finally {
    clearTimeout(timer);
  }
};