import {
  buildLookFingerprint,
} from './vinylToyClient';

const {
  buildVinylToyPrompt,
  cacheKeyForImage,
  parseImagePayload,
  checkRateLimit,
  resetVinylToyStateForTests,
  PROMPT_VERSION,
} = require('../../lib/vinylToy');

describe('vinylToy lib', () => {
  afterEach(() => {
    resetVinylToyStateForTests();
  });

  it('builds a collector vinyl toy prompt', () => {
    const prompt = buildVinylToyPrompt();
    expect(prompt.toLowerCase()).toContain('vinyl');
    expect(prompt.toLowerCase()).toContain('watermark');
  });

  it('parses valid base64 image payloads', () => {
    const buffer = Buffer.from('png-bytes');
    const parsed = parseImagePayload({
      image: buffer.toString('base64'),
      mimeType: 'image/png',
    });
    expect(parsed.error).toBeUndefined();
    expect(parsed.buffer.toString()).toBe('png-bytes');
    expect(parsed.mimeType).toBe('image/png');
  });

  it('rejects missing images', () => {
    expect(parseImagePayload({}).error).toBe('missing_image');
  });

  it('uses stable cache keys for identical inputs', () => {
    const a = Buffer.from('same');
    const b = Buffer.from('same');
    expect(cacheKeyForImage(a)).toBe(cacheKeyForImage(b));
    expect(cacheKeyForImage(a)).toContain(PROMPT_VERSION);
  });

  it('rate limits repeated requests', () => {
    const ip = 'test-ip';
    for (let i = 0; i < 12; i += 1) {
      expect(checkRateLimit(ip).allowed).toBe(true);
    }
    const blocked = checkRateLimit(ip);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });
});

describe('vinylToyClient', () => {
  it('fingerprints look combinations', () => {
    const fp = buildLookFingerprint({
      tokenId: '42',
      selectedAsset: 'AFA',
      secondAsset: 'vegas',
      thirdAsset: '',
      mouthAsset: 'grin',
      hatAsset: 'crown',
      eyesAsset: 'shades',
      clubAsset: '',
    });
    expect(fp).toContain('42');
    expect(fp).toContain('vegas');
    expect(fp).not.toBe(buildLookFingerprint({
      tokenId: '42',
      selectedAsset: 'AFA',
      secondAsset: 'vegas',
      thirdAsset: '',
      mouthAsset: 'grin',
      hatAsset: 'crown',
      eyesAsset: 'shades',
      clubAsset: 'fireworks',
    }));
  });
});