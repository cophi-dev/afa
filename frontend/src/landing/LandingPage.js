import React, { useEffect, useState } from 'react';
import AfaNav from './AfaNav';
import RevealSection from './RevealSection';
import HoverGridImage from './HoverGridImage';
import './LandingPage.css';

const P = process.env.PUBLIC_URL || '';
const GRID_VIEW_URL = 'https://afa-mint-progress.vercel.app';

const CLAIM_BLOCKS = [
  {
    title: 'Exclusivity',
    body: 'Ape Facing Apes are available exclusively for BAYC Members. This is a community-driven, art-focused experience.',
  },
  {
    title: 'Security',
    body: 'You will never need to connect your BAYC wallet. Your Ape Facing Ape will be minted into the wallet that holds the BAYC counterpart.',
  },
  {
    title: 'Apebound Tokenomics',
    body: 'Every Ape Facing Ape is bound to their original BAYC counterpart. If a BAYC changes hands, the new holder can claim the AFA counterpart for free (gas only) Ape Facing Apes can otherwise not be transferred or sold.',
  },
  {
    title: 'Rights',
    body: 'We are a respectful contribution to the Ape ecosystem, and want to increase the marketability of your asset. You’ll have full IP rights.',
  },
  {
    title: 'Gifting',
    body: 'If you want to make one Ape happy, you can gift an AFA, and it will automatically be minted into their BAYC wallet. If you want to make many Apes happy, you can contact us directly to place a bulk order. Imagine gifting Eminem, Snoop, or founders Gordo and Garga their Ape?',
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

function useMintCount() {
  const [count, setCount] = useState(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/mints');
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Number.isInteger(data.count)) setCount(data.count);
      } catch {
        /* optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return count;
}

export default function LandingPage() {
  const mintCount = useMintCount();

  useEffect(() => {
    document.documentElement.classList.add('landing-active');
    document.body.classList.add('landing-active', 'afa-has-unified-nav');
    return () => {
      document.documentElement.classList.remove('landing-active');
      document.body.classList.remove('landing-active', 'afa-has-unified-nav');
    };
  }, []);

  return (
    <div className="landing-page">
      <link rel="stylesheet" href={`${P}/landing/fonts/landing-fonts.css`} />
      <AfaNav active="landing" />
      <main>
        <section className="landing-hero" aria-labelledby="landing-hero-title">
          <RevealSection className="landing-hero-inner" immediate>
            <LandingHeroVideo />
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
          </RevealSection>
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
                  return (
                    <div key={tile.id} className="landing-art-cell landing-art-cell--image">
                      <HoverGridImage defaultSrc={src} alt="" />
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
                <video
                  className="landing-craft-video"
                  src={`${P}/landing/sketch.mp4`}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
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

        <section id="the-claim" className="landing-claim" aria-labelledby="landing-claim-heading">
          <div className="landing-container">
            <RevealSection>
              <h2 id="landing-claim-heading" className="landing-claim-title">
                THE <span>CLAIM</span>
              </h2>
            </RevealSection>
            <div className="landing-claim-blocks">
              {CLAIM_BLOCKS.map((block) => (
                <RevealSection key={block.title} className="landing-claim-block">
                  <h3>{block.title}</h3>
                  <p>{block.body}</p>
                </RevealSection>
              ))}
            </div>
            <RevealSection className="landing-claim-cta">
              <a href="/claim" className="landing-claim-btn">
                CLAIM YOUR APE
              </a>
              <p className="landing-claim-secondary">
                <a href="/editor">Open the editor</a>
                {mintCount != null ? (
                  <>
                    {' '}
                    ·{' '}
                    <a href={GRID_VIEW_URL} target="_blank" rel="noopener noreferrer">
                      {mintCount.toLocaleString()} / 10,000 minted
                    </a>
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
              <img src={`${P}/landing/social/twitter.svg`} alt="" width="32" height="32" />
            </a>
            <a href="https://discord.gg/rhae49rStA" target="_blank" rel="noopener noreferrer" aria-label="Discord">
              <img src={`${P}/landing/social/discord.svg`} alt="" width="32" height="32" />
            </a>
            <a
              href="https://opensea.io/collection/apefacingapes"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="OpenSea"
            >
              <img src={`${P}/landing/social/opensea.svg`} alt="" width="32" height="32" />
            </a>
            <a
              href="https://etherscan.io/address/0xfaa0e99ef34eae8b288cfeeaea4bf4f5b5f2eae7"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Etherscan"
            >
              <img src={`${P}/landing/social/etherscan.svg`} alt="" width="32" height="32" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LandingHeroVideo() {
  return (
    <div className="landing-hero-video-wrap">
      <video
        className="landing-hero-video"
        src={`${P}/landing/home.mp4`}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      />
    </div>
  );
}