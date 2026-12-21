const mockBlobPut = jest.fn();
const mockBlobHead = jest.fn();

jest.mock('@vercel/blob', () => ({
  put: (...args) => mockBlobPut(...args),
  head: (...args) => mockBlobHead(...args),
}));

const { tryConsumeUserQuota, resetQuotaStateForTests } = require('../../lib/cgiQuota');
const { incrementEvent, resetAssetAnalyticsForTests } = require('../../lib/assetAnalytics');
const { persistLookRender } = require('../../lib/cgiBlobStore');

const blobOverwriteOpts = {
  access: 'public',
  addRandomSuffix: false,
  allowOverwrite: true,
};

describe('@vercel/blob put options (allowOverwrite)', () => {
  const blobBackend = () => ({
    type: 'blob',
    head: mockBlobHead,
    put: mockBlobPut,
  });

  beforeEach(() => {
    mockBlobPut.mockReset();
    mockBlobPut.mockResolvedValue({ url: 'https://blob.example/f' });
    mockBlobHead.mockReset();
    mockBlobHead.mockRejectedValue(new Error('not found'));
    resetQuotaStateForTests();
    resetAssetAnalyticsForTests();
    process.env.BLOB_READ_WRITE_TOKEN = 'test-token';
  });

  afterEach(() => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
  });

  it('cgiQuota writeCounter passes allowOverwrite when consuming user quota', async () => {
    await tryConsumeUserQuota('visitor-blob-key', { backend: blobBackend(), env: {} });
    expect(mockBlobPut).toHaveBeenCalledWith(
      expect.stringMatching(/^cgi-quota\/\d{4}-\d{2}-\d{2}\/visitor-blob-key\.json$/),
      expect.any(String),
      expect.objectContaining({
        contentType: 'application/json',
        ...blobOverwriteOpts,
      }),
    );
  });

  it('assetAnalytics writeAggregate passes allowOverwrite on increment', async () => {
    await incrementEvent(
      { type: 'asset_click', category: 'hat', asset: 'vegas' },
      { backend: blobBackend(), env: {} },
    );
    expect(mockBlobPut).toHaveBeenCalledWith(
      expect.stringMatching(/^asset-analytics\//),
      expect.any(String),
      expect.objectContaining(blobOverwriteOpts),
    );
  });

  it('cgiBlobStore persistLookRender passes allowOverwrite on image and meta puts', async () => {
    const lookKey = 'a'.repeat(64);
    const imageBuffer = Buffer.from('png');
    await persistLookRender(lookKey, imageBuffer, { apeId: '1', overlays: [] });
    expect(mockBlobPut).toHaveBeenCalledTimes(2);
    for (const call of mockBlobPut.mock.calls) {
      expect(call[2]).toEqual(expect.objectContaining(blobOverwriteOpts));
    }
    expect(mockBlobPut.mock.calls[0][2].contentType).toBe('image/png');
    expect(mockBlobPut.mock.calls[1][2].contentType).toBe('application/json');
  });
});