const crypto = require('crypto');

/** Bump when the transformation prompt changes (cache invalidation). */
const PROMPT_VERSION = 'v4';

const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-3-pro-image-preview';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const DEFAULT_RATE_BURST = 3;
const DEFAULT_REFILL_MINUTES = 10;
const DEFAULT_IP_DAILY_MAX = 7;
const DEFAULT_GLOBAL_DAILY_MAX = 100;

/** @type {Map<string, { tokens: number, lastRefillAt: number, dailyCount: number, dailyDate: string }>} */
const ipBuckets = new Map();

/** @type {{ dailyCount: number, dailyDate: string }} */
const globalQuota = { dailyCount: 0, dailyDate: '' };

/** @type {Map<string, { mimeType: string, imageBase64: string, createdAt: number }>} */
const resultCache = new Map();
const CACHE_MAX_ENTRIES = 64;

function readRateLimitConfig(env = process.env) {
  const burst = Number.parseInt(env.VINYL_RATE_BURST || String(DEFAULT_RATE_BURST), 10);
  const refillMinutes = Number.parseInt(env.VINYL_REFILL_MINUTES || String(DEFAULT_REFILL_MINUTES), 10);
  const ipDailyMax = Number.parseInt(env.VINYL_IP_DAILY_MAX || String(DEFAULT_IP_DAILY_MAX), 10);
  const globalDailyMax = Number.parseInt(env.VINYL_GLOBAL_DAILY_MAX || String(DEFAULT_GLOBAL_DAILY_MAX), 10);
  return {
    burst: Number.isFinite(burst) && burst > 0 ? burst : DEFAULT_RATE_BURST,
    refillMs: (Number.isFinite(refillMinutes) && refillMinutes > 0 ? refillMinutes : DEFAULT_REFILL_MINUTES) * 60 * 1000,
    ipDailyMax: Number.isFinite(ipDailyMax) && ipDailyMax > 0 ? ipDailyMax : DEFAULT_IP_DAILY_MAX,
    globalDailyMax: Number.isFinite(globalDailyMax) && globalDailyMax > 0 ? globalDailyMax : DEFAULT_GLOBAL_DAILY_MAX,
  };
}

function utcDateKey(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function nextUtcMidnightIso(nowMs) {
  const d = new Date(nowMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0)).toISOString();
}

function secondsUntilUtcMidnight(nowMs) {
  const next = Date.parse(nextUtcMidnightIso(nowMs));
  return Math.max(1, Math.ceil((next - nowMs) / 1000));
}

function resetDailyCountersIfNeeded(state, utcDay) {
  if (state.dailyDate !== utcDay) {
    state.dailyDate = utcDay;
    state.dailyCount = 0;
  }
}

function createIpBucket(config, nowMs) {
  return {
    tokens: config.burst,
    lastRefillAt: nowMs,
    dailyCount: 0,
    dailyDate: utcDateKey(nowMs),
  };
}

function refillIpTokens(bucket, config, nowMs) {
  const elapsed = Math.max(0, nowMs - bucket.lastRefillAt);
  if (elapsed > 0) {
    bucket.tokens = Math.min(config.burst, bucket.tokens + (elapsed / config.refillMs));
    bucket.lastRefillAt = nowMs;
  }
}

function minutesUntilNextToken(bucket, config) {
  if (bucket.tokens >= 1) return 0;
  const deficit = 1 - bucket.tokens;
  return Math.max(1, Math.ceil((deficit * config.refillMs) / (60 * 1000)));
}

function buildRateLimitDenial({ reason, retryAfterSec, retryAfterMinutes, message, dailyLimitResetsAt }) {
  return {
    allowed: false,
    reason,
    retryAfterSec,
    retryAfterMinutes,
    message,
    dailyLimitResetsAt,
  };
}

function formatRateLimitMessage(denial) {
  if (!denial || denial.allowed) return '';
  if (denial.reason === 'global_daily_limit') {
    return denial.message
      || `Today's studio generation cap is reached. Try again after midnight UTC (${denial.dailyLimitResetsAt || 'next UTC day'}).`;
  }
  if (denial.reason === 'ip_daily_limit') {
    return denial.message
      || `Daily limit reached for your network. Resets at midnight UTC (${denial.dailyLimitResetsAt || 'next UTC day'}).`;
  }
  const mins = denial.retryAfterMinutes || Math.max(1, Math.ceil((denial.retryAfterSec || 60) / 60));
  return denial.message
    || `You've used your quick generations. Next slot unlocks in about ${mins} minute${mins === 1 ? '' : 's'}.`;
}

/**
 * Consumes one paid generation slot (call only for uncached Gemini requests).
 */
