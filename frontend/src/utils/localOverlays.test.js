import {
  LOCAL_OVERLAY_IDS,
  stripLocalOverlaysFromPath,
  stripLocalOverlaysFromSearchParams,
  isLocalHatAsset,
  isLocalOutfitAsset,
  isLocalHandAsset,
  isLocalBackgroundExtraAsset,
  resolveForegroundForLocalOverlays,
  buildForegroundLayerSearchParams,
} from './localOverlays';

describe('localOverlays', () => {
  it('recognizes xmas overlay asset ids', () => {
    expect(isLocalHatAsset('xmas_cap')).toBe(true);
    expect(isLocalHatAsset('beret')).toBe(false);
    expect(isLocalOutfitAsset('xmas_jacket')).toBe(true);
    expect(isLocalOutfitAsset('jacket')).toBe(false);
    expect(LOCAL_OVERLAY_IDS.HAT).toBe('xmas_cap');
    expect(LOCAL_OVERLAY_IDS.OUTFIT).toBe('xmas_jacket');
  });

  it('recognizes Silvester client overlay ids', () => {
    expect(isLocalHandAsset('silvester_balloon_2027')).toBe(true);
    expect(isLocalHandAsset('candle')).toBe(false);
    expect(isLocalBackgroundExtraAsset('silvester_confetti_burst')).toBe(true);
    expect(isLocalBackgroundExtraAsset('confetti')).toBe(false);
  });

  it('strips local hat and outfit params from get-asset paths', () => {
    const full = '/img/get-asset?tokenId=8349&assetType=AFA&hatAssetType=xmas_cap&secondAssetType=xmas_jacket&mouthAssetType=lollipop';
    const { path, localHat, localOutfit } = stripLocalOverlaysFromPath(full);
    expect(localHat).toBe('xmas_cap');
    expect(localOutfit).toBe('xmas_jacket');
    expect(path).toContain('hatAssetType=');
    expect(path).not.toContain('xmas_cap');
    expect(path).not.toContain('xmas_jacket');
    expect(path).toContain('mouthAssetType=lollipop');
  });

  it('strips only hat when outfit is server-side', () => {
    const { path, localHat, localOutfit } = stripLocalOverlaysFromPath(
      '/api/get-asset?tokenId=1&hatAssetType=xmas_cap&secondAssetType=jacket',
    );
    expect(localHat).toBe('xmas_cap');
    expect(localOutfit).toBe('');
    expect(path).toContain('secondAssetType=jacket');
    expect(path).not.toContain('xmas_cap');
  });

  it('mutates URLSearchParams in place for compositing fetches', () => {
    const params = new URLSearchParams({
      tokenId: '23',
      assetType: 'AFA',
      secondAssetType: 'xmas_jacket',
    });
    const { localHat, localOutfit } = stripLocalOverlaysFromSearchParams(params);
    expect(localHat).toBe('');
    expect(localOutfit).toBe('xmas_jacket');
    expect(params.get('secondAssetType')).toBe('');
    expect(params.get('tokenId')).toBe('23');
  });

  it('peels candle and snow off the main fetch when local Xmas overlays are active', () => {
    const resolved = resolveForegroundForLocalOverlays({
      assetType: 'candle',
      thirdAssetType: 'snow',
      localHat: 'xmas_cap',
      localOutfit: 'xmas_jacket',
    });
    expect(resolved.foregroundHand).toBe('candle');
    expect(resolved.foregroundExtra).toBe('snow');
    expect(resolved.fetchAssetType).toBe('AFA');
    expect(resolved.fetchThirdAsset).toBe('');
  });

  it('strips silvester-only overlays from the server fetch params', () => {
    const resolved = resolveForegroundForLocalOverlays({
      assetType: 'silvester_balloon_2027',
      thirdAssetType: 'silvester_confetti_burst',
      localHand: 'silvester_balloon_2027',
      localBgExtra: 'silvester_confetti_burst',
    });
    expect(resolved.fetchAssetType).toBe('AFA');
    expect(resolved.fetchThirdAsset).toBe('');
  });

  it('keeps candle and snow on the main fetch when no local overlays', () => {
    const resolved = resolveForegroundForLocalOverlays({
      assetType: 'candle',
      thirdAssetType: 'snow',
      localHat: '',
      localOutfit: '',
    });
    expect(resolved.foregroundHand).toBe('');
    expect(resolved.foregroundExtra).toBe('');
    expect(resolved.fetchAssetType).toBe('candle');
    expect(resolved.fetchThirdAsset).toBe('snow');
  });

  it('strips Silvester hand and background extra from paths', () => {
    const full = '/img/get-asset?tokenId=6634&assetType=silvester_balloon_2027&thirdAssetType=silvester_confetti_burst';
    const { path, localHand, localBgExtra } = stripLocalOverlaysFromPath(full);
    expect(localHand).toBe('silvester_balloon_2027');
    expect(localBgExtra).toBe('silvester_confetti_burst');
    expect(path).toContain('assetType=AFA');
    expect(path).not.toContain('silvester_balloon');
    expect(path).not.toContain('silvester_confetti');
  });

  it('builds a transparent foreground-only fetch for stacking', () => {
    const q = buildForegroundLayerSearchParams({
      tokenId: '6634',
      foregroundHand: 'candle',
      foregroundExtra: 'snow',
    });
    expect(q.get('tokenId')).toBe('6634');
    expect(q.get('assetType')).toBe('candle');
    expect(q.get('thirdAssetType')).toBe('snow');
    expect(q.get('hatAssetType')).toBe('');
  });
});