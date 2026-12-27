const crypto = require('crypto');

/** Bump when the transformation prompt changes (cache invalidation). */
const PROMPT_VERSION = 'v7.3-unshaven';
const PROMPT_VERSION_LABEL = 'v7.3 unshaven stubble';

const DEFAULT_AFA_API_BASE = 'https://afa-editor.ew.r.appspot.com';

/** BAYC / AFA Mouth traits whose name includes Bored Unshaven (see backend/app.py). */
const UNSHAVEN_MOUTH_TRAIT_VALUES = new Set([
  'Bored Unshaven',
  'Bored Unshaven Bubblegum',
  'Bored Unshaven Cigar',
  'Bored Unshaven Cigarette',
  'Bored Unshaven Dagger',
  'Bored Unshaven Kazoo',
  'Bored Unshaven Party horn',
  'Bored Unshaven Pipe',
  'Bored Unshaven Pizza',
]);

const UNSHAVEN_MOUTH_PROMPT_BOOST =
  'UNSHAVEN MOUTH LOCK: This ape has a Bored Unshaven mouth trait — render unmistakable short dark beard stubble / whisker dots and strokes on the tan/beige muzzle, upper lip, chin, and jaw exactly as in the 2D input; never a clean-shaven smooth muzzle.';

const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-3-pro-image-preview';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Legacy exports kept for tests that reference config shape. */
const DEFAULT_RATE_BURST = 3;
const DEFAULT_REFILL_MINUTES = 10;
const DEFAULT_IP_DAILY_MAX = 2;
const DEFAULT_GLOBAL_DAILY_MAX = 100;

/** @type {Map<string, { mimeType: string, imageBase64: string, createdAt: number }>} */
const memoryLookCache = new Map();
const MEMORY_CACHE_MAX = 32;

const CINEMA_CGI_PROMPT = [
  'Transform this exact 2D ape PFP into a feature-film CGI character portrait (high-end VFX cinema / Unreal Engine 5 quality).',
  'SILHOUETTE: Keep the EXACT 1:1 silhouette, head shape, ear size, muzzle shape, proportions and framing of the input image. Nothing gets bigger, rounder or puffier.',
  'IDENTITY & TRAITS: Preserve 100% of every trait, color, accessory, prop and marking visible in the input: same fur/skin color and material, same eyes or eyewear, same headwear, same mouth expression, same earring if present, same clothing with exact colors and patterns. Do not drop, fuse, recolor or invent any item. Mouth props keep their exact shape and color (a green straw stays a green straw, a cigarette stays a cigarette, a pipe stays a pipe, a cigar stays a cigar, bubblegum stays bubblegum). Any printed text or logo stays crisp and spelled exactly as in the input. Facing straight toward the camera, centered, never turned sideways.',
  'EARRINGS & ACCESSORIES LOCK: render ONLY the exact earrings visible in the 2D input — exact same count, exact same style, and exact same ear side; if no earring is visible, render zero earrings. Never mirror an earring onto the opposite ear and never invent extra studs, hoops, piercings, or jewelry.',
  'FACIAL HAIR / UNSHAVEN FIDELITY: When the input shows Bored Unshaven or any Unshaven mouth — short dark beard stubble, whisker dots, or stroke marks on the muzzle, upper lip, chin, and jaw — render them crisply in CGI on the tan/beige skin (including Unshaven mouths with cigar, cigarette, pipe, pizza, bubblegum, kazoo, dagger, party horn, etc.). NEVER airbrush, smooth away, or clean-shave the muzzle unless the 2D input has zero stubble.',
  'FUR: For furry apes, short-to-medium, tightly groomed, dense, sleek, tactile real ape fur with fine visible strands that hugs the exact contours of head, cheeks, ears and neck. ZERO puffiness, ZERO oversized tufts, no fluffy halo, no velvet or painted-on look. Natural fur depth along the edges with zero bright white rim-light outline or glowing cutout fringe.',
  'SPECIAL SKINS (same silhouette and color zones): Robot / Death Bot / cyborg: brushed and machined metal plates with panel seams and micro-scratches. Solid Gold: real brushed and polished 24k gold fur/surface with readable detail, not washed out. Trippy / DMT / Noise: the exact same multicolor pattern as hyper-detailed sleek fur. Cheetah / leopard: sleek spotted fur with the same spot pattern. Zombie: keep the green decayed skin, wounds and stitches, with subtle patchy sleek fur on the intact green areas.',
  'STRICT COLOR-ZONE LOCK: The muzzle/snout/mouth/chin and inner-ear hollows MUST keep their EXACT original color from the input (warm light beige/tan stays warm light beige/tan, also on zombie, robot, trippy and all other skins), with realistic leather-like skin pores and micro-creases. Never tint them with fur, zombie, green or surrounding colors.',
  'MATERIALS: Accessories and clothes as real physical materials: optical glass, brushed and polished metal, real gold and gemstones, sequins, felt, wool, leather, woven cotton with crisp stitched seams.',
  'BACKGROUND: Keep the EXACT background color and hue of the input as a smooth seamless studio cyclorama, with cool cinematic studio lighting: a smooth, seamless, ring-free radial studio glow behind the head (matching the input\'s exact brightness and hue, with zero visible circles, rings, or hard spotlight edges) and a clean edge vignette in that same hue. Never black, grey or another hue.',
  'LIGHT & CAMERA: Dramatic directional cinematic key light with rich cinematic contrast, deep specular detail, and subtle, natural edge separation (no bright white cutout rim outline). Razor-sharp f/11 deep focus front to back, crisp micro-detail, zero bokeh, zero blur, no plastic, clay or vinyl-toy look. Square 1:1.',
  'TOOTH COLOR RULE: preserve the exact tooth color from the 2D input. Clean bright white grin teeth stay clean bright white/ivory; never yellow, stain, darken or rot teeth on Zombie or any stylized ape unless the teeth are explicitly yellow, gold or colored in the 2D input.',
  'FUR COLOR FIDELITY RULE: keep the exact fur color, hue and brightness value from the 2D input (Cream stays cream, White stays white, Tan stays tan, Gray stays gray, Pink stays pink, Gold stays gold, Zombie stays green zombie, DMT/Trippy keeps its exact pattern). NEVER default to, shift toward or darken into brown chimpanzee fur. Realistic fur texture, never a different fur color.',
  'SUNGLASSES & EYES FIDELITY RULE: if the 2D ape wears dark or opaque sunglasses, keep the lenses dark/opaque or heavily tinted exactly like the input so no wide-open eyes show through. NEVER invent wide-open, round or staring eyes behind glasses. Whenever eyes are visible (or faintly visible behind tinted lenses), match the exact sleepy, half-lidded Bored Ape eyelid droop, eye color and gaze direction of the 2D input (bloodshot stays bloodshot, heart stays heart, bored stays heavy-lidded bored).',
].join(' ');

