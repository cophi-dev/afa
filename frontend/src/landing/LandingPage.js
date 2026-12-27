import React, { useEffect, useRef } from 'react';
import { formatMintCount, useMintCount } from '../hooks/useMintCount';
import AfaNav from './AfaNav';
import RevealSection from './RevealSection';
import HoverGridImage from './HoverGridImage';
import { IconDiscord, IconEtherscan, IconOpenSea, IconX } from './SocialIcons';
import './LandingPage.css';

const P = process.env.PUBLIC_URL || '';

const CLAIM_BLOCKS = [
  {
    title: 'Exclusivity',
    body: 'Ape Facing Apes are available exclusively for BAYC members. This is a community-driven, art-focused experience.',
    highlight: false,
  },
  {
    title: 'Security',
    body: 'You never need to connect your BAYC vault. Mint from any burner or hot wallet—your hand-drawn AFA is delivered straight into the wallet that holds the BAYC.',
    highlight: true,
  },
  {
    title: 'Apebound Tokenomics',
    body: 'Every Ape Facing Ape is bound to their original BAYC counterpart. If a BAYC changes hands, the new holder can claim the AFA counterpart for free (gas only). Ape Facing Apes can otherwise not be transferred or sold.',
    highlight: false,
  },
  {
    title: 'Rights',
    body: 'We are a respectful contribution to the Ape ecosystem, and want to increase the marketability of your asset. You’ll have full IP rights.',
    highlight: false,
  },
  {
    title: 'Gifting',
    body: 'Gift an AFA and it is minted directly into the recipient’s BAYC wallet. Contact us for bulk gifting—imagine surprising Eminem, Snoop, or founders Gordo and Garga with their Ape?',
    highlight: false,
  },
];

const GRID_TILES = [
  { type: 'label', bg: '#82B7C3', lines: ['For Apes', 'By Apes'] },
  { type: 'image', id: '2326' },
  { type: 'image', id: '2372' },
  { type: 'image', id: '2700' },
  { type: 'image', id: '681' },
  { type: 'label', bg: '#E4E4A8', lines: ['SUPER', 'HIGH', 'RES'] },
  { type: 'image', id: '2703' },
  { type: 'label', bg: '#6F5D70', lines: ['100%', 'HAND', 'DRAWN'] },
  { type: 'image', id: '698' },
];

const EDITOR_FEATURES = [
  {
    kicker: '2D Studio',
    title: 'Custom PFP scenes',
    body: 'Layer backgrounds, traits, and poses into editorial-grade 2D compositions for any minted AFA.',
  },
  {
    kicker: 'Backgrounds',
    title: 'Curated sets & customs',
    body: 'Drop your ape into signature AFA environments—or build bespoke backdrops for drops and social.',
  },
  {
    kicker: 'Cinema CGI',
    title: '3D vinyl renders',
    body: 'Generate tactile Cinema CGI of any AFA or BAYC with holder tools baked into the editor.',
  },
];

function useAutoplayVideo() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    el.muted = true;
    const tryPlay = () => {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    };

    tryPlay();

    const onVis = () => {
      if (document.visibilityState === 'visible') tryPlay();
    };
    document.addEventListener('visibilitychange', onVis);

    let observer;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) tryPlay();
          });
        },
        { threshold: 0.15 },
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (observer) observer.disconnect();
    };
  }, []);

  return ref;
}

function AutoplayVideo({ className, src, 'aria-label': ariaLabel }) {
  const ref = useAutoplayVideo();
  return (
    <video
      ref={ref}
      className={className}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-label={ariaLabel}
    />
  );
}

