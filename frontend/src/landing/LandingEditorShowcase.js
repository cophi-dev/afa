import React, { useEffect, useMemo, useState } from 'react';
import {
  IMG_3D_CINEMA,
  SHOWCASE_CATEGORIES,
  SHOWCASE_MODES,
  SHOWCASE_RENDER_SIZE,
  SHOWCASE_TOKEN_ID,
  activeOptionId,
  buildShowcaseImageUrl,
  mergeShowcaseLook,
} from './landingEditorShowcaseConfig';

export default function LandingEditorShowcase() {
  const [mode, setMode] = useState('dress');
  const [category, setCategory] = useState('outfit');
  const [look, setLook] = useState({
    hat: '',
    outfit: '',
    eyes: '',
    mouth: '',
    hand: '',
    scene: '',
  });
  const [displaySrc, setDisplaySrc] = useState(() => buildShowcaseImageUrl({}));
  const [loading, setLoading] = useState(false);

  const targetSrc = useMemo(
    () => (mode === 'cinema' ? IMG_3D_CINEMA : buildShowcaseImageUrl(look)),
    [mode, look],
  );

  useEffect(() => {
    if (mode === 'cinema') {
      setDisplaySrc(IMG_3D_CINEMA);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = targetSrc;
    const commit = () => {
      if (cancelled) return;
      setDisplaySrc(targetSrc);
      setLoading(false);
    };
    if (img.decode) {
      img.decode().then(commit).catch(commit);
    } else {
      img.onload = commit;
      img.onerror = commit;
    }
    return () => {
      cancelled = true;
    };
  }, [targetSrc, mode]);

  const activeCategory = SHOWCASE_CATEGORIES.find((c) => c.id === category) || SHOWCASE_CATEGORIES[0];

  const onPickOption = (patch) => {
    setLook((prev) => mergeShowcaseLook(prev, patch));
  };

  return (
    <div className="landing-editor-showcase">
      <div className={`landing-editor-stage${loading ? ' is-loading' : ''}`}>
        {mode === 'dress' ? (
          <img
            src={displaySrc}
            alt=""
            className="landing-editor-stage-img"
            width={SHOWCASE_RENDER_SIZE}
            height={SHOWCASE_RENDER_SIZE}
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallback === '1') return;
              img.dataset.fallback = '1';
              img.src = buildShowcaseImageUrl({});
            }}
          />
        ) : (
          <img
            src={IMG_3D_CINEMA}
            alt=""
            className="landing-editor-stage-img"
            width={SHOWCASE_RENDER_SIZE}
            height={SHOWCASE_RENDER_SIZE}
            decoding="async"
          />
        )}
        <span className="landing-editor-stage-badge">
          {mode === 'cinema' ? '#2622 · 3D CINEMA CGI' : `#${SHOWCASE_TOKEN_ID} · LIVE EDITOR LOOK`}
        </span>
        {loading ? <span className="landing-editor-stage-loading" aria-live="polite">Updating…</span> : null}
      </div>

      <div className="landing-editor-mode-tabs" role="tablist" aria-label="Editor preview mode">
        {SHOWCASE_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={`landing-editor-mode-tab${mode === item.id ? ' is-active' : ''}`}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode === 'dress' ? (
        <div className="landing-editor-wardrobe">
          <div className="landing-editor-cat-tabs" role="tablist" aria-label="Trait categories">
            {SHOWCASE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                className={`landing-editor-cat-tab${category === cat.id ? ' is-active' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="landing-editor-trait-pills" role="tabpanel" aria-label={`${activeCategory.label} options`}>
            {activeCategory.options.map((opt) => {
              const selected = activeOptionId(category, look) === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`landing-editor-trait-pill${selected ? ' is-active' : ''}`}
                  onClick={() => onPickOption(opt.patch)}
                  onMouseEnter={() => {
                    if (mode !== 'dress') return;
                    const preload = new Image();
                    preload.src = buildShowcaseImageUrl(mergeShowcaseLook(look, opt.patch));
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="landing-editor-cinema-note">
          Studio-lit Cinema CGI vinyl — same pipeline as the editor&apos;s 1-click 3D render.
        </p>
      )}
    </div>
  );
}