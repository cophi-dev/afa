import React, { useCallback, useEffect, useState } from 'react';
import SiteBar from './SiteBar';
import { formatMintCount, useMintCount } from './hooks/useMintCount';
import {
  LANDING_GRID_IMAGES,
  landingGridSrc,
  landingSwapSrc,
  randomSwapId,
} from './landing/landingArtConfig';
import { IconDiscord, IconEtherscan, IconOpenSea, IconX } from './landing/SocialIcons';
import './LandingPage.css';

const MINT_PROGRESS_URL = 'https://afa-mint-progress.vercel.app';
const YUGA_CERT_URL =
  'https://madeby.yuga.com/apes/product/0xa1cb9b9a39affd5fec7eac706d1101a07425e6e321df9ccda26c20432e0d38ba';

function MintCounterPill({ className = '' }) {
  const { count, total, ready } = useMintCount();
  const label = formatMintCount(count, total);
  return (
    <div
      className={`landing-mint-pill${className ? ` ${className}` : ''}${ready ? ' is-ready' : ''}`}
      aria-live="polite"
    >
      <span className="landing-mint-pill-value">{label ?? '\u00A0'}</span>
      <span className="landing-mint-pill-suffix"> minted</span>
    </div>
  );
}

function ArtGridCell({ id }) {
  const defaultSrc = landingGridSrc(id);
  const [src, setSrc] = useState(defaultSrc);

  const onEnter = useCallback(() => {
    const swapId = randomSwapId([id]);
    setSrc(landingSwapSrc(swapId));
  }, [id]);

  const onLeave = useCallback(() => {
    setSrc(defaultSrc);
  }, [defaultSrc]);

  return (
    <div
      className="landing-art-cell landing-art-cell--image"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      onBlur={onLeave}
    >
      <img src={src} alt="" loading="lazy" decoding="async" />
    </div>
  );
}

