import React, { useCallback, useEffect, useRef, useState } from 'react';

const P = process.env.PUBLIC_URL || '';

const IMG_2D = `${P}/landing/editor/2d_9502.jpg`;
const IMG_3D = `${P}/landing/editor/3d_9502.jpg`;
const IMG_ALT = `${P}/landing/editor/3d_2622_frog.jpg`;

const MIN_SPLIT = 8;
const MAX_SPLIT = 92;

function clampSplit(value) {
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, value));
}

export default function LandingEditorShowcase() {
  const [view, setView] = useState('compare');
  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef(null);

  const setSplitFromClientX = useCallback((clientX) => {
    const frame = frameRef.current;
    if (!frame) return;
    const { left, width } = frame.getBoundingClientRect();
    if (width <= 0) return;
    const pct = ((clientX - left) / width) * 100;
    setSplit(clampSplit(pct));
  }, []);

  useEffect(() => {
    if (!dragging) return undefined;

    const onMove = (e) => {
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      setSplitFromClientX(x);
    };
    const onEnd = () => setDragging(false);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [dragging, setSplitFromClientX]);

  const onSliderKeyDown = (e) => {
    if (view !== 'compare') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplit((s) => clampSplit(s - 2));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplit((s) => clampSplit(s + 2));
    }
  };

  const startDrag = (e) => {
    e.preventDefault();
    setDragging(true);
    const x = e.clientX ?? e.touches?.[0]?.clientX;
    if (x != null) setSplitFromClientX(x);
  };

  return (
    <div className="landing-editor-showcase">
      <div
        ref={frameRef}
        className={`landing-editor-compare${view === 'alt' ? ' landing-editor-compare--alt' : ''}`}
      >
        {view === 'compare' ? (
          <>
            <img
              src={IMG_2D}
              alt=""
              className="landing-editor-compare-img landing-editor-compare-img--base"
              decoding="async"
            />
            <div
              className="landing-editor-compare-clip"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              aria-hidden="true"
            >
              <img src={IMG_3D} alt="" className="landing-editor-compare-img" decoding="async" />
            </div>
            <span className="landing-editor-compare-label landing-editor-compare-label--left">2D HAND-DRAWN</span>
            <span className="landing-editor-compare-label landing-editor-compare-label--right">3D CINEMA CGI</span>
            <button
              type="button"
              className={`landing-editor-compare-handle${dragging ? ' is-dragging' : ''}`}
              style={{ left: `${split}%` }}
              onMouseDown={startDrag}
              onTouchStart={startDrag}
              onKeyDown={onSliderKeyDown}
              aria-label="Compare 2D and 3D render"
              aria-valuemin={MIN_SPLIT}
              aria-valuemax={MAX_SPLIT}
              aria-valuenow={Math.round(split)}
              role="slider"
              aria-orientation="horizontal"
            >
              <span className="landing-editor-compare-line" aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            <img
              src={IMG_ALT}
              alt=""
              className="landing-editor-compare-img landing-editor-compare-img--solo"
              decoding="async"
            />
            <span className="landing-editor-compare-label landing-editor-compare-label--solo">#2622 · 3D CINEMA CGI</span>
          </>
        )}
      </div>

      <div className="landing-editor-showcase-alts" role="tablist" aria-label="Editor render previews">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'compare'}
          className={`landing-editor-alt-pill${view === 'compare' ? ' is-active' : ''}`}
          onClick={() => setView('compare')}
        >
          <img src={IMG_3D} alt="" width="48" height="48" decoding="async" />
          <span>#9502 · 2D ↔ 3D</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'alt'}
          className={`landing-editor-alt-pill${view === 'alt' ? ' is-active' : ''}`}
          onClick={() => setView('alt')}
        >
          <img src={IMG_ALT} alt="" width="48" height="48" decoding="async" />
          <span>#2622 · 3D Cinema CGI</span>
        </button>
      </div>
    </div>
  );
}