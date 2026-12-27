import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  decodeGalleryImage,
  isImageDecoded,
  pickGallerySrc,
  preloadGalleryImage,
} from './galleryImagePreload';
import { GALLERY_CYCLE_POOL } from './hoverPool';

const CYCLE_MS = 4000;
const STAGGER_MS = 480;
function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Persistent A/B ping-pong crossfade: preload + decode on the hidden layer, then flip opacity only.
 */
export default function HoverGridImage({ defaultSrc, alt = '', cycleIndex = 0 }) {
  const containerRef = useRef(null);
  const imgARef = useRef(null);
  const imgBRef = useRef(null);
  const activeRef = useRef(0);
  const [activeLayer, setActiveLayer] = useState(0);
  const [srcA, setSrcA] = useState(defaultSrc);
  const [srcB, setSrcB] = useState(defaultSrc);
  const currentSrcRef = useRef(defaultSrc);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const inViewRef = useRef(true);
  const decodeGenerationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    preloadGalleryImage(defaultSrc);
    activeRef.current = 0;
    setActiveLayer(0);
    setSrcA(defaultSrc);
    setSrcB(defaultSrc);
    currentSrcRef.current = defaultSrc;
    busyRef.current = false;
    return () => {
      mountedRef.current = false;
    };
  }, [defaultSrc]);

  const flipToLayer = useCallback((layerIdx, nextSrc) => {
    activeRef.current = layerIdx;
    currentSrcRef.current = nextSrc;
    setActiveLayer(layerIdx);
    busyRef.current = false;
  }, []);

  const transitionTo = useCallback(async (nextSrc) => {
    if (!nextSrc || nextSrc === currentSrcRef.current || busyRef.current) return;
    if (!mountedRef.current) return;

    if (!isImageDecoded(nextSrc)) {
      const ok = await preloadGalleryImage(nextSrc);
      if (!ok || !mountedRef.current) return;
    }
    if (nextSrc === currentSrcRef.current) return;

    busyRef.current = true;
    decodeGenerationRef.current += 1;
    const inactiveIdx = 1 - activeRef.current;
    if (inactiveIdx === 0) setSrcA(nextSrc);
    else setSrcB(nextSrc);
  }, []);

  useLayoutEffect(() => {
    const generation = decodeGenerationRef.current;
    if (!busyRef.current) return undefined;

    const inactiveIdx = 1 - activeRef.current;
    const nextSrc = inactiveIdx === 0 ? srcA : srcB;
    const img = inactiveIdx === 0 ? imgARef.current : imgBRef.current;
    if (!img) return undefined;

    let cancelled = false;

    (async () => {
      const ok = await decodeGalleryImage(img);
      if (cancelled || !mountedRef.current || generation !== decodeGenerationRef.current) {
        if (generation === decodeGenerationRef.current) busyRef.current = false;
        return;
      }
      if (!ok) {
        busyRef.current = false;
        return;
      }

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (cancelled || !mountedRef.current || generation !== decodeGenerationRef.current) {
            if (generation === decodeGenerationRef.current) busyRef.current = false;
            return;
          }
          flipToLayer(inactiveIdx, nextSrc);
        });
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [srcA, srcB, flipToLayer]);

  const pickNext = useCallback(() => {
    return pickGallerySrc(GALLERY_CYCLE_POOL, [currentSrcRef.current, defaultSrc]);
  }, [defaultSrc]);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;

    let intervalId;
    let timeoutId;

    const clearTimers = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (intervalId) window.clearInterval(intervalId);
      timeoutId = undefined;
      intervalId = undefined;
    };

    const canCycle = () =>
      mountedRef.current && inViewRef.current && !document.hidden && !prefersReducedMotion();

    const startCycling = () => {
      clearTimers();
      if (!canCycle()) return;

      const startDelay = cycleIndex * STAGGER_MS;
      timeoutId = window.setTimeout(() => {
        if (!canCycle()) return;
        const tick = () => {
          if (!canCycle()) return;
          const next = pickNext();
          if (next) transitionTo(next);
        };
        tick();
        intervalId = window.setInterval(tick, CYCLE_MS);
      }, startDelay);
    };

    const onVisibility = () => {
      if (document.hidden) clearTimers();
      else startCycling();
    };

    document.addEventListener('visibilitychange', onVisibility);

    let observer;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          inViewRef.current = entries.some((e) => e.isIntersecting);
          if (inViewRef.current && !document.hidden) startCycling();
          else clearTimers();
        },
        { root: null, threshold: 0.15, rootMargin: '40px' },
      );
      observer.observe(containerRef.current);
    } else {
      startCycling();
    }

    if (!document.hidden && inViewRef.current) startCycling();

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibility);
      if (observer) observer.disconnect();
    };
  }, [cycleIndex, pickNext, transitionTo]);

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
    <div
      ref={containerRef}
      className="landing-art-image"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <img
        ref={imgARef}
        className={`landing-art-image-layer${activeLayer === 0 ? ' is-active' : ''}`}
        src={srcA}
        alt={activeLayer === 0 ? alt : ''}
        decoding="async"
        draggable={false}
      />
      <img
        ref={imgBRef}
        className={`landing-art-image-layer${activeLayer === 1 ? ' is-active' : ''}`}
        src={srcB}
        alt={activeLayer === 1 ? alt : ''}
        decoding="async"
        draggable={false}
        aria-hidden={activeLayer !== 1 ? true : undefined}
      />
    </div>
  );
}