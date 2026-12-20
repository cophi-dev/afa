const crypto = require('crypto');

/** Bump when the transformation prompt changes (cache invalidation). */
const PROMPT_VERSION = 'v1';

const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 12;

/** @type {Map<string, { count: number, resetAt: number }>} */
const rateLimitBuckets = new Map();

/** @type {Map<string, { mimeType: string, imageBase64: string, createdAt: number }>} */
const resultCache = new Map();
const CACHE_MAX_ENTRIES = 64;

function buildVinylToyPrompt() {
  return [
    'Transform the attached reference image into a single hero product photograph of a limited-edition collector designer vinyl art toy bust portrait.',
    'Style reference: museum-grade Superplastic, Kidrobot, Pop Mart vinyl designer toys.',
    'Camera: dead-on front-facing eye-level, 85mm studio macro product photography, centered subject, shallow depth of field.',
    'Faithfulness: 100% faithful to every trait, accessory, color, silhouette, expression, and solid background color of the reference 2D ape. Do not invent, remove, or rename traits.',
    'Materials: matte-satin soft-touch vinyl skin with chunky sculpted fur tufts and grooves; crisp painted color boundaries on the figure.',
    'Accents: glossy lacquered resin on lenses, metal, gold, teeth, and similar highlights.',
    'Lighting: softbox studio key light plus clean rim light separating the figure from the background.',
    'Output: one photoreal vinyl art toy figure only. No text, labels, watermarks, logos, hands, pedestals, or extra props.',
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

function checkRateLimit(ip) {
  const now = Date.now();
  const key = ip || 'unknown';
  let bucket = rateLimitBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitBuckets.set(key, bucket);
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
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

async function callGeminiImageTransform({ apiKey, model, prompt, mimeType, imageBase64, signal }) {
  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const payload = {
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: imageBase64 } },
      ],
    }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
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
  rateLimitBuckets.clear();
  resultCache.clear();
}

module.exports = {
  PROMPT_VERSION,
  DEFAULT_GEMINI_IMAGE_MODEL,
  MAX_IMAGE_BYTES,
  buildVinylToyPrompt,
  sha256Hex,
  cacheKeyForImage,
  getClientIp,
  checkRateLimit,
  readCachedResult,
  writeCachedResult,
  parseImagePayload,
  extractGeminiImage,
  callGeminiImageTransform,
  resetVinylToyStateForTests,
};