import React, { useEffect } from 'react';
import AfaNav from './landing/AfaNav';

/**
 * @deprecated name kept for editor imports — renders the unified original-style nav.
 */
export default function SiteBar({ active, xmasEdition = false, variant = 'unified' }) {
  void variant;
  const navActive = active === 'claim' ? 'claim' : active === 'home' ? 'landing' : 'editor';

  useEffect(() => {
    document.body.classList.add('afa-has-unified-nav');
    if (xmasEdition) document.body.classList.add('afa-editor-xmas');
    return () => {
      document.body.classList.remove('afa-has-unified-nav', 'afa-editor-xmas');
    };
  }, [xmasEdition]);

  return (
    <>
      <link rel="stylesheet" href={`${process.env.PUBLIC_URL || ''}/landing/fonts/landing-fonts.css`} />
      <AfaNav active={navActive} />
    </>
  );
}