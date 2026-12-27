const PROGRESS_ORIGIN = (
  process.env.MINT_PROGRESS_API_ORIGIN || 'https://afa-mint-progress.vercel.app'
).replace(/\/$/, '');

const forwardResponse = async (upstream, res) => {
  const cacheControl = upstream.headers.get('cache-control');
  const contentType = upstream.headers.get('content-type');
  if (cacheControl) res.setHeader('Cache-Control', cacheControl);
  if (contentType) res.setHeader('Content-Type', contentType);
  const body = Buffer.from(await upstream.arrayBuffer());
  res.status(upstream.status).send(body);
};

module.exports = { PROGRESS_ORIGIN, forwardResponse };