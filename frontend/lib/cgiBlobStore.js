const BLOB_PREFIX = 'cgi-renders/v7_3_unshaven';

let blobWarned = false;

function isBlobConfigured(env = process.env) {
  return Boolean(env.BLOB_READ_WRITE_TOKEN && String(env.BLOB_READ_WRITE_TOKEN).trim());
}

function blobPathForLookKey(lookKeyHex) {
  return `${BLOB_PREFIX}/${lookKeyHex}.png`;
}

function metaPathForLookKey(lookKeyHex) {
  return `${BLOB_PREFIX}/${lookKeyHex}.meta.json`;
}

function warnBlobMissingOnce() {
  if (blobWarned) return;
  blobWarned = true;
  console.warn(
    'Cinema CGI blob storage: BLOB_READ_WRITE_TOKEN is not set. Renders will not be persisted; only in-memory cache applies within a single invocation.',
  );
}

async function getBlobClient() {
  if (!isBlobConfigured()) {
    warnBlobMissingOnce();
    return null;
  }
  try {
    const blob = require('@vercel/blob');
    return blob;
  } catch (e) {
    console.warn('Cinema CGI blob storage: failed to load @vercel/blob', e.message);
    return null;
  }
}

/**
 * @returns {Promise<{ imageUrl: string, metadata: object } | null>}
 */
async function readCachedLookRender(lookKeyHex, env = process.env) {
  const client = await getBlobClient();
  if (!client) return null;
  const imagePath = blobPathForLookKey(lookKeyHex);
  try {
    const metaHead = await client.head(imagePath);
    if (!metaHead || !metaHead.url) return null;
    let metadata = {
      apeId: null,
      overlays: [],
      promptVersion: 'v7.3-unshaven',
      createdAt: metaHead.uploadedAt || new Date().toISOString(),
      imageUrl: metaHead.url,
    };
    const metaPath = metaPathForLookKey(lookKeyHex);
    try {
      const metaFile = await client.head(metaPath);
      if (metaFile && metaFile.url) {
        const res = await fetch(metaFile.url);
        if (res.ok) {
          metadata = { ...metadata, ...(await res.json()) };
        }
      }
    } catch (e) {
      // optional metadata sidecar
    }
    return { imageUrl: metaHead.url, metadata };
  } catch (e) {
    return null;
  }
}

async function persistLookRender(lookKeyHex, imageBuffer, metadata, env = process.env) {
  const client = await getBlobClient();
  if (!client || !imageBuffer || !imageBuffer.length) return null;
  const imagePath = blobPathForLookKey(lookKeyHex);
  const metaPath = metaPathForLookKey(lookKeyHex);
  const putOpts = {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
  };
  const imagePut = await client.put(imagePath, imageBuffer, {
    ...putOpts,
    contentType: 'image/png',
  });
  const metaBody = {
    ...metadata,
    imageUrl: imagePut.url,
    lookKey: lookKeyHex,
    storedAt: new Date().toISOString(),
  };
  await client.put(metaPath, JSON.stringify(metaBody), {
    ...putOpts,
    contentType: 'application/json',
  });
  return { imageUrl: imagePut.url, metadata: metaBody };
}

async function fetchImageBase64FromUrl(imageUrl) {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`blob_fetch_${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return { mimeType: res.headers.get('content-type') || 'image/png', imageBase64: buf.toString('base64') };
}

module.exports = {
  BLOB_PREFIX,
  isBlobConfigured,
  blobPathForLookKey,
  metaPathForLookKey,
  readCachedLookRender,
  persistLookRender,
  fetchImageBase64FromUrl,
  warnBlobMissingOnce,
};