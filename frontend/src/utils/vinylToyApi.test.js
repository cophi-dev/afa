const mockGeneratedB64 = Buffer.from('generated-png').toString('base64');

jest.mock('../../lib/cgiBlobStore', () => ({
  readCachedLookRender: jest.fn().mockResolvedValue(null),
  persistLookRender: jest.fn().mockResolvedValue(null),
  fetchImageBase64FromUrl: jest.fn(),
  isBlobConfigured: jest.fn().mockReturnValue(false),
}));

jest.mock('../../lib/vinylToy', () => {
  const actual = jest.requireActual('../../lib/vinylToy');
  return {
    ...actual,
    callGeminiImageTransform: jest.fn().mockResolvedValue({
      mimeType: 'image/png',
      imageBase64: Buffer.from('generated-png').toString('base64'),
    }),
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
const { callGeminiImageTransform } = require('../../lib/vinylToy');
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
    callGeminiImageTransform.mockReset();
    callGeminiImageTransform.mockResolvedValue({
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

    expect(callGeminiImageTransform).toHaveBeenCalled();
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
});