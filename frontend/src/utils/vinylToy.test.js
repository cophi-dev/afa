import {
  buildLookFingerprint,
  formatCgiButtonLabel,
  formatCgiHeroBadge,
  formatCgiHeroMetaLine,
  formatCgiHeroPrimaryLabel,
  formatCgiQuotaLabel,
  formatCgiUnlockHint,
  formatVinylToyClientError,
  overlaysFromLook,
} from './vinylToyClient';

const {
  buildVinylToyPrompt,
  buildLookCacheKey,
  parseImagePayload,
  tryConsumeGenerationSlot,
  readCachedResult,
  writeCachedResult,
  resetVinylToyStateForTests,
  PROMPT_VERSION,
  DEFAULT_IP_DAILY_MAX,
  readRateLimitConfig,
  CINEMA_CGI_PROMPT,
  UNSHAVEN_MOUTH_PROMPT_BOOST,
  isUnshavenMouthTrait,
  fetchMouthTraitForToken,
  getGeminiDiagnostics,
  isHardBlockedGeminiResponse,
  isRetryableGeminiError,
  extractGeminiImage,
} = require('../../lib/vinylToy');

const BASE = Date.parse('2026-01-01T12:00:00.000Z');

describe('vinylToy lib', () => {
  afterEach(() => {
    resetVinylToyStateForTests();
  });

  it('uses v7.3-unshaven prompt for Cinema CGI', () => {
    expect(PROMPT_VERSION).toBe('v7.3-unshaven');
    const prompt = buildVinylToyPrompt();
    expect(prompt).toBe(CINEMA_CGI_PROMPT);
    expect(prompt).toContain('feature-film CGI');
    expect(prompt).toContain('Unreal Engine 5');
    expect(prompt).not.toContain('Superplastic');
    expect(prompt).toContain('EARRINGS & ACCESSORIES LOCK');
    expect(prompt).toContain('FACIAL HAIR / UNSHAVEN FIDELITY');
    expect(prompt).toContain('clean-shave the muzzle');
  });

  it('detects Bored Unshaven and variant mouth traits', () => {
    expect(isUnshavenMouthTrait('Bored Unshaven')).toBe(true);
    expect(isUnshavenMouthTrait('Bored Unshaven Cigar')).toBe(true);
    expect(isUnshavenMouthTrait('bored unshaven party horn')).toBe(true);
    expect(isUnshavenMouthTrait('Grin')).toBe(false);
    expect(isUnshavenMouthTrait('')).toBe(false);
  });

  it('appends unshaven mouth boost when mouth trait is Unshaven', () => {
    const boosted = buildVinylToyPrompt({ mouthTrait: 'Bored Unshaven Cigarette' });
    expect(boosted).toContain(UNSHAVEN_MOUTH_PROMPT_BOOST);
    expect(boosted).toContain('UNSHAVEN MOUTH LOCK');
    expect(buildVinylToyPrompt({ mouthTrait: 'Grin' })).toBe(CINEMA_CGI_PROMPT);
  });

  it('parses optional mouthTrait on render payloads', () => {
    const buffer = Buffer.from('png-bytes');
    const parsed = parseImagePayload({
      apeId: '9502',
      overlays: [],
      mouthTrait: 'Bored Unshaven Cigar',
      image: buffer.toString('base64'),
    });
    expect(parsed.mouthTrait).toBe('Bored Unshaven Cigar');
  });

  it('fetchMouthTraitForToken reads mouth from API JSON', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ mouth: 'Bored Unshaven' }),
    });
    await expect(fetchMouthTraitForToken('9502', { apiBase: 'https://api.test' }))
      .resolves.toBe('Bored Unshaven');
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.test/api/get-mouth-trait?tokenId=9502',
      expect.objectContaining({ method: 'GET' }),
    );
    global.fetch = originalFetch;
  });

  it('defaults user daily cap to 2 renders', () => {
    expect(DEFAULT_IP_DAILY_MAX).toBe(2);
    const defaults = readRateLimitConfig({});
    expect(defaults.ipDailyMax).toBe(2);
    const overridden = readRateLimitConfig({ CGI_USER_DAILY_MAX: '3' });
    expect(overridden.ipDailyMax).toBe(3);
  });

  it('parses valid render payloads with apeId and overlays', () => {
    const buffer = Buffer.from('png-bytes');
    const parsed = parseImagePayload({
      apeId: '4242',
      overlays: ['AFA', 'vegas', 'grin'],
      image: buffer.toString('base64'),
      mimeType: 'image/png',
    });
    expect(parsed.error).toBeUndefined();
    expect(parsed.apeId).toBe('4242');
    expect(parsed.lookKey).toBe(buildLookCacheKey('4242', ['AFA', 'vegas', 'grin']));
  });

  it('rejects missing apeId', () => {
    expect(parseImagePayload({ image: Buffer.from('x').toString('base64') }).error).toBe('missing_ape_id');
  });

  it('uses stable look keys for identical ape + overlays', () => {
    const a = buildLookCacheKey('1', ['b', 'a']);
    const b = buildLookCacheKey('1', ['a', 'b']);
    expect(a).toBe(b);
  });

  it('uses empty sorted overlays for default minted base ape', () => {
    const key = buildLookCacheKey('377', []);
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).toBe(buildLookCacheKey('377', ''));
  });

  it('allows two generations per day then blocks the third', () => {
    const ip = 'quota-ip';
    const testConfig = { ipDailyMax: 2 };
    expect(tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig }).allowed).toBe(true);
    expect(tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig }).allowed).toBe(true);
    const blocked = tryConsumeGenerationSlot(ip, { nowMs: BASE, config: testConfig });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('user_daily_limit');
  });

  it('classifies Gemini safety blocks as non-retryable', () => {
    const blocked = {
      promptFeedback: { blockReason: 'SAFETY' },
      candidates: [],
    };
    expect(isHardBlockedGeminiResponse(blocked)).toBe(true);
    const err = new Error('gemini_no_candidates');
    err.status = 502;
    expect(isRetryableGeminiError(err, blocked)).toBe(false);
  });

  it('treats transient empty-image and 503 responses as retryable', () => {
    const empty = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'no img' }] } }] };
    const err = new Error('gemini_no_image');
    err.status = 502;
    expect(isRetryableGeminiError(err, empty)).toBe(true);
    const httpErr = new Error('gemini_http_503:overloaded');
    httpErr.status = 503;
    expect(isRetryableGeminiError(httpErr, null)).toBe(true);
    const rateErr = new Error('gemini_http_429:rate');
    rateErr.status = 429;
    expect(isRetryableGeminiError(rateErr, null)).toBe(false);
  });

  it('extracts finishReason and blockReason diagnostics', () => {
    const json = {
      promptFeedback: { blockReason: 'OTHER' },
      candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
    };
    expect(getGeminiDiagnostics(json)).toMatchObject({
      finishReason: 'SAFETY',
      blockReason: 'OTHER',
      candidateCount: 1,
    });
    expect(extractGeminiImage(json).error).toBe('gemini_no_image');
  });

  it('does not consume quota when serving a cached result (handler ordering)', () => {
    const ip = 'cache-ip';
    const buffer = Buffer.from('cache-me');
    const key = 'look-key-test';
    writeCachedResult(key, 'image/png', 'cached-data');

    const simulate = (cached) => {
      if (cached && readCachedResult(key)) {
        return { status: 200, charged: false };
      }
      const quota = tryConsumeGenerationSlot(ip, { nowMs: BASE, config: { ipDailyMax: 2 } });
      if (!quota.allowed) return { status: 429, charged: false };
      return { status: 200, charged: true };
    };

    expect(simulate(false)).toEqual({ status: 200, charged: true });
    expect(simulate(false)).toEqual({ status: 200, charged: true });
    expect(simulate(false).status).toBe(429);
    expect(simulate(true)).toEqual({ status: 200, charged: false });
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

  it('builds overlay lists for API payloads', () => {
    expect(overlaysFromLook({
      selectedAsset: 'AFA',
      secondAsset: 'vegas',
      mouthAsset: 'grin',
    })).toEqual(['AFA', 'vegas', 'grin']);
  });

  it('formats quota labels for the UI', () => {
    expect(formatCgiQuotaLabel({ limit: 2, remaining: 2 })).toContain('2 / 2');
    expect(formatCgiQuotaLabel({ limit: 2, remaining: 0, resetAt: new Date(BASE + 3600000).toISOString() })).toContain('0 / 2');
    expect(formatCgiButtonLabel({ cached: true, loading: false, generating: false })).toContain('cached');
    expect(formatCgiUnlockHint({ cached: false, quota: { limit: 2, remaining: 2 }, cacheCheckDone: true })).toContain("hasn't been rendered");
  });

  it('formats hero 3D CTA label, badge, and meta line', () => {
    expect(formatCgiHeroPrimaryLabel({ cached: true, loading: false, generating: false })).toBe('View 3D Render');
    expect(formatCgiHeroPrimaryLabel({ cached: false, loading: false, generating: false })).toBe('Create 3D Render');
    expect(formatCgiHeroBadge({ cached: true, quota: { remaining: 2 }, loading: false, generating: false })).toBe('FREE · CACHED');
    expect(formatCgiHeroBadge({ cached: false, quota: { remaining: 2 }, loading: false, generating: false })).toBe('2 LEFT');
    expect(formatCgiHeroMetaLine({
      cached: true,
      quota: { limit: 2, remaining: 2 },
      cacheCheckDone: true,
      cacheNote: '',
    })).toContain("doesn't use daily quota");
    expect(formatCgiHeroMetaLine({
      cached: false,
      quota: { limit: 2, remaining: 2 },
      cacheCheckDone: true,
      cacheNote: '',
    })).toBe('2 / 2 fresh renders left today');
  });

  it('formats rate-limit errors for the UI', () => {
    expect(formatVinylToyClientError({
      message: 'Server says wait',
      retryAfterMinutes: 10,
    })).toBe('Server says wait');
    expect(formatVinylToyClientError({
      reason: 'user_daily_limit',
      resetAt: '2026-01-02T00:00:00.000Z',
    })).toContain('midnight UTC');
    expect(formatVinylToyClientError({
      reason: 'render_global_daily_limit',
    })).toContain('cached renders are still free');
  });
});

