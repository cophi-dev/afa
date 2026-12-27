import React, { useEffect, useMemo, useState } from 'react';

const TOTAL = 10000;
const COLS = 40;
const ROWS = 25;
const CELL_COUNT = COLS * ROWS;
const PROGRESS_HREF = '/progress';

/**
 * Compact mint matrix (40×25 = 1,000 cells, each 10 apes) styled like /progress cells.
 */
export default function LandingMintPreviewGrid({ count }) {
  const [recentIds, setRecentIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/mints')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.minted)) return;
        setRecentIds(data.minted.slice(-8).reverse());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [count]);

  const litCells = useMemo(() => {
    if (count == null || count <= 0) return 0;
    return Math.min(CELL_COUNT, Math.ceil((count / TOTAL) * CELL_COUNT));
  }, [count]);

  const cells = useMemo(() => Array.from({ length: CELL_COUNT }, (_, i) => i < litCells), [litCells]);

  return (
    <a href={PROGRESS_HREF} className="landing-mint-grid-link" aria-label="Open full mint progress grid">
      <div className="landing-mint-grid-wrap">
        <div
          className="landing-mint-grid"
          style={{
            gridTemplateColumns: `repeat(${COLS}, 1fr)`,
          }}
          aria-hidden="true"
        >
          {cells.map((lit, i) => (
            <span key={i} className={`landing-mint-grid-cell${lit ? ' is-minted' : ''}`} />
          ))}
        </div>
        {recentIds.length > 0 ? (
          <ol className="landing-mint-grid-recent">
            {recentIds.map((id) => (
              <li key={id}>
                <img
                  src={`/images/${id}.webp`}
                  alt=""
                  width="40"
                  height="40"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallback === '1') return;
                    img.dataset.fallback = '1';
                    img.src = `/landing/art/hover/${id}.jpg`;
                  }}
                />
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      <span className="landing-mint-grid-caption">Tap for the full 10,000-ape grid →</span>
    </a>
  );
}