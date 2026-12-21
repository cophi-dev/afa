const {
  incrementEvent,
  readStats,
  resetAssetAnalyticsForTests,
  lookFromOrderedOverlays,
  getAnalyticsBackend,
} = require('../../lib/assetAnalytics');

describe('assetAnalytics (server lib)', () => {
  beforeEach(() => {
    resetAssetAnalyticsForTests();
  });

  it('maps ordered overlays back to editor look fields', () => {
    expect(lookFromOrderedOverlays(['vegas', 'vegas', 'confetti'])).toEqual({
      hand: 'vegas',
      outfit: 'vegas',
      extra: 'confetti',
    });
  });

  it('increments memory counters for clicks and renders', async () => {
    const backend = { type: 'memory' };
    await incrementEvent({ type: 'asset_click', category: 'hat', asset: 'vegas' }, { backend });
    await incrementEvent({ type: 'render_3d', category: 'hat', asset: 'vegas' }, { backend });
    const month = await readStats({ backend, month: 'all' });
    expect(month.totalClicks).toBe(1);
    expect(month.totalRenders3d).toBe(1);
    expect(month.topClicks.overall[0]).toMatchObject({ category: 'hat', asset: 'vegas', count: 1 });
  });

  it('uses memory backend when KV and blob are unset', async () => {
    const backend = await getAnalyticsBackend({});
    expect(backend.type).toBe('memory');
  });
});