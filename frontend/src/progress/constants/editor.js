export const AFA_EDITOR_BASE =
  process.env.REACT_APP_AFA_EDITOR_URL || '';

export const AFA_CLAIM_URL =
  process.env.REACT_APP_AFA_CLAIM_URL || '/claim';

const editorOrigin = () => {
  if (AFA_EDITOR_BASE) return AFA_EDITOR_BASE.replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return 'https://afa-editor.app';
};

/** Deep-link into the on-site editor with the minted AFA token prefilled. */
export function buildAfaEditorUrl(tokenId) {
  const params = new URLSearchParams({
    tokenId: String(tokenId),
    assetType: 'AFA',
  });
  return `${editorOrigin()}/editor?${params.toString()}`;
}
