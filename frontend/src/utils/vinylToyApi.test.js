const mockGeneratedB64 = Buffer.from('generated-png').toString('base64');

jest.mock('../../lib/cgiBlobStore', () => ({
  readCachedLookRender: jest.fn(() => Promise.resolve(null)),
  persistLookRender: jest.fn(() => Promise.resolve(null)),
  fetchImageBase64FromUrl: jest.fn(),
  isBlobConfigured: jest.fn(() => false),
}));

jest.mock('../../lib/vinylToy', () => {
  const actual = jest.requireActual('../../lib/vinylToy');
  const mockGeminiResult = {
    mimeType: 'image/png',
    imageBase64: Buffer.from('generated-png').toString('base64'),
  };
  return {
    ...actual,
    callGeminiImageTransform: jest.fn().mockResolvedValue(mockGeminiResult),
    callGeminiImageTransformWithRetry: jest.fn().mockResolvedValue(mockGeminiResult),
    fetchMouthTraitForToken: jest.fn().mockResolvedValue(null),
    getClientIp: jest.fn().mockReturnValue('127.0.0.1'),
  };
});

jest.mock('../../lib/cgiQuota', () => {
  const actual = jest.requireActual('../../lib/cgiQuota');
  return {
    ...actual,
    tryConsumeUserQuota: jest.fn().mockRejectedValue(new Error('Vercel Blob: This blob already exists')),
    tryConsumeGlobalRenderQuota: jest.fn().mockRejectedValue(new Error('Vercel Blob: This blob already exists')),
  };
});

const vinylToyHandler = require('../../api/vinyl-toy');
const { callGeminiImageTransformWithRetry } = require('../../lib/vinylToy');
const {
  persistLookRender,
  readCachedLookRender,
} = require('../../lib/cgiBlobStore');
const { tryConsumeUserQuota, tryConsumeGlobalRenderQuota, resetQuotaStateForTests } = require('../../lib/cgiQuota');

function mockRes() {
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('POST /api/vinyl-toy handler', () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    resetQuotaStateForTests();
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    readCachedLookRender.mockImplementation(() => Promise.resolve(null));
    persistLookRender.mockImplementation(() => Promise.resolve(null));
    callGeminiImageTransformWithRetry.mockReset();
    callGeminiImageTransformWithRetry.mockResolvedValue({
      mimeType: 'image/png',
      imageBase64: mockGeneratedB64,
    });
    tryConsumeUserQuota.mockReset();
    tryConsumeUserQuota.mockRejectedValue(new Error('Vercel Blob: This blob already exists'));
    tryConsumeGlobalRenderQuota.mockReset();
    tryConsumeGlobalRenderQuota.mockRejectedValue(new Error('Vercel Blob: This blob already exists'));
  });

  afterEach(() => {
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
  });

  it('returns HTTP 200 with image when quota writes fail after successful Gemini', async () => {
    const imageB64 = Buffer.from('input-png').toString('base64');
    const req = {
      method: 'POST',
      headers: {},
      body: {
        apeId: '4242',
        overlays: ['AFA'],
        image: imageB64,
        mimeType: 'image/png',
      },
    };
    const res = mockRes();
    await vinylToyHandler(req, res);

    expect(callGeminiImageTransformWithRetry).toHaveBeenCalled();
    expect(tryConsumeUserQuota).toHaveBeenCalled();
    expect(tryConsumeGlobalRenderQuota).toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      cached: false,
      mimeType: 'image/png',
      image: mockGeneratedB64,
    });
    expect(res.body.error).toBeUndefined();
  });

  it('passes unshaven mouth prompt boost to Gemini when mouthTrait is set', async () => {
    const imageB64 = Buffer.from('input-png').toString('base64');
    const req = {
      method: 'POST',
      headers: {},
      body: {
        apeId: '9502',
        overlays: [],
        mouthTrait: 'Bored Unshaven Cigar',
        image: imageB64,
        mimeType: 'image/png',
      },
    };
    const res = mockRes();
    await vinylToyHandler(req, res);

    expect(callGeminiImageTransformWithRetry).toHaveBeenCalled();
    const geminiArgs = callGeminiImageTransformWithRetry.mock.calls[0][0];
    expect(geminiArgs.prompt).toContain('FACIAL HAIR / UNSHAVEN FIDELITY');
    expect(geminiArgs.prompt).toContain('UNSHAVEN MOUTH LOCK');
    expect(res.statusCode).toBe(200);
  });
});