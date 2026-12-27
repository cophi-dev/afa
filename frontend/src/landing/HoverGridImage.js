import React, { useCallback, useEffect, useRef, useState } from 'react';
import { pickHoverImageExcluding } from './hoverPool';

const CYCLE_MS = 3800;
const STAGGER_MS = 520;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Art grid tile: auto-cycles through the hover pool with crossfade; hover still swaps on desktop.
 */
export default function HoverGridImage({ defaultSrc, alt = '', cycleIndex = 0 }) {
  const [topIsA, setTopIsA] = useState(true);
  const [srcA, setSrcA] = useState(defaultSrc);
  const [srcB, setSrcB] = useState(defaultSrc);
  const currentSrcRef = useRef(defaultSrc);
  const topIsARef = useRef(true);

  const swapTo = useCallback((nextSrc) => {
    if (!nextSrc || nextSrc === currentSrcRef.current) return;
    if (topIsARef.current) {
      setSrcB(nextSrc);
      topIsARef.current = false;
      setTopIsA(false);
    } else {
      setSrcA(nextSrc);
      topIsARef.current = true;
      setTopIsA(true);
    }
    currentSrcRef.current = nextSrc;
  }, []);

  const pickNext = useCallback(() => {
    return pickHoverImageExcluding([currentSrcRef.current, defaultSrc]);
  }, [defaultSrc]);

  useEffect(() => {
    currentSrcRef.current = topIsA ? srcA : srcB;
  }, [topIsA, srcA, srcB]);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;

    let intervalId;
    const startDelay = cycleIndex * STAGGER_MS;

    const timeoutId = window.setTimeout(() => {
      const tick = () => {
        const next = pickNext();
        if (next) swapTo(next);
      };
      tick();
      intervalId = window.setInterval(tick, CYCLE_MS);
    }, startDelay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [cycleIndex, pickNext, swapTo]);

  const onEnter = useCallback(() => {
    const next = pickNext();
    if (next) swapTo(next);
  }, [pickNext, swapTo]);

  const onLeave = useCallback(() => {
    swapTo(defaultSrc);
  }, [defaultSrc, swapTo]);

  return (
    <div className="landing-art-image" onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <img
        className={`landing-art-image-layer${topIsA ? ' is-front' : ''}`}
        src={srcA}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
      <img
        className={`landing-art-image-layer${!topIsA ? ' is-front' : ''}`}
        src={srcB}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        aria-hidden
      />
    </div>
  );
}