function tryConsumeGenerationSlot(ip, options = {}) {
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const config = options.config || readRateLimitConfig(options.env);
  const utcDay = utcDateKey(nowMs);
  const dailyLimitResetsAt = nextUtcMidnightIso(nowMs);

  resetDailyCountersIfNeeded(globalQuota, utcDay);
  if (globalQuota.dailyCount >= config.globalDailyMax) {
    const retryAfterSec = secondsUntilUtcMidnight(nowMs);
    return buildRateLimitDenial({
      reason: 'global_daily_limit',
      retryAfterSec,
      retryAfterMinutes: Math.ceil(retryAfterSec / 60),
      dailyLimitResetsAt,
      message: `Today's global 3D Vinyl generation cap (${config.globalDailyMax}/day) is reached. Try again after midnight UTC.`,
    });
  }

  const key = ip || 'unknown';
  let bucket = ipBuckets.get(key);
  if (!bucket) {
    bucket = createIpBucket(config, nowMs);
    ipBuckets.set(key, bucket);
  }
  resetDailyCountersIfNeeded(bucket, utcDay);

  if (bucket.dailyCount >= config.ipDailyMax) {
    const retryAfterSec = secondsUntilUtcMidnight(nowMs);
    return buildRateLimitDenial({
      reason: 'ip_daily_limit',
      retryAfterSec,
      retryAfterMinutes: Math.ceil(retryAfterSec / 60),
      dailyLimitResetsAt,
      message: `Daily limit for your network (${config.ipDailyMax}/day) is reached. Resets at midnight UTC.`,
    });
  }

  refillIpTokens(bucket, config, nowMs);

  if (bucket.tokens < 1) {
    const deficit = 1 - bucket.tokens;
    const retryAfterSec = Math.max(1, Math.ceil((deficit * config.refillMs) / 1000));
    const retryAfterMinutes = minutesUntilNextToken(bucket, config);
    return buildRateLimitDenial({
      reason: 'bucket_empty',
      retryAfterSec,
      retryAfterMinutes,
      message: `You've used your ${config.burst} quick generations. Next slot unlocks in about ${retryAfterMinutes} minute${retryAfterMinutes === 1 ? '' : 's'}.`,
    });
  }

  bucket.tokens -= 1;
  bucket.dailyCount += 1;
  globalQuota.dailyCount += 1;
  ipBuckets.set(key, bucket);
  return {
    allowed: true,
    reason: null,
    tokensRemaining: Math.floor(bucket.tokens),
    ipDailyRemaining: config.ipDailyMax - bucket.dailyCount,
    globalDailyRemaining: config.globalDailyMax - globalQuota.dailyCount,
  };
}

function buildVinylToyPrompt() {
  return [
    'Convert the attached flat 2D illustrated character portrait into a flagship, museum-grade photograph of a REAL limited-edition luxury designer vinyl art toy bust — never a retouched 2D illustration.',
    'Style target: highest-end Superplastic / Mighty Jaxx / KAWS / Pop Mart collector figure; commercial studio macro product photography at dead-on front-facing eye-level symmetry; 85mm lens; centered bust/waist-up.',
    'CRITICAL — ZERO 2D art on the ENTIRE sculpt (face, ears, snout, teeth, neck, clothing, every layer): no black ink outlines, comic linework, hand-drawn strokes, cel bands, or flat illustration shading. Rebuild every anatomical and costume element as precision injection-molded / rotocast vinyl geometry with crisp firm edges, sharp creases, and tight paint-mask boundaries — never soft, mushy, melty, doughy, clay-like, or plasticine.',
    'Trait fidelity (1:1): preserve every trait exactly as composed in the input — all activated editor layers, custom outfits, hats, eyewear, hands, mouth, eyes, patterns, floating comic props, overlay effects, printed clothing graphics, small accessories, colors, expression, proportions, silhouette, and the exact background hue. Do not drop, blur, simplify, invent, remove, or rename any detail.',
    'Tack-sharp deep focus: commercial studio macro at f/11 with ZERO blur and ZERO shallow depth of field; edge-to-edge critical sharpness from ear tips and hat brim through hoodie prints, teeth, snout wrinkles, and every foreground prop — nothing soft or out of focus.',
    'Flagship multi-point studio lighting: crisp overhead commercial softbox key; clean dual rim lights tracing the full silhouette (ears, hat brim, shoulders) with sculptural sheen; defined contact shadows and readable occlusion in crevices (mouth, collar, fabric folds) without muddy softness. Background: smooth subtle studio cyclorama gradient in the same hue family as the reference — never a flat solid fill.',
    'Precision collector vinyl craftsmanship: satin-matte molded vinyl with subtle tactile micro-grain; defined sculpted fur tufts; crisp paint boundaries between color blocks; zero rough or muddy imperfections.',
    'Clean prop, overlay, and print separation: any foreground props, floating objects, comic slap/action effects, swirl trails, or graphic prints on clothing must render as razor-sharp, structurally separate elements — crisp solid molded props with clean shadow separation (never fusing or melting into cheeks or skin); silkscreened/printed hoodie and shirt graphics stay sharp and legible on fabric folds.',
    'High-contrast luxury materials: mirror-gloss lacquered resin on eyewear lenses with crisp specular studio reflections (never flat dark plastic); porcelain-gloss enamel teeth preserving crisp fangs and mouth detail; rich electroplated/anodized sheen on gold, chrome, crowns, chains, studs, jewels; thick molded vinyl/fabric folds with crisp painted seams on jackets, collars, hats, and accessories.',
    'Output: one hero product photo of the vinyl toy only. No camera UI, watermarks, or typography overlays added to the scene.',
  ].join(' ');
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function cacheKeyForImage(imageBuffer) {
  return `${sha256Hex(imageBuffer)}:${PROMPT_VERSION}`;
}

function getClientIp(req) {
  const forwarded = req.headers && (req.headers['x-forwarded-for'] || req.headers['X-Forwarded-For']);
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return String(forwarded[0]).trim();
  }
  const socket = req.socket || req.connection;
  return (socket && socket.remoteAddress) || 'unknown';
}

