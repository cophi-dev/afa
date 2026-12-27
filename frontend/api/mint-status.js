const { PROGRESS_ORIGIN, forwardResponse } = require('./lib/progressOrigin');

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  try {
    const upstream = await fetch(`${PROGRESS_ORIGIN}/api/mint-status`, {
      method: req.method,
      headers: { accept: 'application/json' },
    });
    return forwardResponse(upstream, res);
  } catch (error) {
    console.error('mint-status proxy failed', error && error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'mint_status_unavailable' });
  }
};