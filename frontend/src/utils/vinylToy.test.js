import {
  buildLookFingerprint,
  formatVinylToyClientError,
} from './vinylToyClient';

const {
  buildVinylToyPrompt,
  cacheKeyForImage,
  parseImagePayload,
  tryConsumeGenerationSlot,
  readCachedResult,
  writeCachedResult,
  resetVinylToyStateForTests,
  PROMPT_VERSION,
  DEFAULT_RATE_BURST,
  DEFAULT_IP_DAILY_MAX,
  readRateLimitConfig,
} = require('../../lib/vinylToy');

const TEN_MIN_MS = 10 * 60 * 1000;
const BASE = Date.parse('2026-01-01T12:00:00.000Z');
const testConfig = {
  burst: 3,
  refillMs: TEN_MIN_MS,
  ipDailyMax: 12,
  globalDailyMax: 100,
};

describe('vinylToy lib', () => {
  afterEach(() => {
    resetVinylToyStateForTests();
    jest.useRealTimers();
  });

  it('builds a razor-sharp flagship vinyl prompt without 2D outlines (v4)', () => {
    expect(PROMPT_VERSION).toBe('v4');
    const prompt = buildVinylToyPrompt();
    const lower = prompt.toLowerCase();
    expect(lower).toContain('vinyl');
    expect(lower).toMatch(/outline|ink|linework/);
    expect(lower).toContain('watermark');
    expect(lower).toMatch(/cyclorama|rim light/);
    expect(lower).toMatch(/editor|custom|trait/);
    expect(lower).toMatch(/superplastic|mighty jaxx|kaws/);
    expect(lower).toMatch(/f\/11|deep focus/);
    expect(lower).toMatch(/zero blur.*zero shallow depth of field/);
    expect(lower).not.toMatch(/soft bevel|ultra-smooth|gentle ambient occlusion/);
    expect(lower).toMatch(/injection-molded|rotocast/);
    expect(lower).toMatch(/prop|overlay|print/);
    expect(lower).toMatch(/mushy|melty|doughy|clay-like|plasticine/);
  });

  it('defaults IP daily cap to 7 generations (override via VINYL_IP_DAILY_MAX)', () => {
    expect(DEFAULT_IP_DAILY_MAX).toBe(7);
    const defaults = readRateLimitConfig({});
    expect(defaults.ipDailyMax).toBe(7);
    const overridden = readRateLimitConfig({ VINYL_IP_DAILY_MAX: '12' });
    expect(overridden.ipDailyMax).toBe(12);
  });

  it('requests 2K square output for gemini-3-pro-image models', () => {
    const { buildGeminiGenerationConfig } = require('../../lib/vinylToy');
    const pro = buildGeminiGenerationConfig('gemini-3-pro-image-preview');
    expect(pro.imageConfig).toEqual({ aspectRatio: '1:1', imageSize: '2K' });
    const flash = buildGeminiGenerationConfig('gemini-2.5-flash-image');
    expect(flash.imageConfig).toBeUndefined();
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

  it('allows three back-to-back generations then blocks the fourth', () => {
    const ip = 'burst-ip';
    for (let i = 0; i < DEFAULT_RATE_BURST; i += 1) {
      const ok = tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig });
      expect(ok.allowed).toBe(true);
    }
    const blocked = tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('bucket_empty');
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it('refills one slot after ten minutes', () => {
    const ip = 'refill-ip';
    for (let i = 0; i < 3; i += 1) {
      expect(tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig }).allowed).toBe(true);
    }
    expect(tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig }).allowed).toBe(false);
    const afterRefill = tryConsumeGenerationSlot(ip, { nowMs: BASE + TEN_MIN_MS, config: testConfig });
    expect(afterRefill.allowed).toBe(true);
  });

  it('does not consume quota when serving a cached result (handler ordering)', () => {
    const ip = 'cache-ip';
    const buffer = Buffer.from('cache-me');
    const key = cacheKeyForImage(buffer);
    writeCachedResult(key, 'image/png', 'cached-data');

    const simulate = (cached) => {
      if (cached && readCachedResult(key)) {
        return { status: 200, charged: false };
      }
      const quota = tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig });
      if (!quota.allowed) return { status: 429, charged: false };
      return { status: 200, charged: true };
    };

    for (let i = 0; i < 3; i += 1) {
      const res = simulate(false);
      expect(res.status).toBe(200);
      expect(res.charged).toBe(true);
    }
    expect(simulate(false).status).toBe(429);
    expect(simulate(true)).toEqual({ status: 200, charged: false });
  });

  it('blocks when the global daily cap is reached', () => {
    const tight = { ...testConfig, globalDailyMax: 2, ipDailyMax: 50 };
    expect(tryConsumeGenerationSlot('ip-a', { nowMs: BASE, config: tight }).allowed).toBe(true);
    expect(tryConsumeGenerationSlot('ip-b', { nowMs: BASE, config: tight }).allowed).toBe(true);
    const blocked = tryConsumeGenerationSlot('ip-c', { nowMs: BASE, config: tight });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('global_daily_limit');
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(blocked.dailyLimitResetsAt).toBeTruthy();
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

  it('formats rate-limit errors for the UI', () => {
    expect(formatVinylToyClientError({
      message: 'Server says wait',
      retryAfterMinutes: 10,
    })).toBe('Server says wait');
    expect(formatVinylToyClientError({
      retryAfterMinutes: 10,
      reason: 'bucket_empty',
    })).toContain('10');
  });
});