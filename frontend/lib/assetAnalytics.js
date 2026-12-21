const VALID_TYPES = new Set(['asset_click', 'render_3d']);
const VALID_CATEGORIES = new Set([
  'outfit', 'mouth', 'hat', 'eyes', 'hand', 'extra', 'club', 'apefest',
]);

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

/** @type {Map<string, object>} */
const memoryAggregates = new Map();

function monthKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 7);
}

function emptyAggregate() {
  return {
    totalClicks: 0,
    totalRenders3d: 0,
    clicks: {},
    renders3d: {},
  };
}

async function readKvCount(kv, key) {
  const val = await kv.get(key);
  if (val == null) return 0;
  const n = Number.parseInt(String(val), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

async function getAnalyticsBackend(env = process.env) {
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) {
    try {
      const { kv } = require('@vercel/kv');
      return { type: 'kv', kv };
    } catch (e) {
      console.warn('asset analytics: @vercel/kv unavailable', e.message);
    }
  }
  if (env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { head, put } = require('@vercel/blob');
      return { type: 'blob', head, put };
    } catch (e) {
      console.warn('asset analytics: @vercel/blob unavailable', e.message);
    }
  }
  return { type: 'memory' };
}

function blobPathForPeriod(period) {
  return `asset-analytics/${period}.json`;
}

function memoryKey(period) {
  return period;
}

async function readAggregate(period, backend) {
  if (backend.type === 'kv') {
    const clicksHash = await backend.kv.hgetall(`asset:stats:${period}:clicks`);
    const rendersHash = await backend.kv.hgetall(`asset:stats:${period}:renders3d`);
    const totalClicks = await readKvCount(backend.kv, `asset:stats:${period}:totalClicks`);
    const totalRenders3d = await readKvCount(backend.kv, `asset:stats:${period}:totalRenders3d`);
    const agg = emptyAggregate();
    agg.totalClicks = totalClicks;
    agg.totalRenders3d = totalRenders3d;
    agg.clicks = hashToNested(clicksHash);
    agg.renders3d = hashToNested(rendersHash);
    return agg;
  }
  if (backend.type === 'blob') {
    const path = blobPathForPeriod(period);
    try {
      const meta = await backend.head(path);
      if (!meta || !meta.url) return emptyAggregate();
      const res = await fetch(meta.url);
      if (!res.ok) return emptyAggregate();
      const json = await res.json();
      return normalizeAggregate(json);
    } catch (e) {
      return emptyAggregate();
    }
  }
  const hit = memoryAggregates.get(memoryKey(period));
  return hit ? normalizeAggregate(hit) : emptyAggregate();
}

function hashToNested(hash) {
  const out = {};
  if (!hash || typeof hash !== 'object') return out;
  for (const [field, raw] of Object.entries(hash)) {
    const count = Number(raw);
    if (!Number.isFinite(count) || count < 0) continue;
    const sep = field.indexOf(':');
    if (sep <= 0) continue;
    const category = field.slice(0, sep);
    const asset = field.slice(sep + 1);
    if (!out[category]) out[category] = {};
    out[category][asset] = count;
  }
  return out;
}

function normalizeAggregate(json) {
  const base = emptyAggregate();
  if (!json || typeof json !== 'object') return base;
  base.totalClicks = Number.isFinite(json.totalClicks) ? Math.max(0, json.totalClicks) : 0;
  base.totalRenders3d = Number.isFinite(json.totalRenders3d) ? Math.max(0, json.totalRenders3d) : 0;
  base.clicks = json.clicks && typeof json.clicks === 'object' ? json.clicks : {};
  base.renders3d = json.renders3d && typeof json.renders3d === 'object' ? json.renders3d : {};
  return base;
}

