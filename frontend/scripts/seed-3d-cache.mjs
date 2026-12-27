#!/usr/bin/env node
/**
 * Upload pre-rendered Cinema CGI images into the same Vercel Blob paths the editor uses.
 *
 * ## Deterministic cache key (must match frontend/lib/vinylToy.js `buildLookCacheKey`)
 *
 *   sortedOverlays = overlay strings sorted alphabetically, joined by commas (empty → "")
 *   payload        = `v7.3-unshaven:${apeId}:${sortedOverlays}`
 *   lookKeyHex     = sha256(payload) as lowercase hex (64 chars)
 *
 * **Minted base ape (default editor state, no traits picked):** `overlays = []`
 *   → payload `v7.3-unshaven:377:` (example for AFA #377)
 *
 * ## Blob object paths (@vercel/blob, prefix cgi-renders/v7_3_unshaven/)
 *
 *   Image:    cgi-renders/v7_3_unshaven/${lookKeyHex}.png
 *   Metadata: cgi-renders/v7_3_unshaven/${lookKeyHex}.meta.json
 *
 * Requires env: BLOB_READ_WRITE_TOKEN
 *
 * Usage (from frontend/):
 *   BLOB_READ_WRITE_TOKEN=... node scripts/seed-3d-cache.mjs --dir ./base-renders
 *
 * Filenames: `{apeId}.jpg`, `{apeId}.jpeg`, or `{apeId}.png` (apeId = token id)
 *
 * Options:
 *   --dir <path>         Input directory (required)
 *   --overlays <csv>     Apply same overlay list to every file (default: none)
 *   --dry-run            Print keys only, no upload
 *   --limit <n>          Max files to process
 */

import { createHash } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { put } from '@vercel/blob';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BLOB_PREFIX = 'cgi-renders/v7_3_unshaven';
const PROMPT_VERSION = 'v7.3-unshaven';

function parseArgs(argv) {
  const out = { dir: '', overlays: [], dryRun: false, limit: Infinity };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--dir') { out.dir = argv[++i] || ''; }
    else if (a === '--overlays') {
      const raw = argv[++i] || '';
      out.overlays = raw.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--limit') {
      out.limit = Number.parseInt(argv[++i], 10) || Infinity;
    } else if (a === '--help' || a === '-h') {
      console.log('See file header in scripts/seed-3d-cache.mjs');
      process.exit(0);
    }
  }
  return out;
}

function buildLookCacheKey(apeId, overlays) {
  const sorted = [...overlays].map(String).filter(Boolean).sort().join(',');
  return createHash('sha256').update(`v7.3-unshaven:${String(apeId)}:${sorted}`, 'utf8').digest('hex');
}

function blobPaths(lookKeyHex) {
  return {
    image: `${BLOB_PREFIX}/${lookKeyHex}.png`,
    meta: `${BLOB_PREFIX}/${lookKeyHex}.meta.json`,
  };
}

async function main() {
  const opts = parseArgs(process.argv);
  if (!opts.dir) {
    console.error('Missing --dir <path>');
    process.exit(1);
  }
  if (!opts.dryRun && !process.env.BLOB_READ_WRITE_TOKEN) {
    console.error('Set BLOB_READ_WRITE_TOKEN for uploads (or pass --dry-run).');
    process.exit(1);
  }

  const absDir = path.resolve(process.cwd(), opts.dir);
  const names = await fs.readdir(absDir);
  const imageNames = names
    .filter((n) => /\.(jpe?g|png|webp)$/i.test(n))
    .slice(0, opts.limit);

  if (!imageNames.length) {
    console.error(`No images found in ${absDir}`);
    process.exit(1);
  }

  console.log(`Seeding ${imageNames.length} file(s) from ${absDir}`);
  console.log(`Overlays: ${opts.overlays.length ? opts.overlays.join(',') : '(none — default base ape)'}`);

  let ok = 0;
  let failed = 0;

  for (const name of imageNames) {
    const apeId = path.basename(name, path.extname(name));
    const lookKey = buildLookCacheKey(apeId, opts.overlays);
    const paths = blobPaths(lookKey);
    const payloadPreview = `v7.3-unshaven:${apeId}:${[...opts.overlays].sort().join(',')}`;

    if (opts.dryRun) {
      console.log(`[dry-run] apeId=${apeId} lookKey=${lookKey}`);
      console.log(`          payload=${payloadPreview}`);
      console.log(`          blob=${paths.image}`);
      ok += 1;
      continue;
    }

    try {
      const inputPath = path.join(absDir, name);
      const pngBuffer = await sharp(inputPath).png().toBuffer();
      const imagePut = await put(paths.image, pngBuffer, {
        access: 'public',
        contentType: 'image/png',
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      const metaBody = {
        apeId: String(apeId),
        overlays: opts.overlays,
        promptVersion: PROMPT_VERSION,
        createdAt: new Date().toISOString(),
        imageUrl: imagePut.url,
        lookKey,
        seeded: true,
        sourceFile: name,
      };
      await put(paths.meta, JSON.stringify(metaBody), {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      console.log(`OK  #${apeId} → ${lookKey.slice(0, 12)}…`);
      ok += 1;
    } catch (e) {
      console.error(`FAIL #${apeId}:`, e.message);
      failed += 1;
    }
  }

  console.log(`Done. uploaded=${ok} failed=${failed}`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});