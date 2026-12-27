import React, { useEffect, useRef, useState } from 'react';
import './AfaNav.css';

const PROGRESS_HREF = '/progress';
const LOGO_SRC = `${process.env.PUBLIC_URL || ''}/landing/logo.png`;

export default function AfaNav({ active = 'landing' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    document.body.classList.toggle('afa-nav-menu-open', menuOpen);
    return () => document.body.classList.remove('afa-nav-menu-open');
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  const artHref = active === 'landing' ? '#the-art' : '/#the-art';
  const claimHref = active === 'landing' ? '#the-claim' : '/#the-claim';

  return (
    <>
    <header className="afa-nav">
      <a href="/" className="afa-nav-logo" aria-label="Ape Facing Apes home" onClick={closeMenu}>
        <img src={LOGO_SRC} alt="" width="56" height="48" />
      </a>

      <nav className="afa-nav-center" aria-label="Primary">
        <a href={artHref} className="afa-nav-link">
          THE ART
        </a>
        <a
          href="/editor"
          className={`afa-nav-link afa-nav-link--editor${active === 'editor' ? ' is-active' : ''}`}
        >
          EDITOR
        </a>
        <a
          href={PROGRESS_HREF}
          className={`afa-nav-link afa-nav-link--progress${active === 'progress' ? ' is-active' : ''}`}
        >
          PROGRESS
        </a>
        <a href={claimHref} className="afa-nav-link">
          THE CLAIM
        </a>
      </nav>

      <div className="afa-nav-claim-wrap">
        <a href="/claim" className="afa-nav-claim">
          CLAIM
        </a>
      </div>

      <button
        type="button"
        className="afa-nav-menu-btn"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        aria-controls="afa-nav-mobile-panel"
        onClick={() => setMenuOpen((o) => !o)}
      >
        <span />
        <span />
        <span />
      </button>

      <div
        id="afa-nav-mobile-panel"
        ref={panelRef}
        className={`afa-nav-mobile${menuOpen ? ' is-open' : ''}`}
        role="dialog"
        aria-label="Menu"
      >
        <a href="/claim" className="afa-nav-mobile-claim" onClick={closeMenu}>
          CLAIM
        </a>
        <a href="/editor" className="afa-nav-mobile-link" onClick={closeMenu}>
          EDITOR
        </a>
        <a href="/progress" className="afa-nav-mobile-link" onClick={closeMenu}>
          PROGRESS
        </a>
        <a href={artHref} className="afa-nav-mobile-link" onClick={closeMenu}>
          THE ART
        </a>
        <a href={claimHref} className="afa-nav-mobile-link" onClick={closeMenu}>
          THE CLAIM
        </a>
      </div>
    </header>
    <div className="afa-nav-spacer" aria-hidden="true" />
    </>
  );
}