async function writeAggregate(period, agg, backend) {
  if (backend.type === 'kv') {
    return;
  }
  if (backend.type === 'blob') {
    const path = blobPathForPeriod(period);
    await backend.put(path, JSON.stringify({
      ...agg,
      period,
      updatedAt: new Date().toISOString(),
    }), {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  memoryAggregates.set(memoryKey(period), { ...agg });
}

function nestedInc(nested, category, asset, delta = 1) {
  if (!nested[category]) nested[category] = {};
  const prev = Number(nested[category][asset]) || 0;
  nested[category][asset] = prev + delta;
}

function fieldKey(category, asset) {
  return `${category}:${asset}`;
}

async function incrementEvent({ type, category, asset }, options = {}) {
  const env = options.env || process.env;
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const backend = options.backend || await getAnalyticsBackend(env);

  if (!VALID_TYPES.has(type) || !VALID_CATEGORIES.has(category) || !SLUG_RE.test(asset)) {
    return { ok: false, reason: 'invalid_fields' };
  }

  const periods = ['all', monthKey(nowMs)];

  for (const period of periods) {
    if (backend.type === 'kv') {
      const hashKey = type === 'asset_click' ? `asset:stats:${period}:clicks` : `asset:stats:${period}:renders3d`;
      const totalKey = type === 'asset_click'
        ? `asset:stats:${period}:totalClicks`
        : `asset:stats:${period}:totalRenders3d`;
      await backend.kv.hincrby(hashKey, fieldKey(category, asset), 1);
      await backend.kv.incr(totalKey);
      continue;
    }

    const agg = await readAggregate(period, backend);
    if (type === 'asset_click') {
      agg.totalClicks += 1;
      nestedInc(agg.clicks, category, asset, 1);
    } else {
      agg.totalRenders3d += 1;
      nestedInc(agg.renders3d, category, asset, 1);
    }
    await writeAggregate(period, agg, backend);
  }

  return { ok: true, backend: backend.type };
}

function rankNested(nested, limit = 50) {
  const flat = [];
  if (!nested || typeof nested !== 'object') return flat;
  for (const [category, assets] of Object.entries(nested)) {
    if (!assets || typeof assets !== 'object') continue;
    for (const [asset, count] of Object.entries(assets)) {
      const n = Number(count);
      if (Number.isFinite(n) && n > 0) flat.push({ category, asset, count: n });
    }
  }
  flat.sort((a, b) => b.count - a.count || a.category.localeCompare(b.category) || a.asset.localeCompare(b.asset));
  return flat.slice(0, limit);
}

function rankByCategory(nested, limitPerCategory = 25) {
  const byCategory = {};
  if (!nested || typeof nested !== 'object') return byCategory;
  for (const [category, assets] of Object.entries(nested)) {
    if (!assets || typeof assets !== 'object') continue;
    const rows = Object.entries(assets)
      .map(([asset, count]) => ({ category, asset, count: Number(count) || 0 }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count || a.asset.localeCompare(b.asset))
      .slice(0, limitPerCategory);
    if (rows.length) byCategory[category] = rows;
  }
  return byCategory;
}

async function readStats(options = {}) {
  const env = options.env || process.env;
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  let period = monthKey(nowMs);
  if (options.month === 'all') period = 'all';
  else if (options.month) period = String(options.month);
  const backend = options.backend || await getAnalyticsBackend(env);
  const agg = await readAggregate(period, backend);

  return {
    month: period,
    storage: backend.type,
    totalClicks: agg.totalClicks,
    totalRenders3d: agg.totalRenders3d,
    topClicks: {
      overall: rankNested(agg.clicks),
      byCategory: rankByCategory(agg.clicks),
    },
    topRenders3d: {
      overall: rankNested(agg.renders3d),
      byCategory: rankByCategory(agg.renders3d),
    },
  };
}

function resetAssetAnalyticsForTests() {
  memoryAggregates.clear();
}

module.exports = {
  VALID_TYPES,
  VALID_CATEGORIES,
  monthKey,
  getAnalyticsBackend,
  incrementEvent,
  readStats,
  resetAssetAnalyticsForTests,
  lookFromOrderedOverlays,
};

/** overlays[] order matches overlaysFromLook in vinylToyClient */
const OVERLAY_CATEGORY_ORDER = ['hand', 'outfit', 'extra', 'mouth', 'hat', 'eyes', 'club'];

const LOOK_SETTERS = {
  hand: 'hand',
  outfit: 'outfit',
  extra: 'extra',
  mouth: 'mouth',
  hat: 'hat',
  eyes: 'eyes',
  club: 'club',
};

function lookFromOrderedOverlays(overlays) {
  const list = Array.isArray(overlays) ? overlays.map((v) => String(v).trim()).filter(Boolean) : [];
  const look = {};
  for (let i = 0; i < OVERLAY_CATEGORY_ORDER.length && i < list.length; i += 1) {
    const cat = OVERLAY_CATEGORY_ORDER[i];
    look[LOOK_SETTERS[cat]] = list[i];
  }
  return look;
}