const { PROGRESS_ORIGIN, forwardResponse } = require('./lib/progressOrigin');

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const qs = new URLSearchParams(req.query || {}).toString();
  const suffix = qs ? `?${qs}` : '';
  try {
    const upstream = await fetch(`${PROGRESS_ORIGIN}/api/blur-preview${suffix}`, {
      method: req.method,
      headers: { accept: req.headers.accept || '*/*' },
    });
    return forwardResponse(upstream, res);
  } catch (error) {
    console.error('blur-preview proxy failed', error && error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'blur_preview_unavailable' });
  }
};