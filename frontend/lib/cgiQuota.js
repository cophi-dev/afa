const crypto = require('crypto');

const COOKIE_NAME = 'afa_cgi_vid';
const DEFAULT_DAILY_LIMIT = 2;
const DEFAULT_VIP_DAILY_LIMIT = 10;
const DEFAULT_GLOBAL_RENDER_DAILY_LIMIT = 150;
const IPV4_MAPPED_IPV6_PREFIX = '::ffff:';
const COOKIE_MAX_AGE_SEC = 400 * 24 * 60 * 60;

/** @type {Map<string, { count: number, dailyDate: string }>} */
const memoryQuota = new Map();

/** @type {Map<string, number>} */
const memoryGlobalQuota = new Map();

function utcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function nextUtcMidnightIso(nowMs = Date.now()) {
  const d = new Date(nowMs);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0)).toISOString();
}

function secondsUntilUtcMidnight(nowMs = Date.now()) {
  const next = Date.parse(nextUtcMidnightIso(nowMs));
  return Math.max(1, Math.ceil((next - nowMs) / 1000));
}

function readDailyLimit(env = process.env) {
  const parsed = Number.parseInt(env.CGI_USER_DAILY_MAX || String(DEFAULT_DAILY_LIMIT), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_LIMIT;
}

function normalizeIp(ip) {
  if (ip == null) return '';
  const trimmed = String(ip).trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith(IPV4_MAPPED_IPV6_PREFIX)) {
    return trimmed.slice(IPV4_MAPPED_IPV6_PREFIX.length).trim();
  }
  return trimmed;
}

function parseVipIps(env = process.env) {
  const raw = env.CGI_VIP_IPS;
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => normalizeIp(entry))
    .filter(Boolean);
}

