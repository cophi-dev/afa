import React, { useState, useMemo } from 'react';
import { parseTokenIdInput } from '../utils/tokenId';
import { XMAS_SHOWCASE_LOOKS } from '../utils/xmas2026';

const MINT_URL = '/claim?utm_source=afa-editor&utm_medium=referral&utm_campaign=unminted-preview';

function xmasImageSrc(file) {
  return `${process.env.PUBLIC_URL || ''}/xmas/${file}`;
}

export default function XmasHero({ mintedIds, onSubmitId, onTryXmasLook }) {
  const [value, setValue] = useState('');
  const [heroIdError, setHeroIdError] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const look = XMAS_SHOWCASE_LOOKS[activeIdx] || XMAS_SHOWCASE_LOOKS[0];

  const pick = useMemo(() => (arr) => arr[Math.floor(Math.random() * arr.length)], []);

  const submit = (e) => {
    e.preventDefault();
    setHeroIdError('');
    const parsed = parseTokenIdInput(value);
    if (parsed.ok) onSubmitId(parsed.value);
    else if (parsed.reason === 'invalid_range') {
      setHeroIdError('Enter a token ID from 0 to 9999.');
    } else {
      document.getElementById('hero-token-id')?.focus();
    }
  };

  const tryRandom = () => {
    if (!mintedIds.length) return;
    onSubmitId(String(pick(mintedIds)));
  };

  const tryLook = () => {
    onTryXmasLook(look.id, {
      hat: look.hat,
      outfit: look.outfit,
      hand: look.hand,
      extra: look.extra,
    });
  };

  return (
    <section className="hero hero--try hero--xmas" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="hero-eyebrow hero-eyebrow--xmas">Holiday drop · Xmas edition</p>
        <h1 id="hero-title" className="hero-title">Dress your ape for the holidays.</h1>
        <p className="hero-lede">
          Xmas Cap, Jacket, Candle, and Snow — in the editor and in Cinema CGI renders already in the wild.
        </p>
        <div className="hero-art xmas-showcase">
          <div className="xmas-showcase-stage">
            <img
              key={look.image}
              src={xmasImageSrc(look.image)}
              alt={`${look.name} wearing ${look.traitsLabel} — 3D Cinema CGI render`}
              width="520"
              height="520"
              className="xmas-showcase-img"
              decoding="async"
            />
          </div>
          <div className="xmas-showcase-meta">
            <div className="xmas-showcase-copy">
              <span className="xmas-showcase-name">{look.name}</span>
              <span className="xmas-showcase-fur">{look.fur}</span>
              <span className="xmas-showcase-traits">{look.traitsLabel}</span>
            </div>
            <button type="button" className="hero-style-link xmas-try-link" onClick={tryLook}>
              Try this look →
            </button>
          </div>
          <div className="xmas-showcase-pills" role="tablist" aria-label="Featured Xmas 3D looks">
            {XMAS_SHOWCASE_LOOKS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIdx}
                className={`xmas-pill ${idx === activeIdx ? 'is-active' : ''}`}
                onClick={() => setActiveIdx(idx)}
              >
                <img src={xmasImageSrc(item.image)} alt="" width="40" height="40" />
                <span>#{item.id}</span>
              </button>
            ))}
          </div>
        </div>
        <form className="hero-form" onSubmit={submit} role="search">
          <label htmlFor="hero-token-id" className="visually-hidden">Ape ID</label>
          <input
            id="hero-token-id"
            className="hero-input"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ape ID, e.g. 8349"
            value={value}
            onChange={(e) => { setHeroIdError(''); setValue(e.target.value.replace(/[^0-9]/g, '').slice(0, 5)); }}
          />
          <button type="submit" className="hero-cta hero-cta--xmas">Open your ape</button>
        </form>
        {heroIdError ? <p className="token-id-error" role="alert">{heroIdError}</p> : null}
        <button type="button" className="hero-random" onClick={tryRandom} disabled={!mintedIds.length}>
          or try a random one
        </button>
        <p className="hero-secondary">
          Not minted yet? Try it on anyway. Your Ape stays blurred until it&apos;s yours.{' '}
          <a className="hero-mint-link" href={MINT_URL} target="_blank" rel="noopener noreferrer">Mint to reveal →</a>
        </p>
      </div>
    </section>
  );
}