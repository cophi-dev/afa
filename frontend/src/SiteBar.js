import React, { useState } from 'react';
import './SiteBar.css';

const GRID_VIEW_URL = 'https://afa-mint-progress.vercel.app';

const NAV = [
  { id: 'home', href: '/', label: 'Home' },
  { id: 'editor', href: '/editor', label: '3D Editor' },
  { id: 'claim', href: '/claim', label: 'Mint & Claim' },
  { id: 'progress', href: GRID_VIEW_URL, label: 'Mint Progress', external: true },
];

function NavLink({ item, active, onNavigate }) {
  const isActive = active === item.id;
  const className = `site-bar-nav-link${isActive ? ' is-active' : ''}`;
  if (item.external) {
    return (
      <a href={item.href} className={className} target="_blank" rel="noopener noreferrer">
        {item.label}
      </a>
    );
  }
  return (
    <a href={item.href} className={className} onClick={onNavigate}>
      {item.label}
    </a>
  );
}

export default function SiteBar({ active, xmasEdition = false, variant = 'unified' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const useUnified = variant === 'unified' || variant === 'landing';

  if (!useUnified) {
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
          <a href="/claim" className={`site-bar-link${active === 'claim' ? ' is-active' : ''}`}>
            Mint &amp; Claim
          </a>
          <a href={GRID_VIEW_URL} target="_blank" rel="noopener noreferrer" className="site-bar-link">
            Mint Progress
          </a>
        </nav>
      </header>
    );
  }

  return (
    <header
      className={`site-bar site-bar--unified${menuOpen ? ' site-bar--menu-open' : ''}${xmasEdition ? ' site-bar--xmas' : ''}`}
      style={{ position: 'relative' }}
    >
      <a href="/" className="site-bar-brand" aria-label="Ape Facing Apes home" onClick={closeMenu}>
        <img src="./logo-mark.png" alt="" width="240" height="207" className="site-bar-logo" />
        <span className="site-bar-wordmark">
          Ape Facing Apes
          {xmasEdition ? <span className="site-bar-xmas-badge"> Xmas 2026</span> : null}
        </span>
      </a>
      <nav className="site-bar-nav" aria-label="Site">
        {NAV.map((item) => (
          <NavLink key={item.id} item={item} active={active} onNavigate={closeMenu} />
        ))}
        <a href="/claim" className="site-bar-cta">
          Claim
        </a>
      </nav>
      <button
        type="button"
        className="site-bar-menu-btn"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        <span />
        <span />
        <span />
      </button>
      <div className="site-bar-mobile-panel" role="dialog" aria-label="Menu">
        {NAV.map((item) =>
          item.external ? (
            <a key={item.id} href={item.href} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>
              {item.label}
            </a>
          ) : (
            <a key={item.id} href={item.href} onClick={closeMenu}>
              {item.label}
            </a>
          )
        )}
        <a href="/claim" className="site-bar-cta-mobile" onClick={closeMenu}>
          Claim
        </a>
      </div>
    </header>
  );
}