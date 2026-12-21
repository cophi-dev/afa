import React from 'react';
import { track } from './utils/track';

export function claimUrlForToken(tokenId) {
  const base = '/claim';
  const params = new URLSearchParams({
    utm_source: 'afa-editor',
    utm_medium: 'referral',
    utm_campaign: 'unminted-preview',
  });
  if (tokenId != null && String(tokenId).trim() !== '') {
    params.set('id', String(tokenId).trim());
  }
  return `${base}?${params.toString()}`;
}

/**
 * Prominent mint call-to-action for apes that are not minted yet.
 * @param {'preview'|'panel'} variant — preview column vs editor sidebar
 */
export default function UnmintedMintCTA({ tokenId, variant = 'panel' }) {
  const href = claimUrlForToken(tokenId);
  const idLabel = tokenId != null ? String(tokenId) : '';

  return (
    <section
      className={`unminted-mint-cta unminted-mint-cta--${variant}`}
      aria-labelledby={variant === 'panel' ? 'unminted-mint-title-panel' : 'unminted-mint-title-preview'}
    >
      <p className="unminted-mint-cta__eyebrow">Not minted yet</p>
      <h2
        id={variant === 'panel' ? 'unminted-mint-title-panel' : 'unminted-mint-title-preview'}
        className="unminted-mint-cta__title"
      >
        Mint Ape #{idLabel} to face forward
      </h2>
      <p className="unminted-mint-cta__copy">
        Claim your 1/1 Ape Facing Ape on Ethereum mainnet —{' '}
        <strong>free</strong> if you hold BAYC #{idLabel}, or pay <strong>0.05 ETH</strong> or{' '}
        <strong>69 APE</strong> per ape. Minting unlocks the full trait editor and Cinema CGI 3D render.
      </p>
      <ul className="unminted-mint-cta__list">
        <li>ETH, APE, or free BAYC-holder claim</li>
        <li>Instant on-chain mint on afa-editor.app/claim</li>
        <li>Style, download &amp; share after mint</li>
      </ul>
      <a
        href={href}
        className="unminted-mint-cta__button"
        onClick={() => track('mint_cta_click', tokenId)}
      >
        Mint Ape #{idLabel}
      </a>
      <p className="unminted-mint-cta__fine">Your preview stays blurred until the AFA is yours.</p>
    </section>
  );
}