function readCachedResult(key) {
  const hit = resultCache.get(key);
  if (!hit) return null;
  return { mimeType: hit.mimeType, imageBase64: hit.imageBase64 };
}

function writeCachedResult(key, mimeType, imageBase64) {
  if (resultCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = resultCache.keys().next().value;
    if (oldestKey) resultCache.delete(oldestKey);
  }
  resultCache.set(key, { mimeType, imageBase64, createdAt: Date.now() });
}

function parseImagePayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'invalid_body' };
  }
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
    ? body.mimeType
    : 'image/png';
  const raw = body.image;
  if (typeof raw !== 'string' || !raw.trim()) {
    return { error: 'missing_image' };
  }
  const base64 = raw.includes(',') ? raw.split(',').pop() : raw;
  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch (e) {
    return { error: 'invalid_image_encoding' };
  }
  if (!buffer.length) {
    return { error: 'empty_image' };
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { error: 'image_too_large' };
  }
  return { mimeType, buffer };
}

function extractGeminiImage(responseJson) {
  const candidates = responseJson && responseJson.candidates;
  if (!Array.isArray(candidates) || !candidates.length) {
    return { error: 'gemini_no_candidates' };
  }
  const parts = candidates[0].content && candidates[0].content.parts;
  if (!Array.isArray(parts)) {
    return { error: 'gemini_no_parts' };
  }
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data;
    if (inline && inline.data) {
      const mimeType = inline.mimeType || inline.mime_type || 'image/png';
      return { mimeType, imageBase64: inline.data };
    }
  }
  return { error: 'gemini_no_image' };
}

function buildGeminiGenerationConfig(model) {
  const generationConfig = {
    responseModalities: ['TEXT', 'IMAGE'],
  };
  if (String(model).includes('gemini-3-pro-image')) {
    generationConfig.imageConfig = {
      aspectRatio: '1:1',
      imageSize: '2K',
    };
  }
  return generationConfig;
}

async function callGeminiImageTransform({ apiKey, model, prompt, mimeType, imageBase64, signal }) {
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const payload = {
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: imageBase64 } },
      ],
    }],
    generationConfig: buildGeminiGenerationConfig(model),
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error(`gemini_invalid_json:${response.status}`);
  }

  if (!response.ok) {
    const message = (json.error && json.error.message) || text.slice(0, 200);
    const err = new Error(`gemini_http_${response.status}:${message}`);
    err.status = response.status;
    throw err;
  }

  const extracted = extractGeminiImage(json);
  if (extracted.error) {
    const err = new Error(extracted.error);
    err.status = 502;
    throw err;
  }
  return extracted;
}

function resetVinylToyStateForTests() {
  ipBuckets.clear();
  globalQuota.dailyCount = 0;
  globalQuota.dailyDate = '';
  resultCache.clear();
}

module.exports = {
  PROMPT_VERSION,
  DEFAULT_GEMINI_IMAGE_MODEL,
  DEFAULT_RATE_BURST,
  DEFAULT_REFILL_MINUTES,
  DEFAULT_IP_DAILY_MAX,
  DEFAULT_GLOBAL_DAILY_MAX,
  MAX_IMAGE_BYTES,
  readRateLimitConfig,
  buildVinylToyPrompt,
  sha256Hex,
  cacheKeyForImage,
  getClientIp,
  tryConsumeGenerationSlot,
  formatRateLimitMessage,
  readCachedResult,
  writeCachedResult,
  parseImagePayload,
  extractGeminiImage,
  buildGeminiGenerationConfig,
  callGeminiImageTransform,
  resetVinylToyStateForTests,
};