function MintProgressBar({ count, total, className = '', labelId }) {
  const pct = count != null ? Math.min(100, Math.max(0, (count / total) * 100)) : 0;
  const label = count != null ? formatMintCount(count, total) : 'Live on-chain';

  return (
    <div className={`landing-mint-bar${className ? ` ${className}` : ''}`}>
      <div className="landing-mint-bar-meta">
        <span className="landing-mint-bar-label" id={labelId}>
          Mint progress
        </span>
        <span className="landing-mint-bar-count">{label}</span>
      </div>
      <div
        className="landing-mint-bar-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={count ?? undefined}
        aria-labelledby={labelId}
      >
        <div className="landing-mint-bar-fill" style={{ width: count != null ? `${pct}%` : '0%' }} />
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { count, total, ready } = useMintCount();

  useEffect(() => {
    document.documentElement.classList.add('landing-active');
    document.body.classList.add('landing-active', 'afa-has-unified-nav');
    return () => {
      document.documentElement.classList.remove('landing-active');
      document.body.classList.remove('landing-active', 'afa-has-unified-nav');
    };
  }, []);

  let imageCycleIndex = 0;

  return (
    <div className="landing-page">
      <link rel="stylesheet" href={`${P}/landing/fonts/landing-fonts.css`} />
      <AfaNav active="landing" />
      <main>
        <section className="landing-hero" aria-labelledby="landing-hero-title">
          <RevealSection className="landing-hero-inner" immediate>
            <AutoplayVideo
              className="landing-hero-video"
              src={`${P}/landing/home.mp4`}
              aria-label="Ape Facing Apes hero motion"
            />
            <div className="landing-hero-wordmark">
              <img
                src={`${P}/landing/logo-text.svg`}
                alt=""
                width="1491"
                height="132"
                className="landing-hero-logo-text"
              />
              <h1 id="landing-hero-title" className="visually-hidden">
                Ape Facing Apes
              </h1>
            </div>
            <div className="landing-hero-actions">
              <a href="/editor" className="landing-btn landing-btn--primary">
                Open AFA Editor
              </a>
              <a href="/claim" className="landing-btn landing-btn--ghost">
                Claim your Ape
              </a>
            </div>
          </RevealSection>
        </section>

        <div className="landing-live-strip" aria-live="polite">
          <div className="landing-container landing-live-strip-inner">
            <MintProgressBar count={count} total={total} labelId="landing-hero-mint-label" />
            <a href="/progress" className="landing-live-strip-link">
              Live grid
              <span aria-hidden>→</span>
            </a>
          </div>
        </div>

        <section id="the-editor" className="landing-editor" aria-labelledby="landing-editor-heading">
          <div className="landing-container">
            <div className="landing-editor-grid">
              <RevealSection className="landing-editor-visual">
                <div className="landing-editor-video-frame">
                  <AutoplayVideo
                    className="landing-editor-video"
                    src={`${P}/overview.mp4`}
                    aria-label="Preview of the AFA Editor"
                  />
                </div>
              </RevealSection>
              <RevealSection className="landing-editor-copy">
                <p className="landing-eyebrow">AFA Editor</p>
                <h2 id="landing-editor-heading" className="landing-editor-heading">
                  Build scenes.
                  <br />
                  <span>Ship 3D.</span>
                </h2>
                <p className="landing-editor-lede">
                  The flagship studio for holders and fans—compose 2D PFPs, tune backgrounds, and render Cinema CGI
                  vinyl for any AFA or BAYC without leaving afa-editor.app.
                </p>
                <ul className="landing-editor-features">
                  {EDITOR_FEATURES.map((item) => (
                    <li key={item.kicker}>
                      <span className="landing-editor-feature-kicker">{item.kicker}</span>
                      <strong>{item.title}</strong>
                      <p>{item.body}</p>
                    </li>
                  ))}
                </ul>
                <a href="/editor" className="landing-btn landing-btn--primary landing-editor-cta">
                  Launch editor
                </a>
              </RevealSection>
            </div>
          </div>
        </section>

        <section className="landing-statement">
          <div className="landing-container landing-statement-inner">
            <RevealSection>
              <h2 className="landing-statement-text">
                Viewing the legendary
                <br />
                BAYC Collection from an
                <br />
                entirely new perspective.
              </h2>
            </RevealSection>
          </div>
        </section>

        <section id="the-art" className="landing-art" aria-labelledby="landing-art-heading">
          <h2 id="landing-art-heading" className="visually-hidden">
            Art
          </h2>
          <div className="landing-container">
            <RevealSection>
              <p className="landing-art-intro">
                Ten thousand hand-drawn portraits—each tile below cycles through the collection on its own rhythm.
              </p>
              <div className="landing-art-grid">
                {GRID_TILES.map((tile, i) => {
                  if (tile.type === 'label') {
                    return (
                      <div
                        key={`label-${i}`}
                        className="landing-art-cell landing-art-cell--label"
                        style={{ backgroundColor: tile.bg }}
                      >
                        <p>
                          {tile.lines.map((line, j) => (
                            <span key={line}>
                              {line}
                              {j < tile.lines.length - 1 ? <br /> : null}
                            </span>
                          ))}
                        </p>
                      </div>
                    );
                  }
                  const src = `${P}/landing/art/grid/${tile.id}.jpg`;
                  const cycleIdx = imageCycleIndex;
                  imageCycleIndex += 1;
                  return (
                    <div key={tile.id} className="landing-art-cell landing-art-cell--image">
                      <HoverGridImage defaultSrc={src} alt="" cycleIndex={cycleIdx} />
                    </div>
                  );
                })}
              </div>
            </RevealSection>
          </div>
        </section>

        <section className="landing-craft">
          <div className="landing-container landing-craft-inner">
            <div className="landing-craft-grid">
              <RevealSection className="landing-craft-video-wrap">
                <AutoplayVideo
                  className="landing-craft-video"
                  src={`${P}/landing/sketch.mp4`}
                  aria-label="Timelapse of hand-drawn AFA illustration"
                />
              </RevealSection>
              <RevealSection className="landing-craft-copy">
                <h2 className="landing-craft-heading">1078 HOURS.</h2>
                <p>
                  That’s how long it takes to create 168 hand-drawn traits with laser-eyed precision.
                </p>
                <p>
                  Every asset was illustrated by hand by Gratwanderer (
                  <a href="https://twitter.com/Gratwanderer_" target="_blank" rel="noopener noreferrer">
                    @Gratwanderer_
                  </a>
                  ), creating 10,000 hand-drawn Ape Facing Apes.
                </p>
              </RevealSection>
            </div>
          </div>
        </section>

        <section id="the-progress" className="landing-progress" aria-labelledby="landing-progress-heading">
          <div className="landing-container landing-progress-inner">
            <RevealSection>
              <p className="landing-eyebrow">On-chain</p>
              <h2 id="landing-progress-heading" className="landing-progress-heading">
                Live mint <span>progress</span>
              </h2>
              <p className="landing-progress-lede">
                Follow the mint in real time—every claim updates the grid on afa-editor.app.{' '}
                {ready && count == null ? 'Connecting to chain data…' : null}
              </p>
              <MintProgressBar count={count} total={total} className="landing-progress-bar" labelId="landing-progress-label" />
              <div className="landing-progress-actions">
                <a href="/progress" className="landing-btn landing-btn--primary">
                  Open mint grid
                </a>
                <a href="/claim" className="landing-btn landing-btn--ghost">
                  Claim now
                </a>
              </div>
            </RevealSection>
          </div>
        </section>

        <section id="the-claim" className="landing-claim" aria-labelledby="landing-claim-heading">
          <div className="landing-container">
            <RevealSection>
              <h2 id="landing-claim-heading" className="landing-claim-title">
                THE <span>CLAIM</span>
              </h2>
            </RevealSection>
            <div className="landing-claim-blocks">
              {CLAIM_BLOCKS.map((block) => (
                <RevealSection
                  key={block.title}
                  className={`landing-claim-block${block.highlight ? ' landing-claim-block--highlight' : ''}`}
                >
                  <h3>{block.title}</h3>
                  <p>{block.body}</p>
                </RevealSection>
              ))}
            </div>
            <RevealSection className="landing-claim-cta">
              <a href="/claim" className="landing-btn landing-btn--primary landing-claim-btn">
                Claim your Ape
              </a>
              <p className="landing-claim-secondary">
                <a href="/editor">Open the editor</a>
                {count != null ? (
                  <>
                    {' '}
                    ·{' '}
                    <a href="/progress">{formatMintCount(count, total)} minted</a>
                  </>
                ) : null}
              </p>
            </RevealSection>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <a
            href="https://madeby.yuga.com/apes/product/0xa1cb9b9a39affd5fec7eac706d1101a07425e6e321df9ccda26c20432e0d38ba"
            target="_blank"
            rel="noopener noreferrer"
            className="landing-footer-cert"
          >
            <img src={`${P}/landing/yuga-certificate.png`} alt="Made by Apes certificate" width="48" height="48" />
          </a>
          <div className="landing-footer-social">
            <a href="https://twitter.com/apefacingapes" target="_blank" rel="noopener noreferrer" aria-label="X">
              <IconX />
            </a>
            <a href="https://discord.gg/rhae49rStA" target="_blank" rel="noopener noreferrer" aria-label="Discord">
              <IconDiscord />
            </a>
            <a
              href="https://opensea.io/collection/apefacingapes"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="OpenSea"
            >
              <IconOpenSea />
            </a>
            <a
              href="https://etherscan.io/address/0xfaa0e99ef34eae8b288cfeeaea4bf4f5b5f2eae7"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Etherscan"
            >
              <IconEtherscan />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}