import React, { useEffect, useRef } from 'react';
import { formatMintCount, useMintCount } from '../hooks/useMintCount';
import AfaNav from './AfaNav';
import RevealSection from './RevealSection';
import HoverGridImage from './HoverGridImage';
import LandingEditorShowcase from './LandingEditorShowcase';
import LandingMintPreviewGrid from './LandingMintPreviewGrid';
import { preloadGalleryImages } from './galleryImagePreload';
import { GALLERY_CYCLE_POOL, gridSrcForId } from './hoverPool';
import './LandingPage.css';

const P = process.env.PUBLIC_URL || '';
const PROGRESS_HREF = '/progress';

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

const TEAM_MEMBERS = [
  {
    name: 'Gratwanderer',
    role: 'Illustrator',
    handle: '@Gratwanderer_',
    href: 'https://x.com/Gratwanderer_',
    photo: `${P}/landing/team/gratwanderer.png`,
  },
  {
    name: 'Srsly',
    role: 'Project Lead',
    handle: '@seriouslyaped',
    href: 'https://x.com/seriouslyaped',
    photo: `${P}/landing/team/srsly.jpg`,
  },
  {
    name: 'Cophi',
    role: 'Project Manager',
    handle: '@_cophi_',
    href: 'https://x.com/_cophi_',
    photo: `${P}/landing/team/cophi.jpg`,
  },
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

  useEffect(() => {
    const gridSrcs = GRID_TILES.filter((t) => t.type === 'image').map((t) => gridSrcForId(t.id));
    preloadGalleryImages([...GALLERY_CYCLE_POOL, ...gridSrcs]);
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
            <a href={PROGRESS_HREF} className="landing-live-strip-link">
              Live grid
              <span aria-hidden>→</span>
            </a>
          </div>
        </div>

        <section id="the-editor" className="landing-editor" aria-labelledby="landing-editor-heading">
          <div className="landing-container">
            <div className="landing-editor-grid">
              <RevealSection className="landing-editor-visual">
                <LandingEditorShowcase />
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
              <LandingMintPreviewGrid count={count} />
              <div className="landing-progress-actions">
                <a href={PROGRESS_HREF} className="landing-btn landing-btn--primary">
                  Open mint grid
                </a>
                <a href="/claim" className="landing-btn landing-btn--ghost">
                  Claim now
                </a>
              </div>
            </RevealSection>
          </div>
        </section>

        <section id="the-team" className="landing-team" aria-labelledby="landing-team-heading">
          <div className="landing-container">
            <RevealSection>
              <h2 id="landing-team-heading" className="landing-team-title">
                THE <span>TEAM</span>
              </h2>
              <ul className="landing-team-grid">
                {TEAM_MEMBERS.map((member) => (
                  <li key={member.name} className="landing-team-member">
                    <img src={member.photo} alt="" width="160" height="160" className="landing-team-photo" />
                    <p className="landing-team-name">{member.name}</p>
                    <p className="landing-team-role">{member.role}</p>
                    <a href={member.href} target="_blank" rel="noopener noreferrer" className="landing-team-handle">
                      {member.handle}
                    </a>
                  </li>
                ))}
              </ul>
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
                    <a href={PROGRESS_HREF}>{formatMintCount(count, total)} minted</a>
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
              <SocialIconX />
            </a>
            <a href="https://discord.gg/rhae49rStA" target="_blank" rel="noopener noreferrer" aria-label="Discord">
              <SocialIconDiscord />
            </a>
            <a
              href="https://opensea.io/collection/apefacingapes"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="OpenSea"
            >
              <SocialIconOpensea />
            </a>
            <a
              href="https://etherscan.io/address/0xfaa0e99ef34eae8b288cfeeaea4bf4f5b5f2eae7"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Etherscan"
            >
              <SocialIconEtherscan />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

const SOCIAL_ICON_CIRCLE =
  'M38.5 20.8787C38.5 24.7255 37.407 28.4809 35.366 31.6697C33.3254 34.8579 30.4317 37.3327 27.0583 38.7914C23.6858 40.2497 19.9788 40.6301 16.4032 39.8876C12.827 39.145 9.53286 37.3102 6.94108 34.6046C4.34865 31.8983 2.57638 28.4425 1.85779 24.6712C1.13916 20.8997 1.5085 16.991 2.91668 13.442C4.32467 9.89345 6.70494 6.87075 9.74676 4.74897C12.7877 2.62779 16.3558 1.5 20 1.5C24.8852 1.5 29.584 3.5253 33.0589 7.15286C36.5359 10.7826 38.5 15.7189 38.5 20.8787Z';

function SocialIconX() {
  return (
    <svg width="32" height="32" viewBox="0 0 40 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d={SOCIAL_ICON_CIRCLE} stroke="white" strokeWidth="3" />
      <path
        d="M29 14.3247C28.528 15.0986 27.9468 15.7937 27.276 16.3864V16.9331C27.2825 17.9964 27.1615 19.0563 26.9159 20.0883C26.6356 21.1454 26.2248 22.1601 25.6938 23.1067C25.1127 24.0339 24.4555 24.9066 23.7298 25.7151C22.9042 26.4861 21.95 27.0923 20.9146 27.5034C19.7784 27.94 18.5791 28.1711 17.3684 28.1868C15.449 28.1577 13.5808 27.5354 12 26.3985H12.862C14.4566 26.4058 16.0024 25.8249 17.2266 24.7583C16.4713 24.7435 15.7466 24.4441 15.1861 23.9154C14.5983 23.4281 14.1679 22.7641 13.9531 22.0132H14.5642C14.897 22.0359 15.2308 21.9895 15.5462 21.8765C14.7571 21.6784 14.0633 21.1888 13.5931 20.4983C13.2622 20.1896 13.0021 19.8072 12.8321 19.3793C12.6621 18.9514 12.5866 18.4891 12.611 18.0266C13.114 18.2683 13.6409 18.4517 14.1823 18.5733C13.7175 18.1846 13.3127 17.7236 12.982 17.2065C12.6867 16.6095 12.5191 15.9527 12.491 15.2815C12.4624 14.6025 12.6338 13.9307 12.982 13.3565C13.8141 14.5592 14.9007 15.5453 16.1573 16.2383C17.4066 16.9384 18.7811 17.3611 20.1945 17.4798C20.1945 17.2065 20.0745 16.9331 20.0745 16.5231C20.0975 15.7418 20.3238 14.9819 20.7291 14.3247C21.12 13.6958 21.6518 13.1758 22.2786 12.8098C22.9274 12.4889 23.6694 12.4399 24.3517 12.6731C25.0631 12.8193 25.7079 13.2079 26.1849 13.778C26.9796 13.6551 27.7309 13.3218 28.3671 12.8098C28.1106 13.7175 27.5488 14.4982 26.785 15.0081C27.5616 14.948 28.3168 14.7149 29 14.3247Z"
        fill="white"
      />
    </svg>
  );
}

function SocialIconDiscord() {
  return (
    <svg width="32" height="32" viewBox="0 0 40 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d={SOCIAL_ICON_CIRCLE} stroke="white" strokeWidth="3" />
      <path
        d="M28.1 13.4c-1.8-.8-3.7-1.4-5.7-1.7-.3.5-.5.9-.7 1.4-2.1-.3-4.2-.3-6.3 0-.2-.5-.4-.9-.7-1.4-2 .3-3.9.9-5.7 1.7-2.8 4.1-3.5 8.1-3.2 12.1 2.4 1.8 4.7 2.8 6.9 3.5.6-.7 1-1.5 1.4-2.3-.7-.3-1.4-.6-2-.9.2-.1.4-.3.6-.4 4.2 2 8.7 2 12.8 0 .2.2.4.3.6.4-.6.4-1.3.7-2 .9.4.9.8 1.6 1.4 2.3 2.2-.7 4.5-1.7 6.9-3.5.4-4.7-.8-9-3.4-12.1zm-10 9.8c-1.1 0-2.1-1-2.1-2.2 0-1.2 1-2.2 2.1-2.2s2.1 1 2.1 2.2c0 1.2-1 2.2-2.1 2.2zm7.8 0c-1.1 0-2.1-1-2.1-2.2 0-1.2 1-2.2 2.1-2.2s2.1 1 2.1 2.2c0 1.2-1 2.2-2.1 2.2z"
        fill="white"
      />
    </svg>
  );
}

function SocialIconOpensea() {
  return (
    <svg width="32" height="32" viewBox="0 0 40 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d={SOCIAL_ICON_CIRCLE} stroke="white" strokeWidth="3" />
      <path
        d="M30.9997 22.4491V23.5397C31.0002 23.5698 30.9918 23.5993 30.9754 23.6246C30.959 23.65 30.9355 23.6699 30.9078 23.6819C30.5671 23.8276 29.3883 24.3593 28.9011 25.0367C27.6542 26.764 26.6935 29.2297 24.5744 29.2297H15.6962C14.9467 29.2288 14.2048 29.0811 13.5127 28.7949C12.8207 28.5087 12.1922 28.0897 11.6632 27.5619C11.1341 27.0341 10.7149 26.4078 10.4296 25.7188C10.1442 25.0297 9.99822 24.2916 10 23.5464V23.4448C10.0009 23.405 10.0175 23.3671 10.0461 23.3393C10.0748 23.3114 10.1132 23.2958 10.1533 23.2958H15.1103C15.1336 23.2966 15.1564 23.3022 15.1775 23.3121C15.1986 23.3221 15.2173 23.3362 15.2327 23.3537C15.248 23.3712 15.2595 23.3916 15.2666 23.4137C15.2737 23.4357 15.2761 23.459 15.2738 23.4821C15.2376 23.8076 15.2992 24.1364 15.4509 24.4271C15.5947 24.7162 15.8171 24.9596 16.0929 25.1296C16.3687 25.2996 16.6868 25.3895 17.0113 25.3889H19.4608V23.4889H17.0283C17.0001 23.4883 16.9725 23.4801 16.9485 23.4652C16.9245 23.4504 16.9051 23.4293 16.8921 23.4043C16.8792 23.3793 16.8733 23.3513 16.8751 23.3233C16.8769 23.2952 16.8863 23.2682 16.9023 23.245L16.9908 23.1163C17.2191 22.7776 17.5462 22.2899 17.8732 21.7175C18.1008 21.3259 18.3045 20.921 18.483 20.505C18.5171 20.4305 18.5444 20.3526 18.575 20.2781C18.6227 20.146 18.6704 20.0207 18.7045 19.8987C18.7385 19.7768 18.7692 19.6853 18.7965 19.5837C18.8771 19.219 18.916 18.8463 18.9123 18.4728C18.9123 18.3204 18.9123 18.1612 18.8918 18.0122C18.8714 17.8632 18.8646 17.6735 18.8442 17.5143C18.8237 17.3551 18.8033 17.223 18.776 17.074C18.7385 16.8539 18.6908 16.6337 18.6363 16.3966L18.6159 16.312C18.575 16.1595 18.5375 16.0173 18.4898 15.8649C18.3502 15.3907 18.1934 14.9267 18.0231 14.5101C17.9618 14.3374 17.8936 14.1714 17.8221 14.0088C17.7199 13.7582 17.6143 13.5313 17.5189 13.3315C17.4678 13.2332 17.4269 13.1452 17.386 13.0537C17.3451 12.9623 17.2906 12.8505 17.2395 12.7523C17.1884 12.6541 17.1646 12.6067 17.1373 12.5389L16.8375 11.9902C16.8285 11.9736 16.8246 11.9548 16.8261 11.936C16.8276 11.9172 16.8345 11.8992 16.846 11.8842C16.8575 11.8692 16.8731 11.8578 16.8909 11.8514C16.9087 11.845 16.9281 11.8438 16.9465 11.848L18.8203 12.3526L19.0656 12.4238L19.3381 12.4983L19.4369 12.5254V11.4077C19.436 11.2799 19.4597 11.1533 19.5096 11.0351C19.5584 10.917 19.6305 10.8097 19.7215 10.7195C19.8125 10.6293 19.9207 10.5581 20.0397 10.5099C20.1587 10.4618 20.2862 10.4377 20.4147 10.439C20.5417 10.438 20.6677 10.4627 20.7848 10.5117C20.9019 10.5606 21.0078 10.6326 21.0961 10.7235C21.2757 10.9039 21.3772 11.1471 21.3788 11.4009V13.0436L21.5798 13.0978L21.6241 13.1215L21.8319 13.2773C21.9035 13.3315 21.9784 13.3992 22.067 13.4703C22.2476 13.616 22.4656 13.809 22.7007 14.0156C22.762 14.0698 22.8233 14.124 22.8813 14.1816C23.1845 14.4627 23.5251 14.7912 23.8522 15.157C23.9442 15.262 24.0328 15.3636 24.1247 15.4754C24.2167 15.5872 24.3121 15.6955 24.3939 15.8141C24.4756 15.9326 24.6221 16.1121 24.7346 16.2713C24.7823 16.3458 24.8402 16.4237 24.8845 16.4982C25.0162 16.6964 25.1379 16.901 25.249 17.1113C25.2967 17.2061 25.3444 17.3111 25.3853 17.4127C25.5103 17.6819 25.6062 17.9634 25.6714 18.2527C25.6915 18.3132 25.7052 18.3756 25.7123 18.439C25.731 18.5248 25.7424 18.612 25.7464 18.6997C25.7727 18.9956 25.7532 19.2938 25.6885 19.5837C25.6612 19.7057 25.6272 19.8208 25.5863 19.9461C25.5454 20.0715 25.5011 20.1866 25.4466 20.3052C25.3414 20.5509 25.2161 20.7877 25.0718 21.013C25.0241 21.0977 24.9662 21.1858 24.9117 21.2704C24.8572 21.3551 24.7857 21.4432 24.7312 21.5244C24.6767 21.6057 24.571 21.7378 24.4859 21.836C24.4132 21.9386 24.3347 22.037 24.2508 22.1307C24.135 22.2696 24.0225 22.3983 23.9101 22.5236C23.8408 22.6078 23.7669 22.688 23.6887 22.7641C23.6137 22.8487 23.5354 22.9233 23.4672 22.991C23.3991 23.0587 23.2526 23.1976 23.1708 23.2755L22.9766 23.4482C22.9632 23.4614 22.9472 23.4717 22.9296 23.4787C22.9121 23.4857 22.8933 23.4891 22.8744 23.4889H21.3754V25.3889H23.2526C23.6714 25.3897 24.0765 25.2406 24.3939 24.969C24.8019 24.6147 25.1887 24.237 25.5522 23.8377C25.5706 23.8157 25.5957 23.8003 25.6238 23.7937L30.8055 22.2933C30.8291 22.2868 30.8538 22.2859 30.8777 22.2908C30.9016 22.2957 30.924 22.3063 30.943 22.3215C30.962 22.3367 30.977 22.3563 30.9869 22.3785C30.9968 22.4006 31.0012 22.4249 30.9997 22.4491Z"
        fill="white"
      />
    </svg>
  );
}

function SocialIconEtherscan() {
  return (
    <svg width="32" height="32" viewBox="0 0 40 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="20" cy="21" r="18.5" stroke="white" strokeWidth="3" />
      <g clipPath="url(#landing-footer-etherscan-clip)">
        <path
          d="M13.5605 20.4435C13.5605 20.321 13.5847 20.1997 13.6317 20.0867C13.6788 19.9736 13.7476 19.8709 13.8344 19.7845C13.9213 19.6981 14.0243 19.6297 14.1376 19.5832C14.2509 19.5368 14.3723 19.5131 14.4948 19.5137L16.0438 19.5188C16.2907 19.5188 16.5276 19.6169 16.7022 19.7915C16.8769 19.9661 16.975 20.203 16.975 20.45V26.307C17.1494 26.2553 17.3733 26.2001 17.6184 26.1424C17.7886 26.1024 17.9403 26.0061 18.0489 25.869C18.1575 25.732 18.2166 25.5622 18.2166 25.3873V18.1219C18.2166 17.8749 18.3147 17.6381 18.4893 17.4634C18.6639 17.2887 18.9008 17.1906 19.1478 17.1905H20.6999C20.9468 17.1906 21.1837 17.2887 21.3583 17.4634C21.5329 17.6381 21.6311 17.8749 21.6311 18.1219V24.8649C21.6311 24.8649 22.0197 24.7077 22.3982 24.5479C22.5388 24.4885 22.6588 24.3889 22.7432 24.2617C22.8276 24.1345 22.8727 23.9852 22.8728 23.8326V15.7939C22.8728 15.547 22.9709 15.3101 23.1455 15.1355C23.3201 14.9609 23.5569 14.8627 23.8038 14.8627H25.3559C25.6029 14.8627 25.8397 14.9608 26.0144 15.1354C26.189 15.3101 26.2871 15.5469 26.2871 15.7939V22.4136C27.6327 21.4383 28.9964 20.2655 30.0785 18.8551C30.2356 18.6504 30.3395 18.4101 30.3809 18.1554C30.4224 17.9008 30.4002 17.6399 30.3164 17.3959C29.8154 15.9547 29.0193 14.6339 27.9786 13.5181C26.9379 12.4023 25.6758 11.516 24.273 10.9159C22.8701 10.3159 21.3575 10.0153 19.8318 10.0334C18.3061 10.0515 16.801 10.388 15.4128 11.0212C14.0246 11.6543 12.7839 12.5704 11.77 13.7106C10.7562 14.8508 9.99152 16.1901 9.52499 17.6429C9.05846 19.0956 8.90034 20.6297 9.06074 22.147C9.22115 23.6643 9.69654 25.1315 10.4565 26.4545C10.5889 26.6828 10.7837 26.8685 11.0179 26.9898C11.2522 27.1112 11.5162 27.1632 11.779 27.1398C12.0726 27.114 12.4381 27.0774 12.8727 27.0263C13.0619 27.0049 13.2366 26.9145 13.3634 26.7726C13.4903 26.6306 13.5605 26.4469 13.5607 26.2565L13.5605 20.4435Z"
          fill="white"
        />
        <path
          d="M13.5273 29.8377C15.1633 31.0279 17.0967 31.7423 19.1136 31.9019C21.1304 32.0613 23.1521 31.6599 24.9549 30.7417C26.7577 29.8235 28.2713 28.4245 29.3284 26.6994C30.3853 24.9744 30.9445 22.9905 30.9439 20.9673C30.9439 20.7149 30.9322 20.4651 30.9154 20.2168C26.9087 26.1925 19.5108 28.9862 13.5277 29.8368"
          fill="#8B8B8B"
        />
      </g>
      <defs>
        <clipPath id="landing-footer-etherscan-clip">
          <rect width="22" height="22" fill="white" transform="translate(9 10)" />
        </clipPath>
      </defs>
    </svg>
  );
}