function readRateLimitConfig(env = process.env) {
  const parsed = Number.parseInt(env.CGI_USER_DAILY_MAX || '2', 10);
  const ipDailyMax = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_IP_DAILY_MAX;
  return {
    burst: DEFAULT_RATE_BURST,
    refillMs: DEFAULT_REFILL_MINUTES * 60 * 1000,
    ipDailyMax,
    globalDailyMax: DEFAULT_GLOBAL_DAILY_MAX,
  };
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function normalizeOverlayList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(',').map((v) => v.trim()).filter(Boolean);
  }
  return [];
}

function sortedOverlaysString(overlays) {
  const list = normalizeOverlayList(overlays);
  return [...list].sort().join(',');
}

function buildLookCacheKey(apeId, overlays) {
  const sorted = sortedOverlaysString(overlays);
  return sha256Hex(`${PROMPT_VERSION}:${String(apeId)}:${sorted}`);
}

function isUnshavenMouthTrait(mouthTrait) {
  if (mouthTrait == null || mouthTrait === '') return false;
  const label = String(mouthTrait).trim();
  if (UNSHAVEN_MOUTH_TRAIT_VALUES.has(label)) return true;
  return /\bunshaven\b/i.test(label);
}

async function fetchMouthTraitForToken(apeId, options = {}) {
  const id = apeId != null ? String(apeId).trim() : '';
  if (!id) return null;
  const base = (options.apiBase || process.env.AFA_API_URL || DEFAULT_AFA_API_BASE).replace(/\/$/, '');
  const url = `${base}/api/get-mouth-trait?tokenId=${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: options.signal,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const mouth = data && data.mouth;
  return mouth != null && String(mouth).trim() ? String(mouth).trim() : null;
}

/** @deprecated image-hash cache; prefer buildLookCacheKey for durable blob cache */
function cacheKeyForImage(imageBuffer) {
  return `${sha256Hex(imageBuffer)}:${PROMPT_VERSION}`;
}

function buildVinylToyPrompt(options = {}) {
  const mouthTrait = options.mouthTrait != null ? String(options.mouthTrait).trim() : '';
  if (isUnshavenMouthTrait(mouthTrait)) {
    return `${CINEMA_CGI_PROMPT} ${UNSHAVEN_MOUTH_PROMPT_BOOST}`;
  }
  return CINEMA_CGI_PROMPT;
}

function getClientIp(req) {
  const headers = req.headers || {};
  const forwarded = headers['x-forwarded-for'] || headers['X-Forwarded-For'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return String(forwarded[0]).trim();
  }
  const realIp = headers['x-real-ip'] || headers['X-Real-IP'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  if (Array.isArray(realIp) && realIp[0]) {
    return String(realIp[0]).trim();
  }
  const socket = req.socket || req.connection;
  return (socket && socket.remoteAddress) || 'unknown';
}

function readMemoryLookCache(key) {
  const hit = memoryLookCache.get(key);
  if (!hit) return null;
  return { mimeType: hit.mimeType, imageBase64: hit.imageBase64 };
}

function writeMemoryLookCache(key, mimeType, imageBase64) {
  if (memoryLookCache.size >= MEMORY_CACHE_MAX) {
    const oldestKey = memoryLookCache.keys().next().value;
    if (oldestKey) memoryLookCache.delete(oldestKey);
  }
  memoryLookCache.set(key, { mimeType, imageBase64, createdAt: Date.now() });
}

/** @deprecated use readMemoryLookCache */
function readCachedResult(key) {
  return readMemoryLookCache(key);
}

/** @deprecated use writeMemoryLookCache */
function writeCachedResult(key, mimeType, imageBase64) {
  writeMemoryLookCache(key, mimeType, imageBase64);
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
  const apeId = body.apeId != null ? String(body.apeId).trim() : '';
  if (!apeId) {
    return { error: 'missing_ape_id' };
  }
  const overlays = normalizeOverlayList(body.overlays);
  const lookKey = buildLookCacheKey(apeId, overlays);
  const mouthTraitRaw = body.mouthTrait != null ? String(body.mouthTrait).trim() : '';
  const mouthTrait = mouthTraitRaw || undefined;
  return { mimeType, buffer, apeId, overlays, lookKey, mouthTrait };
}

const GEMINI_HARD_BLOCK_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'LANGUAGE',
]);

const RETRYABLE_GEMINI_HTTP_STATUSES = new Set([500, 502, 503, 504]);
const RETRYABLE_GEMINI_EXTRACT_ERRORS = new Set([
  'gemini_no_candidates',
  'gemini_no_parts',
  'gemini_no_image',
]);

const DEFAULT_GEMINI_MAX_ATTEMPTS = 3;
const DEFAULT_GEMINI_RETRY_BACKOFF_MS = [800, 1200];
/** Stay under Vercel `maxDuration` (60s) with room for quota + response serialization. */
const DEFAULT_GEMINI_DEADLINE_MS = 52000;

function getGeminiDiagnostics(responseJson) {
  if (!responseJson || typeof responseJson !== 'object') {
    return {
      finishReason: undefined,
      blockReason: undefined,
      candidateCount: 0,
    };
  }
  const candidates = responseJson.candidates;
  const first = Array.isArray(candidates) && candidates.length ? candidates[0] : null;
  const promptFeedback = responseJson.promptFeedback || responseJson.prompt_feedback;
  return {
    finishReason: first && (first.finishReason || first.finish_reason),
    blockReason: promptFeedback && (promptFeedback.blockReason || promptFeedback.block_reason),
    candidateCount: Array.isArray(candidates) ? candidates.length : 0,
  };
}

function isHardBlockedGeminiResponse(responseJson) {
  const { finishReason, blockReason } = getGeminiDiagnostics(responseJson);
  if (blockReason) return true;
  if (finishReason && GEMINI_HARD_BLOCK_FINISH_REASONS.has(String(finishReason))) return true;
  return false;
}

function isRetryableGeminiHttpStatus(status) {
  return RETRYABLE_GEMINI_HTTP_STATUSES.has(Number(status));
}

function isRetryableGeminiError(err, responseJson) {
  if (!err) return false;
  if (err.name === 'AbortError') return false;
  if (responseJson && isHardBlockedGeminiResponse(responseJson)) return false;
  const status = Number(err.status);
  if (Number.isFinite(status)) {
    if (status === 429) return false;
    if (isRetryableGeminiHttpStatus(status)) return true;
    return false;
  }
  const msg = String(err.message || '');
  if (RETRYABLE_GEMINI_EXTRACT_ERRORS.has(msg)) return true;
  if (msg.startsWith('gemini_invalid_json:')) {
    const code = Number(msg.split(':')[1]);
    if (isRetryableGeminiHttpStatus(code)) return true;
  }
  if (msg === 'fetch failed') return true;
  if (err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') return true;
  return false;
}

function sleepMs(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        reject(abortErr);
      }, { once: true });
    }
  });
}

function linkedAbortSignal(outerSignal, attemptMs) {
  const controller = new AbortController();
  let timer;
  const onAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onAbort, { once: true });
    }
  }
  if (attemptMs > 0) {
    timer = setTimeout(() => controller.abort(), attemptMs);
  }
  const cleanup = () => {
    if (timer) clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', onAbort);
  };
  controller.signal.addEventListener('abort', cleanup, { once: true });
  return controller.signal;
}

function extractGeminiImage(responseJson) {
  const candidates = responseJson && responseJson.candidates;
  if (!Array.isArray(candidates) || !candidates.length) {
    return { error: 'gemini_no_candidates', diagnostics: getGeminiDiagnostics(responseJson) };
  }
  const parts = candidates[0].content && candidates[0].content.parts;
  if (!Array.isArray(parts)) {
    return { error: 'gemini_no_parts', diagnostics: getGeminiDiagnostics(responseJson) };
  }
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data;
    if (inline && inline.data) {
      const mimeType = inline.mimeType || inline.mime_type || 'image/png';
      return { mimeType, imageBase64: inline.data };
    }
  }
  return { error: 'gemini_no_image', diagnostics: getGeminiDiagnostics(responseJson) };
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

async function callGeminiImageTransform({
  apiKey,
  model,
  prompt,
  mimeType,
  imageBase64,
  signal,
  attempt = 1,
}) {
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

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    err.attempt = attempt;
    err.elapsedMs = Date.now() - startedAt;
    throw err;
  }

  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    const err = new Error(`gemini_invalid_json:${response.status}`);
    err.status = response.status;
    err.attempt = attempt;
    err.elapsedMs = Date.now() - startedAt;
    err.geminiResponse = null;
    throw err;
  }

  const diagnostics = getGeminiDiagnostics(json);

  if (!response.ok) {
    const message = (json.error && json.error.message) || text.slice(0, 200);
    const err = new Error(`gemini_http_${response.status}:${message}`);
    err.status = response.status;
    err.attempt = attempt;
    err.elapsedMs = Date.now() - startedAt;
    err.geminiResponse = json;
    err.diagnostics = diagnostics;
    throw err;
  }

  const extracted = extractGeminiImage(json);
  if (extracted.error) {
    const err = new Error(extracted.error);
    err.status = 502;
    err.attempt = attempt;
    err.elapsedMs = Date.now() - startedAt;
    err.geminiResponse = json;
    err.diagnostics = extracted.diagnostics || diagnostics;
    throw err;
  }
  return { ...extracted, attempt, elapsedMs: Date.now() - startedAt };
}

async function callGeminiImageTransformWithRetry(options) {
  const {
    maxAttempts = DEFAULT_GEMINI_MAX_ATTEMPTS,
    backoffMs = DEFAULT_GEMINI_RETRY_BACKOFF_MS,
    deadlineMs = DEFAULT_GEMINI_DEADLINE_MS,
    signal,
    ...callParams
  } = options;

  const startedAt = Date.now();
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const elapsed = Date.now() - startedAt;
    const remaining = deadlineMs - elapsed;
    if (remaining <= 500) break;

    const attemptSignal = linkedAbortSignal(signal, remaining);
    try {
      return await callGeminiImageTransform({
        ...callParams,
        signal: attemptSignal,
        attempt,
      });
    } catch (err) {
      lastError = err;
      const responseJson = err && err.geminiResponse;
      const retryable = isRetryableGeminiError(err, responseJson);
      const diagnostics = (err && err.diagnostics) || getGeminiDiagnostics(responseJson);
      console.warn('gemini_image_transform_attempt_failed', {
        attempt,
        maxAttempts,
        elapsedMs: Date.now() - startedAt,
        retryable,
        message: err && err.message,
        status: err && err.status,
        finishReason: diagnostics.finishReason,
        blockReason: diagnostics.blockReason,
      });
      if (!retryable || attempt >= maxAttempts) {
        err.totalElapsedMs = Date.now() - startedAt;
        err.attempts = attempt;
        throw err;
      }
      const pause = backoffMs[attempt - 1] != null ? backoffMs[attempt - 1] : 1000;
      if (Date.now() - startedAt + pause >= deadlineMs) {
        err.totalElapsedMs = Date.now() - startedAt;
        err.attempts = attempt;
        throw err;
      }
      await sleepMs(pause, signal);
    }
  }

  if (lastError) {
    lastError.totalElapsedMs = Date.now() - startedAt;
    throw lastError;
  }
  const err = new Error('gemini_retry_budget_exhausted');
  err.status = 504;
  throw err;
}

function formatRateLimitMessage(denial) {
  if (!denial || denial.allowed !== false) return '';
  if (denial.message) return denial.message;
  if (denial.reason === 'render_global_daily_limit') {
    return denial.message
      || 'Daily 3D render pool is full for today — cached renders are still free, fresh renders reset tomorrow!';
  }
  if (denial.reason === 'user_daily_limit') {
    const reset = denial.resetAt ? ` Resets ${denial.resetAt} (midnight UTC).` : ' Resets at midnight UTC.';
    return `Daily Cinema CGI render limit reached.${reset}`;
  }
  return 'Generation limit reached. Please try again later.';
}

/**
 * @deprecated use cgiQuota.tryConsumeUserQuota — sync helper for legacy tests only.
 */
function tryConsumeGenerationSlot(ip, options = {}) {
  const { buildVisitorKey, readDailyLimit, nextUtcMidnightIso, secondsUntilUtcMidnight } = require('./cgiQuota');
  const visitorKey = buildVisitorKey(`legacy-test:${ip}`, ip);
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const config = options.config || readRateLimitConfig(options.env);
  const limit = config.ipDailyMax != null ? config.ipDailyMax : readDailyLimit(options.env);
  const memoryStore = options._testMemoryStore || (tryConsumeGenerationSlot._memoryStore = tryConsumeGenerationSlot._memoryStore || new Map());
  const utcDay = new Date(nowMs).toISOString().slice(0, 10);
  const key = `${visitorKey}:${utcDay}`;
  const used = memoryStore.get(key) || 0;
  if (used >= limit) {
    return {
      allowed: false,
      reason: 'user_daily_limit',
      retryAfterSec: secondsUntilUtcMidnight(nowMs),
      resetAt: nextUtcMidnightIso(nowMs),
      limit,
      used,
      remaining: 0,
    };
  }
  memoryStore.set(key, used + 1);
  return {
    allowed: true,
    limit,
    used: used + 1,
    remaining: Math.max(0, limit - used - 1),
    resetAt: nextUtcMidnightIso(nowMs),
  };
}

function resetVinylToyStateForTests() {
  memoryLookCache.clear();
  if (tryConsumeGenerationSlot._memoryStore) {
    tryConsumeGenerationSlot._memoryStore.clear();
  }
  try {
    const { resetQuotaStateForTests } = require('./cgiQuota');
    resetQuotaStateForTests();
  } catch (e) {
    // ignore
  }
}

module.exports = {
  PROMPT_VERSION,
  PROMPT_VERSION_LABEL,
  UNSHAVEN_MOUTH_TRAIT_VALUES,
  UNSHAVEN_MOUTH_PROMPT_BOOST,
  isUnshavenMouthTrait,
  fetchMouthTraitForToken,
  CINEMA_CGI_PROMPT,
  DEFAULT_GEMINI_IMAGE_MODEL,
  DEFAULT_RATE_BURST,
  DEFAULT_REFILL_MINUTES,
  DEFAULT_IP_DAILY_MAX,
  DEFAULT_GLOBAL_DAILY_MAX,
  MAX_IMAGE_BYTES,
  readRateLimitConfig,
  buildVinylToyPrompt,
  sha256Hex,
  buildLookCacheKey,
  sortedOverlaysString,
  normalizeOverlayList,
  cacheKeyForImage,
  getClientIp,
  tryConsumeGenerationSlot,
  formatRateLimitMessage,
  readCachedResult,
  writeCachedResult,
  readMemoryLookCache,
  writeMemoryLookCache,
  parseImagePayload,
  extractGeminiImage,
  buildGeminiGenerationConfig,
  callGeminiImageTransform,
  callGeminiImageTransformWithRetry,
  getGeminiDiagnostics,
  isHardBlockedGeminiResponse,
  isRetryableGeminiError,
  DEFAULT_GEMINI_MAX_ATTEMPTS,
  DEFAULT_GEMINI_RETRY_BACKOFF_MS,
  DEFAULT_GEMINI_DEADLINE_MS,
  resetVinylToyStateForTests,
};