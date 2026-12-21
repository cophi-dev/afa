import React from 'react';

const GRID_VIEW_URL = 'https://afa-mint-progress.vercel.app';

export default function SiteBar({ active, xmasEdition = false }) {
  return (
    <header className={`site-bar${xmasEdition ? ' site-bar--xmas' : ''}`}>
      <a href="/" className="site-bar-brand" aria-label="AFA Editor home">
        <img src="./logo-mark.png" alt="Ape Facing Apes" width="240" height="207" className="site-bar-logo" />
        <span className="site-bar-title">
          Editor
          {xmasEdition ? <span className="site-bar-xmas-badge">Xmas 2026</span> : null}
        </span>
      </a>
      <nav className="site-bar-nav" aria-label="Site">
        <a
          href="/claim"
          className={`site-bar-link${active === 'claim' ? ' is-active' : ''}`}
        >
          Mint &amp; Claim
        </a>
        <a href={GRID_VIEW_URL} target="_blank" rel="noopener noreferrer" className="site-bar-link">
          Mint Progress
        </a>
      </nav>
    </header>
  );
}