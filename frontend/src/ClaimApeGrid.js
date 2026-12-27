import React, { memo, useCallback, useState } from 'react';
import { pickerTilePath } from './AssetStrip';

const TILE_SIZE = '512';

function gridTileImageUrl(tokenId, minted) {
  const q = new URLSearchParams({
    tokenId: String(tokenId),
    assetType: 'AFA',
    thirdAssetType: minted ? '' : 'transparent',
    size: TILE_SIZE,
  });
  if (!minted) {
    return pickerTilePath('get-asset-preview', q.toString());
  }
  return pickerTilePath('get-asset', q.toString());
}

function mintedHiresFallbackChain(tokenId) {
  return [
    `/hires/${tokenId}.webp`,
    `/api/afa-image?tokenId=${tokenId}`,
    gridTileImageUrl(tokenId, true),
    `/images/${tokenId}.webp`,
    `/images/${tokenId}.png`,
  ];
}

const ClaimGridTile = memo(({
  tokenId,
  minted,
  isActive,
  inBatch,
  onSelect,
  onAddBatch,
  showBatchAction,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [imgSrc, setImgSrc] = useState(() =>
    minted ? `/hires/${tokenId}.webp` : gridTileImageUrl(tokenId, false));

  const onImgError = useCallback(() => {
    if (!minted) {
      setImgSrc(`/api/blur-preview?id=${tokenId}`);
      return;
    }
    const chain = mintedHiresFallbackChain(tokenId);
    const idx = chain.indexOf(imgSrc);
    const next = chain[idx + 1];
    if (next) setImgSrc(next);
  }, [imgSrc, minted, tokenId]);

  const handleBatch = (e) => {
    e.stopPropagation();
    onAddBatch(tokenId);
  };

  return (
    <div
      className={[
        'claim-grid-tile-wrap',
        minted ? 'is-minted' : 'is-claimable',
        isActive ? 'is-active' : '',
        inBatch ? 'in-batch' : '',
      ].filter(Boolean).join(' ')}
    >
      {showBatchAction && !minted && (
        <button type="button" className="claim-grid-batch" onClick={handleBatch}>
          {inBatch ? '✓ In batch' : '+ Batch'}
        </button>
      )}
      <button
        type="button"
        className="claim-grid-tile"
        onClick={() => onSelect(tokenId)}
        aria-label={`Ape #${tokenId}, ${minted ? 'minted' : 'claimable'}`}
        aria-pressed={isActive}
      >
        <div className="claim-grid-shimmer" data-visible={!loaded ? 'true' : 'false'} aria-hidden />
        <img
          src={imgSrc}
          alt=""
          width="512"
          height="512"
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={onImgError}
          className={minted ? '' : 'is-blur-preview'}
        />
        <span className="claim-grid-id">#{tokenId}</span>
        <span className={`claim-grid-pill${minted ? ' is-minted' : ' is-claimable'}`}>
          {minted ? 'MINTED' : 'CLAIMABLE'}
        </span>
      </button>
    </div>
  );
});

export default function ClaimApeGrid({
  tokenIds,
  mintedSet,
  activeId,
  batchSelected,
  walletConnected,
  onSelectId,
  onAddToBatch,
}) {
  if (!tokenIds.length) {
    return (
      <p className="claim-grid-empty">
        No apes match this filter. Try another ID or filter.
      </p>
    );
  }

  return (
    <div className="claim-ape-grid" role="list">
      {tokenIds.map((id) => (
        <ClaimGridTile
          key={id}
          tokenId={id}
          minted={mintedSet.has(id)}
          isActive={activeId === id}
          inBatch={batchSelected?.has(id)}
          showBatchAction={walletConnected}
          onSelect={onSelectId}
          onAddBatch={onAddToBatch}
        />
      ))}
    </div>
  );
}