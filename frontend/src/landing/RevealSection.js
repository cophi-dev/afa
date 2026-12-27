import React, { useEffect, useRef, useState } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Scroll-triggered 1s fade-in (original Framer Motion behavior) with hero/immediate mode and timeout fallback.
 */
export default function RevealSection({ children, className = '', immediate = false, as: Tag = 'div' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(immediate || prefersReducedMotion());

  useEffect(() => {
    if (immediate || prefersReducedMotion()) {
      setVisible(true);
      return undefined;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -5% 0px' },
    );

    observer.observe(node);
    const fallback = window.setTimeout(() => setVisible(true), 2800);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, [immediate]);

  return (
    <Tag ref={ref} className={`afa-reveal${visible ? ' is-visible' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </Tag>
  );
}