describe('cgiQuota VIP IP daily limits', () => {
  const {
    normalizeIp,
    parseVipIps,
    isVipIp,
    readVipDailyLimit,
    readDailyLimitForIp,
    getUserQuotaState,
    tryConsumeUserQuota,
    resetQuotaStateForTests,
    DEFAULT_DAILY_LIMIT,
    DEFAULT_VIP_DAILY_LIMIT,
  } = require('../../lib/cgiQuota');

  afterEach(() => {
    resetQuotaStateForTests();
  });

  it('normalizes IPv4-mapped IPv6 addresses', () => {
    expect(normalizeIp('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(normalizeIp('  ::ffff:10.0.0.1  ')).toBe('10.0.0.1');
  });

  it('parses comma-separated VIP IPs with whitespace', () => {
    const env = { CGI_VIP_IPS: ' 1.2.3.4 , , 5.6.7.8 ' };
    expect(parseVipIps(env)).toEqual(['1.2.3.4', '5.6.7.8']);
    expect(isVipIp('1.2.3.4', env)).toBe(true);
    expect(isVipIp('5.6.7.8', env)).toBe(true);
    expect(isVipIp('9.9.9.9', env)).toBe(false);
  });

  it('matches VIP when request IP is IPv4-mapped form of listed IPv4', () => {
    const env = { CGI_VIP_IPS: '203.0.113.50' };
    expect(isVipIp('::ffff:203.0.113.50', env)).toBe(true);
    expect(readDailyLimitForIp('::ffff:203.0.113.50', env)).toBe(DEFAULT_VIP_DAILY_LIMIT);
  });

  it('uses default daily limit for non-VIP IPs', () => {
    const env = { CGI_VIP_IPS: '1.2.3.4' };
    expect(readDailyLimitForIp('8.8.8.8', env)).toBe(DEFAULT_DAILY_LIMIT);
  });

  it('honors custom CGI_VIP_DAILY_MAX for VIP IPs in quota state', async () => {
    const env = {
      CGI_VIP_IPS: '198.51.100.2',
      CGI_VIP_DAILY_MAX: '7',
    };
    expect(readVipDailyLimit(env)).toBe(7);
    const visitorKey = 'vip-test-key';
    const state = await getUserQuotaState(visitorKey, { env, ip: '198.51.100.2' });
    expect(state.limit).toBe(7);
    expect(state.remaining).toBe(7);
  });

  it('allows more consumes for VIP than default visitor limit', async () => {
    const env = { CGI_VIP_IPS: '10.0.0.1', CGI_VIP_DAILY_MAX: '3' };
    const visitorKey = 'vip-consume-key';
    expect((await tryConsumeUserQuota(visitorKey, { env, ip: '10.0.0.1' })).allowed).toBe(true);
    expect((await tryConsumeUserQuota(visitorKey, { env, ip: '10.0.0.1' })).allowed).toBe(true);
    expect((await tryConsumeUserQuota(visitorKey, { env, ip: '10.0.0.1' })).allowed).toBe(true);
    const blocked = await tryConsumeUserQuota(visitorKey, { env, ip: '10.0.0.1' });
    expect(blocked.allowed).toBe(false);
    expect(blocked.limit).toBe(3);
    const nonVip = await getUserQuotaState('other-key', { env, ip: '10.0.0.2' });
    expect(nonVip.limit).toBe(DEFAULT_DAILY_LIMIT);
  });
});

describe('cgiQuota global cap', () => {
  const {
    tryConsumeGlobalRenderQuota,
    getGlobalRenderQuotaState,
    resetQuotaStateForTests,
    readGlobalRenderDailyLimit,
  } = require('../../lib/cgiQuota');

  afterEach(() => {
    resetQuotaStateForTests();
  });

  it('defaults global fresh-render cap to 150', () => {
    expect(readGlobalRenderDailyLimit({})).toBe(150);
    expect(readGlobalRenderDailyLimit({ RENDER_GLOBAL_DAILY_LIMIT: '10' })).toBe(10);
  });

  it('blocks when global cap is exhausted', async () => {
    const env = { RENDER_GLOBAL_DAILY_LIMIT: '2' };
    expect((await tryConsumeGlobalRenderQuota({ env })).allowed).toBe(true);
    expect((await tryConsumeGlobalRenderQuota({ env })).allowed).toBe(true);
    const blocked = await tryConsumeGlobalRenderQuota({ env });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('render_global_daily_limit');
    const state = await getGlobalRenderQuotaState({ env });
    expect(state.remaining).toBe(0);
  });
});