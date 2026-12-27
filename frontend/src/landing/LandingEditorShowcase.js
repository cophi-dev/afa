import React, { useState } from 'react';

const P = process.env.PUBLIC_URL || '';

const MODES = [
  { id: '2d', label: '2D Scene', ape: '2700', bg: '#1a1a1a' },
  { id: 'bg', label: 'Background', ape: '2372', bg: 'linear-gradient(180deg, #82B7C3 0%, #0a0a0a 70%)' },
  { id: '3d', label: 'Cinema CGI', ape: '698', bg: '#0f172a' },
];

export default function LandingEditorShowcase() {
  const [mode, setMode] = useState('2d');
  const active = MODES.find((m) => m.id === mode) || MODES[0];
  const apeSrc = `${P}/landing/art/grid/${active.ape}.jpg`;

  return (
    <div className="landing-editor-showcase">
      <div className="landing-editor-showcase-frame">
        <div className="landing-editor-showcase-chrome" role="presentation">
          <div className="landing-editor-showcase-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span className="landing-editor-showcase-title">AFA Editor</span>
        </div>
        <div className="landing-editor-showcase-modes" role="tablist" aria-label="Editor modes preview">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === mode}
              className={`landing-editor-showcase-mode${item.id === mode ? ' is-active' : ''}`}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          className="landing-editor-showcase-stage"
          style={{ background: active.bg }}
        >
          <img
            src={apeSrc}
            alt=""
            className="landing-editor-showcase-ape"
            width="800"
            height="800"
            decoding="async"
          />
          {mode === '3d' ? (
            <span className="landing-editor-showcase-badge" aria-hidden="true">
              Cinema CGI
            </span>
          ) : null}
        </div>
      </div>
      <a href="/editor" className="landing-btn landing-btn--primary landing-editor-showcase-cta">
        Launch editor
      </a>
    </div>
  );
}