const { incrementEvent, VALID_TYPES, VALID_CATEGORIES } = require('../lib/assetAnalytics');

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const chunks = [];
  if (req.body && Buffer.isBuffer(req.body)) {
    chunks.push(req.body);
  } else {
    await new Promise((resolve, reject) => {
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', resolve);
      req.on('error', reject);
    });
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function sanitizePayload(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid_body' };
  const type = typeof body.type === 'string' ? body.type.trim() : '';
  if (!VALID_TYPES.has(type)) return { error: 'invalid_type' };

  const events = [];
  if (Array.isArray(body.events) && body.events.length) {
    for (const item of body.events.slice(0, 32)) {
      if (!item || typeof item !== 'object') continue;
      const category = typeof item.category === 'string' ? item.category.trim() : '';
      const asset = typeof item.asset === 'string' ? item.asset.trim() : '';
      if (!VALID_CATEGORIES.has(category) || !SLUG_RE.test(asset)) continue;
      events.push({ type, category, asset });
    }
  } else {
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const asset = typeof body.asset === 'string' ? body.asset.trim() : '';
    if (!VALID_CATEGORIES.has(category) || !SLUG_RE.test(asset)) {
      return { error: 'invalid_fields' };
    }
    events.push({ type, category, asset });
  }

  if (!events.length) return { error: 'invalid_fields' };
  return { events };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const body = await readBody(req);
    const parsed = sanitizePayload(body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    for (const event of parsed.events) {
      // eslint-disable-next-line no-await-in-loop
      await incrementEvent(event);
    }

    return res.status(204).end();
  } catch (e) {
    console.warn('asset-event failed', e && e.message);
    return res.status(204).end();
  }
};