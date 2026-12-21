const { readStats } = require('../lib/assetAnalytics');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

  try {
    const url = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
    const month = url.searchParams.get('month');
    const stats = await readStats({ month: month || undefined });
    return res.status(200).json(stats);
  } catch (e) {
    console.error('asset-stats failed', e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: 'stats_unavailable' });
  }
};