import React, { useEffect, useMemo, useState } from 'react';
import {
  getAfaLocalHiresUrl,
  getAfaServerHiresUrl,
  getAfaThumbnailFallbackUrl,
  getAfaThumbnailUrl,
  hasLocalHires,
  setAfaIpfsImageSrc,
  tryNextAfaIpfsGateway,
} from '../progress/utils/imageUrls';
import {
  LANDING_MINT_WALL_TILE_COUNT,
  mintThumbnailFallbackUrl,
  pickMintWallTiles,
  unmintedPreviewUrl,
} from './landingMintWall';

const TOTAL = 10000;
const PROGRESS_HREF = '/progress';
const CLAIM_HREF = '/claim';

const HIRES_IMG_SIZE = 512;

function MintWallMintedTile({ id }) {
  const [src, setSrc] = useState(() => getAfaServerHiresUrl(id));

  useEffect(() => {
    let cancelled = false;
    hasLocalHires(id).then((local) => {
      if (!cancelled) {
        setSrc(local ? getAfaLocalHiresUrl(id) : getAfaServerHiresUrl(id));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleError = async (e) => {
    const img = e.currentTarget;
    const stage = img.dataset.fallbackStage || 'hires';

    if (stage === 'hires') {
      img.dataset.fallbackStage = 'webp';
      img.src = getAfaThumbnailUrl(id);
      return;
    }
    if (stage === 'webp') {
      img.dataset.fallbackStage = 'png';
      img.src = getAfaThumbnailFallbackUrl(id);
      return;
    }
    if (stage === 'png') {
      img.dataset.fallbackStage = 'local-grid';
      img.src = mintThumbnailFallbackUrl(id, 1);
      return;
    }
    if (stage === 'local-grid') {
      img.dataset.fallbackStage = 'local-hover';
      img.src = mintThumbnailFallbackUrl(id, 2);
      return;
    }
    if (stage === 'local-hover') {
      img.dataset.fallbackStage = 'ipfs';
      await setAfaIpfsImageSrc(img, id, true);
      return;
    }
    if (stage === 'ipfs') {
      await tryNextAfaIpfsGateway(img, id, true);
    }
  };

  return (
    <a href={PROGRESS_HREF} className="landing-mint-wall-tile landing-mint-wall-tile--minted" aria-label={`Minted AFA #${id}, open progress grid`}>
      <img
        src={src}
        alt=""
        width={HIRES_IMG_SIZE}
        height={HIRES_IMG_SIZE}
        loading="lazy"
        decoding="async"
        onError={handleError}
      />
      <span className="landing-mint-wall-tile-id">#{id}</span>
    </a>
  );
}

function MintWallUnmintedTile({ id }) {
  const [src, setSrc] = useState(() => unmintedPreviewUrl(id));
  const [fallbackStage, setFallbackStage] = useState(0);

  const handleError = () => {
    setFallbackStage((s) => {
      const next = s + 1;
      if (next === 1) setSrc(getAfaThumbnailUrl(id));
      else if (next === 2) setSrc(getAfaThumbnailFallbackUrl(id));
      else if (next === 3) setSrc(mintThumbnailFallbackUrl(id, 1));
      return next;
    });
  };

  return (
    <a href={CLAIM_HREF} className="landing-mint-wall-tile landing-mint-wall-tile--unminted" aria-label={`AFA #${id} not minted, claim yours`}>
      <img
        src={src}
        alt=""
        width={256}
        height={256}
        loading="lazy"
        decoding="async"
        onError={fallbackStage < 3 ? handleError : undefined}
      />
      <span className="landing-mint-wall-tile-id landing-mint-wall-tile-id--unminted">
        #{id}
        <span className="landing-mint-wall-tile-unminted">Unminted</span>
      </span>
    </a>
  );
}

export default function LandingMintPreviewGrid({ count, total = TOTAL }) {
  const [mintedIds, setMintedIds] = useState([]);
  const [mintedSet, setMintedSet] = useState(() => new Set());

  useEffect(() => {
    let cancelled = false;
    fetch('/api/mints')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.minted)) return;
        const numeric = data.minted.map(Number);
        setMintedSet(new Set(numeric));
        setMintedIds([...numeric].reverse());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [count]);

  const tiles = useMemo(
    () => pickMintWallTiles(mintedIds, mintedSet, LANDING_MINT_WALL_TILE_COUNT),
    [mintedIds, mintedSet],
  );

  const pct =
    count != null && total > 0
      ? Math.min(100, Math.max(0, (count / total) * 100))
      : 0;

  const pctLabel = count != null && total > 0 ? `${pct.toFixed(1)}% MINTED` : 'LIVE';

  return (
    <div className="landing-mint-wall">
      <header className="landing-mint-wall-header">
        <div className="landing-mint-wall-stats" aria-live="polite">
          <span className="landing-mint-wall-count">{count != null ? count.toLocaleString('en-US') : '—'}</span>
          <span className="landing-mint-wall-total">/ {total.toLocaleString('en-US')}</span>
          <span className="landing-mint-wall-pct">{pctLabel}</span>
        </div>
        <div
          className="landing-mint-wall-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={count ?? undefined}
          aria-label="Collection mint progress"
        >
          <div className="landing-mint-wall-progress-fill" style={{ width: count != null ? `${pct}%` : '0%' }} />
        </div>
      </header>

      <div className="landing-mint-wall-mosaic" role="group" aria-label="Minted and unminted AFA preview">
        {tiles.map((tile) =>
          tile.minted ? (
            <MintWallMintedTile key={tile.id} id={tile.id} />
          ) : (
            <MintWallUnmintedTile key={tile.id} id={tile.id} />
          ),
        )}
      </div>

      <div className="landing-mint-wall-actions">
        <a href={PROGRESS_HREF} className="landing-btn landing-btn--primary">
          Explore full 10,000 grid
        </a>
        <a href={CLAIM_HREF} className="landing-btn landing-btn--ghost">
          Claim your Ape
        </a>
      </div>
    </div>
  );
}