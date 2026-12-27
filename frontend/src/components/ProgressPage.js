import React, { useEffect } from 'react';
import AfaNav from '../landing/AfaNav';
import NFTGrid from '../progress/components/NFTGrid';
import '../progress/typography.css';
import './ProgressPage.css';

const P = process.env.PUBLIC_URL || '';

const FOOTER_LINKS = [
  { href: 'https://twitter.com/apefacingapes', label: 'X', icon: 'twitter.svg' },
  { href: 'https://discord.gg/rhae49rStA', label: 'Discord', icon: 'discord.svg' },
  { href: 'https://opensea.io/collection/apefacingapes', label: 'OpenSea', icon: 'opensea.svg' },
  {
    href: 'https://etherscan.io/address/0xfaa0e99ef34eae8b288cfeeaea4bf4f5b5f2eae7',
    label: 'Etherscan',
    icon: 'etherscan.svg',
  },
];

export default function ProgressPage() {
  useEffect(() => {
    document.documentElement.classList.add('progress-active');
    document.body.classList.add('progress-active', 'afa-has-unified-nav');
    return () => {
      document.documentElement.classList.remove('progress-active');
      document.body.classList.remove('progress-active', 'afa-has-unified-nav');
    };
  }, []);

  return (
    <div className="progress-page">
      <link rel="stylesheet" href={`${P}/landing/fonts/landing-fonts.css`} />
      <AfaNav active="progress" />
      <NFTGrid />
      <footer className="progress-footer" aria-label="Site footer">
        <div className="progress-footer-inner">
          <a
            href="https://madeby.yuga.com/apes/product/0xa1cb9b9a39affd5fec7eac706d1101a07425e6e321df9ccda26c20432e0d38ba"
            target="_blank"
            rel="noopener noreferrer"
            className="progress-footer-cert"
          >
            <img src={`${P}/landing/yuga-certificate.png`} alt="Made by Apes certificate" width="40" height="40" />
          </a>
          <div className="progress-footer-social">
            {FOOTER_LINKS.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label}>
                <img src={`${P}/landing/social/${link.icon}`} alt="" width="28" height="28" />
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}