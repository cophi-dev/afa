/**
 * Query parameters that open the 3D Editor with a specific look or mode.
 * Used for backward-compatible redirects from `/` to `/editor`.
 */
export const EDITOR_DEEP_LINK_PARAMS = [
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
];

/**
 * @param {URLSearchParams | string} search
 * @returns {boolean}
 */
export function hasEditorDeepLink(search) {
  const params =
    typeof search === 'string'
      ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
      : search;
  return EDITOR_DEEP_LINK_PARAMS.some((key) => {
    const value = params.get(key);
    return value !== null && value !== '';
  });
}