export default function LandingPage() {
  const { count, total, ready } = useMintCount();
  const progressPct = count != null ? Math.min(100, (count / total) * 100) : 0;

  useEffect(() => {
    document.title = 'Ape Facing Apes';
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', 'Change your perspective.');
  }, []);

  return (
    <div className="landing-page">
      <SiteBar active="home" variant="landing" />
      <main>
        <section className="landing-hero" aria-labelledby="landing-hero-title">
          <div className="landing-hero-video-wrap">
            <video
              className="landing-hero-video"
              src={`${process.env.PUBLIC_URL || ''}/landing/home.mp4`}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
          </div>
          <div className="landing-hero-copy">
            <img
              className="landing-hero-logo"
              src={`${process.env.PUBLIC_URL || ''}/landing/logo-text.svg`}
              alt=""
              width={1491}
              height={132}
            />
            <h1 id="landing-hero-title" className="visually-hidden">
              Ape Facing Apes
            </h1>
            <div className="landing-hero-ctas">
              <a className="landing-btn landing-btn--primary" href="/claim">
                Mint &amp; Claim
              </a>
              <a className="landing-btn landing-btn--ghost" href="/editor">
                Open 3D Editor
              </a>
            </div>
            <MintCounterPill />
          </div>
        </section>

        <section className="landing-statement">
          <p>
            Viewing the legendary <span className="landing-break" />
            BAYC Collection from an <span className="landing-break" />
            entirely new perspective.
          </p>
        </section>

        <section id="art" className="landing-art" aria-labelledby="landing-art-heading">
          <h2 id="landing-art-heading" className="visually-hidden">
            Art
          </h2>
          <div className="landing-art-grid">
            <div className="landing-art-cell landing-art-cell--label" style={{ background: '#82B7C3' }}>
              <span>For Apes</span>
              <span>By Apes</span>
            </div>
            <ArtGridCell id={LANDING_GRID_IMAGES[0].id} />
            <ArtGridCell id={LANDING_GRID_IMAGES[1].id} />
            <ArtGridCell id={LANDING_GRID_IMAGES[2].id} />
            <ArtGridCell id={LANDING_GRID_IMAGES[3].id} />
            <div className="landing-art-cell landing-art-cell--label" style={{ background: '#E4E4A8' }}>
              <span>SUPER</span>
              <span>HIGH</span>
              <span>RES</span>
            </div>
            <ArtGridCell id={LANDING_GRID_IMAGES[4].id} />
            <div className="landing-art-cell landing-art-cell--label" style={{ background: '#6F5D70' }}>
              <span>100%</span>
              <span>HAND</span>
              <span>DRAWN</span>
            </div>
            <ArtGridCell id={LANDING_GRID_IMAGES[5].id} />
          </div>
        </section>

        <section className="landing-craft">
          <div className="landing-craft-media">
            <video
              src={`${process.env.PUBLIC_URL || ''}/landing/sketch.mp4`}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
          </div>
          <div className="landing-craft-copy">
            <h2>1078 HOURS.</h2>
            <p>
              That&apos;s how long it takes to create 168 hand-drawn traits with laser-eyed precision.
            </p>
            <p className="landing-credit">
              Every asset was illustrated by hand by Gratwanderer (
              <a href="https://x.com/Gratwanderer_" target="_blank" rel="noopener noreferrer">
                @Gratwanderer_
              </a>
              ), bringing 10,000 Ape Facing Apes to life.
            </p>
          </div>
        </section>

        <section className="landing-editor-showcase" aria-labelledby="landing-editor-heading">
          <div className="landing-editor-showcase-copy">
            <h2 id="landing-editor-heading">3D Vinyl Ape Editor</h2>
            <p>
              Dress your Ape Facing Ape with custom traits and export crisp 2D looks or full 3D vinyl renders —
              built for collectors who want more than a profile picture.
            </p>
            <a className="landing-btn landing-btn--primary" href="/editor">
              Open 3D Editor
            </a>
          </div>
          <div className="landing-editor-showcase-media">
            <div className="landing-editor-3d-strip">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <img
                  key={n}
                  src={`${process.env.PUBLIC_URL || ''}/xmas/3d_0${n}_${n === 1 ? '8349' : n === 2 ? '23' : n === 3 ? '6767' : n === 4 ? '5207' : n === 5 ? '6634' : '420'}.jpg`}
                  alt=""
                  loading="lazy"
                />
              ))}
            </div>
            <video
              className="landing-editor-overview"
              src={`${process.env.PUBLIC_URL || ''}/overview.mp4`}
              poster={`${process.env.PUBLIC_URL || ''}/overview-poster.webp`}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
          </div>
        </section>

        <section id="claim" className="landing-claim" aria-labelledby="landing-claim-heading">
          <h2 id="landing-claim-heading">THE CLAIM</h2>
          <div className="landing-claim-blocks">
            <article>
              <h3>Exclusivity</h3>
              <p>
                Ape Facing Apes are available exclusively for BAYC members. This is a community-driven,
                art-focused experience.
              </p>
            </article>
            <article>
              <h3>Security</h3>
              <p>
                You will never need to connect your BAYC wallet. Your Ape Facing Ape is minted into the wallet
                that holds the matching BAYC counterpart.
              </p>
            </article>
            <article>
              <h3>Apebound tokenomics</h3>
              <p>
                Every Ape Facing Ape is bound to its original BAYC. When a BAYC changes hands, the new holder can
                reclaim the AFA for free (gas only) via <code>callToApe</code>. Otherwise AFAs are non-transferable.
              </p>
            </article>
            <article>
              <h3>Full IP rights</h3>
              <p>
                We are a respectful contribution to the Ape ecosystem and want to increase the marketability of
                your asset. You&apos;ll have full IP rights.
              </p>
            </article>
            <article>
              <h3>Gifting</h3>
              <p>
                Anyone can mint any unminted BAYC ID—including as a gift—and the AFA is delivered straight into the
                current BAYC owner&apos;s wallet. Bulk orders? Reach out on X or Discord.
              </p>
            </article>
          </div>

          <div className="landing-steps" aria-label="How mint and claim works">
            <div className="landing-step">
              <span className="landing-step-num">1</span>
              <p>Enter a BAYC ID</p>
            </div>
            <div className="landing-step">
              <span className="landing-step-num">2</span>
              <p>
                Mint for 0.05 ETH or 69 APE, or reclaim with <code>callToApe</code> if already minted
              </p>
            </div>
            <div className="landing-step">
              <span className="landing-step-num">3</span>
              <p>Dress &amp; render in the 2D / 3D Editor</p>
            </div>
          </div>

          <a className="landing-btn landing-btn--primary landing-btn--wide" href="/claim">
            Mint &amp; Claim
          </a>
        </section>

        <section className="landing-progress" aria-labelledby="landing-progress-heading">
          <h2 id="landing-progress-heading">Mint progress</h2>
          <p className="landing-progress-count">
            {ready && count != null ? (
              <>
                <strong>{count.toLocaleString('en-US')}</strong> / {total.toLocaleString('en-US')} minted
              </>
            ) : (
              <span className="landing-progress-placeholder" aria-hidden="true">
                &nbsp;
              </span>
            )}
          </p>
          <div
            className="landing-progress-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={count ?? 0}
            aria-label="Mint progress"
          >
            <div className="landing-progress-fill" style={{ width: ready && count != null ? `${progressPct}%` : '0%' }} />
          </div>
          <a className="landing-link-mosaic" href={MINT_PROGRESS_URL} target="_blank" rel="noopener noreferrer">
            Explore the 10,000-ape mosaic →
          </a>
        </section>
      </main>

      <footer className="landing-footer">
        <a href={YUGA_CERT_URL} target="_blank" rel="noopener noreferrer" className="landing-footer-cert">
          <img src={`${process.env.PUBLIC_URL || ''}/landing/yuga-certificate.png`} alt="Made by Apes certificate" width={120} height={120} />
        </a>
        <div className="landing-footer-nav">
          <nav aria-label="Footer">
            <a href="/">Home</a>
            <a href="/editor">3D Editor</a>
            <a href="/claim">Mint &amp; Claim</a>
            <a href={MINT_PROGRESS_URL} target="_blank" rel="noopener noreferrer">
              Mint Progress
            </a>
          </nav>
          <div className="landing-footer-social">
            <a href="https://x.com/ApeFacingApes" target="_blank" rel="noopener noreferrer" aria-label="X">
              <IconX />
            </a>
            <a href="https://opensea.io/collection/apefacingapes" target="_blank" rel="noopener noreferrer" aria-label="OpenSea">
              <IconOpenSea />
            </a>
            <a href="https://discord.gg/rhae49rStA" target="_blank" rel="noopener noreferrer" aria-label="Discord">
              <IconDiscord />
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