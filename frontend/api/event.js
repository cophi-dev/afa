const { PROGRESS_ORIGIN } = require('./lib/progressOrigin');

const readRawBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

/** Fire-and-forget analytics proxy → mint-progress blob counter (progress + editor beacons). */
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const body = await readRawBody(req);
    await fetch(`${PROGRESS_ORIGIN}/api/event`, {
      method: 'POST',
      headers: {
        'content-type': req.headers['content-type'] || 'text/plain',
        origin: req.headers.origin || 'https://afa-editor.app',
        'user-agent': req.headers['user-agent'] || 'afa-editor-proxy',
      },
      body,
    });
  } catch (error) {
    console.error('event proxy failed', error && error.message);
  }
  return res.status(204).end();
};