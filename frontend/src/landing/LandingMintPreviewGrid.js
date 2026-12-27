import React, { useEffect, useMemo, useState } from 'react';
import {
  LANDING_MINT_WALL_TILE_COUNT,
  mintThumbnailFallbackUrl,
  mintThumbnailUrl,
  pickMintWallIds,
} from './landingMintWall';

const TOTAL = 10000;
const PROGRESS_HREF = '/progress';

function MintWallTile({ id }) {
  const [fallbackStage, setFallbackStage] = useState(0);

  const src = fallbackStage === 0
    ? mintThumbnailUrl(id)
    : mintThumbnailFallbackUrl(id, fallbackStage - 1);

  return (
    <div className="landing-mint-wall-tile">
      <img
        src={src}
        alt=""
        width="200"
        height="200"
        loading="lazy"
        decoding="async"
        onError={() => {
          setFallbackStage((s) => (s < 3 ? s + 1 : s));
        }}
      />
      <span className="landing-mint-wall-tile-id">#{id}</span>
    </div>
  );
}

export default function LandingMintPreviewGrid({ count, total = TOTAL }) {
  const [mintedIds, setMintedIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/mints')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.minted)) return;
        setMintedIds([...data.minted].reverse());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [count]);

  const tileIds = useMemo(
    () => pickMintWallIds(mintedIds, LANDING_MINT_WALL_TILE_COUNT),
    [mintedIds],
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

      <a href={PROGRESS_HREF} className="landing-mint-wall-mosaic" aria-label="Open full mint progress grid">
        {tileIds.map((id) => (
          <MintWallTile key={id} id={id} />
        ))}
      </a>

      <div className="landing-mint-wall-actions">
        <a href={PROGRESS_HREF} className="landing-btn landing-btn--primary">
          Explore full 10,000 grid
        </a>
        <a href="/claim" className="landing-btn landing-btn--ghost">
          Claim your Ape
        </a>
      </div>
    </div>
  );
}