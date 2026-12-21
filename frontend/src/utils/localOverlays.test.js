import {
  LOCAL_OVERLAY_IDS,
  stripLocalOverlaysFromPath,
  stripLocalOverlaysFromSearchParams,
  isLocalHatAsset,
  isLocalOutfitAsset,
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
});