function readVipDailyLimit(env = process.env) {
  const parsed = Number.parseInt(env.CGI_VIP_DAILY_MAX || String(DEFAULT_VIP_DAILY_LIMIT), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_VIP_DAILY_LIMIT;
}

function isVipIp(ip, env = process.env) {
  const normalized = normalizeIp(ip);
  if (!normalized) return false;
  const needle = normalized.toLowerCase();
  return parseVipIps(env).some((vip) => vip.toLowerCase() === needle);
}

function readDailyLimitForIp(ip, env = process.env) {
  return isVipIp(ip, env) ? readVipDailyLimit(env) : readDailyLimit(env);
}

function readGlobalRenderDailyLimit(env = process.env) {
  const parsed = Number.parseInt(env.RENDER_GLOBAL_DAILY_LIMIT || String(DEFAULT_GLOBAL_RENDER_DAILY_LIMIT), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_GLOBAL_RENDER_DAILY_LIMIT;
}

const GLOBAL_QUOTA_KEY_SUFFIX = 'global:new-renders';

function quotaHmacSecret(env = process.env) {
  const dedicated = env.CGI_QUOTA_HMAC_SECRET && env.CGI_QUOTA_HMAC_SECRET.trim();
  if (dedicated) return dedicated;
  const fallback = env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim();
  if (fallback) return fallback;
  return 'afa-cgi-dev-only-secret';
}

function signVisitorId(visitorId, secret) {
  return crypto.createHmac('sha256', secret).update(visitorId).digest('hex').slice(0, 32);
}

function parseVisitorCookie(cookieHeader, secret) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${COOKIE_NAME}=`)) continue;
    const raw = decodeURIComponent(trimmed.slice(COOKIE_NAME.length + 1));
    const dot = raw.lastIndexOf('.');
    if (dot <= 0) return null;
    const id = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    if (!id || !sig) return null;
    const expected = signVisitorId(id, secret);
    try {
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    } catch (e) {
      return null;
    }
    return id;
  }
  return null;
}

function createVisitorCookieValue(secret) {
  const visitorId = crypto.randomBytes(16).toString('hex');
  const sig = signVisitorId(visitorId, secret);
  return { visitorId, cookieValue: `${visitorId}.${sig}` };
}

function buildVisitorKey(visitorId, ip) {
  const ipHash = crypto.createHash('sha256').update(String(ip || 'unknown')).digest('hex').slice(0, 16);
  return crypto.createHash('sha256').update(`${visitorId}:${ipHash}`).digest('hex');
}

function memoryQuotaKey(visitorKey, utcDay) {
  return `${visitorKey}:${utcDay}`;
}

async function readKvCount(kv, key) {
  const val = await kv.get(key);
  if (val == null) return 0;
  const n = Number.parseInt(String(val), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

async function getQuotaBackend(env = process.env) {
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) {
    try {
      const { kv } = require('@vercel/kv');
      return { type: 'kv', kv };
    } catch (e) {
      console.warn('cgi quota: @vercel/kv unavailable', e.message);
    }
  }
  if (env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { head, put } = require('@vercel/blob');
      return { type: 'blob', head, put };
    } catch (e) {
      console.warn('cgi quota: @vercel/blob unavailable for quota fallback', e.message);
    }
  }
  return { type: 'memory' };
}

async function readCounter(utcDay, counterKey, backend) {
  if (backend.type === 'kv') {
    return readKvCount(backend.kv, `cgi:quota:${utcDay}:${counterKey}`);
  }
  if (backend.type === 'blob') {
    const path = `cgi-quota/${utcDay}/${counterKey}.json`;
    try {
      const meta = await backend.head(path);
      if (!meta || !meta.url) return 0;
      const res = await fetch(meta.url);
      if (!res.ok) return 0;
      const json = await res.json();
      return Number.isFinite(json.count) ? json.count : 0;
    } catch (e) {
      return 0;
    }
  }
  if (counterKey === GLOBAL_QUOTA_KEY_SUFFIX) {
    return memoryGlobalQuota.get(utcDay) || 0;
  }
  const hit = memoryQuota.get(`${counterKey}:${utcDay}`);
  return hit ? hit.count : 0;
}

async function writeCounter(utcDay, counterKey, count, backend) {
  const ttlSec = secondsUntilUtcMidnight();
  if (backend.type === 'kv') {
    await backend.kv.set(`cgi:quota:${utcDay}:${counterKey}`, String(count), { ex: ttlSec + 60 });
    return;
  }
  if (backend.type === 'blob') {
    const path = `cgi-quota/${utcDay}/${counterKey}.json`;
    await backend.put(path, JSON.stringify({ count, counterKey, utcDay, updatedAt: new Date().toISOString() }), {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  if (counterKey === GLOBAL_QUOTA_KEY_SUFFIX) {
    memoryGlobalQuota.set(utcDay, count);
    return;
  }
  memoryQuota.set(`${counterKey}:${utcDay}`, { count, dailyDate: utcDay });
}

async function readUsedCount(visitorKey, utcDay, backend) {
  return readCounter(utcDay, visitorKey, backend);
}

async function writeUsedCount(visitorKey, utcDay, count, backend, env) {
  await writeCounter(utcDay, visitorKey, count, backend);
}

function buildQuotaSnapshot(used, limit, nowMs) {
  const remaining = Math.max(0, limit - used);
  return {
    limit,
    used,
    remaining,
    resetAt: nextUtcMidnightIso(nowMs),
    retryAfterSec: remaining > 0 ? 0 : secondsUntilUtcMidnight(nowMs),
  };
}

async function getUserQuotaState(visitorKey, options = {}) {
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const env = options.env || process.env;
  const limit = options.limit != null
    ? options.limit
    : (options.ip != null ? readDailyLimitForIp(options.ip, env) : readDailyLimit(env));
  const utcDay = utcDateKey(nowMs);
  const backend = options.backend || await getQuotaBackend(env);
  const used = await readUsedCount(visitorKey, utcDay, backend, env);
  return {
    ...buildQuotaSnapshot(used, limit, nowMs),
    backend,
    utcDay,
    visitorKey,
  };
}

async function getGlobalRenderQuotaState(options = {}) {
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const env = options.env || process.env;
  const limit = options.limit != null ? options.limit : readGlobalRenderDailyLimit(env);
  const utcDay = utcDateKey(nowMs);
  const backend = options.backend || await getQuotaBackend(env);
  const used = await readCounter(utcDay, GLOBAL_QUOTA_KEY_SUFFIX, backend);
  return {
    ...buildQuotaSnapshot(used, limit, nowMs),
    backend,
    utcDay,
  };
}

async function tryConsumeGlobalRenderQuota(options = {}) {
  const state = await getGlobalRenderQuotaState(options);
  if (state.remaining <= 0) {
    return {
      allowed: false,
      reason: 'render_global_daily_limit',
      message: 'Daily 3D render pool is full for today — cached renders are still free, fresh renders reset tomorrow!',
      ...buildQuotaSnapshot(state.used, state.limit, options.nowMs != null ? options.nowMs : Date.now()),
    };
  }
  const nextCount = state.used + 1;
  await writeCounter(state.utcDay, GLOBAL_QUOTA_KEY_SUFFIX, nextCount, state.backend);
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  return {
    allowed: true,
    reason: null,
    ...buildQuotaSnapshot(nextCount, state.limit, nowMs),
  };
}

async function tryConsumeUserQuota(visitorKey, options = {}) {
  const state = await getUserQuotaState(visitorKey, options);
  if (state.remaining <= 0) {
    return {
      allowed: false,
      reason: 'user_daily_limit',
      message: `You've used your ${state.limit} free Cinema CGI renders for today. Resets at midnight UTC.`,
      ...buildQuotaSnapshot(state.used, state.limit, options.nowMs != null ? options.nowMs : Date.now()),
    };
  }
  const nextCount = state.used + 1;
  await writeUsedCount(visitorKey, state.utcDay, nextCount, state.backend, options.env || process.env);
  const limit = state.limit;
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  return {
    allowed: true,
    reason: null,
    ...buildQuotaSnapshot(nextCount, limit, nowMs),
  };
}

function appendVisitorCookie(res, cookieValue) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(cookieValue)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_SEC}${secure}`,
  );
}

function resetQuotaStateForTests() {
  memoryQuota.clear();
  memoryGlobalQuota.clear();
}

module.exports = {
  COOKIE_NAME,
  DEFAULT_DAILY_LIMIT,
  DEFAULT_VIP_DAILY_LIMIT,
  DEFAULT_GLOBAL_RENDER_DAILY_LIMIT,
  normalizeIp,
  parseVipIps,
  isVipIp,
  readVipDailyLimit,
  readDailyLimitForIp,
  readDailyLimit,
  readGlobalRenderDailyLimit,
  getGlobalRenderQuotaState,
  tryConsumeGlobalRenderQuota,
  parseVisitorCookie,
  createVisitorCookieValue,
  buildVisitorKey,
  quotaHmacSecret,
  getUserQuotaState,
  tryConsumeUserQuota,
  appendVisitorCookie,
  nextUtcMidnightIso,
  secondsUntilUtcMidnight,
  resetQuotaStateForTests,
};