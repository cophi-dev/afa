import { EDITOR_DEEP_LINK_PARAMS, hasEditorDeepLink } from './editorDeepLink';

describe('editorDeepLink', () => {
  it('lists all editor query param keys', () => {
    expect(EDITOR_DEEP_LINK_PARAMS).toEqual([
      'tokenId',
      'assetType',
      'secondAssetType',
      'thirdAssetType',
      'mouthAssetType',
      'hatAssetType',
      'eyesAssetType',
      'clubAssetType',
      'mode',
      'apefestDefault',
    ]);
  });

  it('detects tokenId and other editor params', () => {
    expect(hasEditorDeepLink('?tokenId=9502')).toBe(true);
    expect(hasEditorDeepLink('?assetType=AFA&tokenId=1')).toBe(true);
    expect(hasEditorDeepLink('?mode=apefest')).toBe(true);
    expect(hasEditorDeepLink('?utm_source=x&tokenId=2')).toBe(true);
  });

  it('ignores non-editor query strings', () => {
    expect(hasEditorDeepLink('')).toBe(false);
    expect(hasEditorDeepLink('?utm_source=newsletter')).toBe(false);
    expect(hasEditorDeepLink(new URLSearchParams('id=5'))).toBe(false);
  });
});