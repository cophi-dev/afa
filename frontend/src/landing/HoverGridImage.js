import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  isImageDecoded,
  pickGallerySrc,
  preloadGalleryImage,
} from './galleryImagePreload';
import { GALLERY_CYCLE_POOL } from './hoverPool';

const CYCLE_MS = 4000;
const STAGGER_MS = 480;
const FADE_MS = 700;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Double-layer crossfade: base holds current art; overlay fades in once the next image is decoded.
 */
export default function HoverGridImage({ defaultSrc, alt = '', cycleIndex = 0 }) {
  const [baseSrc, setBaseSrc] = useState(defaultSrc);
  const [overlaySrc, setOverlaySrc] = useState(null);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const currentSrcRef = useRef(defaultSrc);
  const cyclingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    preloadGalleryImage(defaultSrc);
    return () => {
      mountedRef.current = false;
    };
  }, [defaultSrc]);

  const commitOverlay = useCallback(() => {
    if (!overlaySrc) return;
    setBaseSrc(overlaySrc);
    currentSrcRef.current = overlaySrc;
    setOverlaySrc(null);
    setOverlayVisible(false);
  }, [overlaySrc]);

  const transitionTo = useCallback(async (nextSrc) => {
    if (!nextSrc || nextSrc === currentSrcRef.current || cyclingRef.current) return;
    if (!isImageDecoded(nextSrc)) {
      const ok = await preloadGalleryImage(nextSrc);
      if (!ok || !mountedRef.current) return;
    }
    if (nextSrc === currentSrcRef.current) return;

    cyclingRef.current = true;
    setOverlaySrc(nextSrc);
    setOverlayVisible(false);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!mountedRef.current) return;
        setOverlayVisible(true);
      });
    });

    window.setTimeout(() => {
      cyclingRef.current = false;
    }, FADE_MS + 120);
  }, []);

  const pickNext = useCallback(() => {
    return pickGallerySrc(GALLERY_CYCLE_POOL, [currentSrcRef.current, defaultSrc]);
  }, [defaultSrc]);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;

    let intervalId;
    const startDelay = cycleIndex * STAGGER_MS;

    const timeoutId = window.setTimeout(() => {
      const tick = () => {
        const next = pickNext();
        if (next) transitionTo(next);
      };
      intervalId = window.setInterval(tick, CYCLE_MS);
    }, startDelay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [cycleIndex, pickNext, transitionTo]);

  const onOverlayTransitionEnd = useCallback(
    (event) => {
      if (event.propertyName !== 'opacity') return;
      if (!overlayVisible) return;
      commitOverlay();
      cyclingRef.current = false;
    },
    [overlayVisible, commitOverlay],
  );

  const onEnter = useCallback(() => {
    const next = pickNext();
    if (next) transitionTo(next);
  }, [pickNext, transitionTo]);

  const onLeave = useCallback(() => {
    if (defaultSrc !== currentSrcRef.current) {
      transitionTo(defaultSrc);
    }
  }, [defaultSrc, transitionTo]);

  return (
    <div className="landing-art-image" onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <img
        className="landing-art-image-layer landing-art-image-layer--base"
        src={baseSrc}
        alt={alt}
        decoding="async"
        draggable={false}
      />
      {overlaySrc ? (
        <img
          className={`landing-art-image-layer landing-art-image-layer--overlay${overlayVisible ? ' is-fading-in' : ''}`}
          src={overlaySrc}
          alt=""
          decoding="sync"
          draggable={false}
          aria-hidden
          onTransitionEnd={onOverlayTransitionEnd}
        />
      ) : null}
    </div>
  );
}