import React, { useEffect, useRef } from 'react';

const FLAKE_COUNT = 55;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** @param {number} w @param {number} h */
function createFlake(w, h) {
  const depth = Math.random();
  const r = 1.0 + depth * 1.6;
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    r,
    vy: 24 + depth * 32,
    opacity: 0.18 + depth * 0.34,
    swayAmp: 6 + Math.random() * 9,
    swayFreq: 0.4 + Math.random() * 0.6,
    phase: Math.random() * Math.PI * 2,
    breeze: (Math.random() - 0.5) * 8,
  };
}

/**
 * Lightweight fixed snowfall (pointer-events: none). Disabled when prefers-reduced-motion.
 */
export default function Snowfall() {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let raf = 0;
    let w = 0;
    let h = 0;
    let last = 0;
    let flakes = [];

    const redistributeForViewport = () => {
      flakes.forEach((f) => {
        if (f.x < 0 || f.x > w) f.x = Math.random() * w;
        if (f.y < -f.r - 4 || f.y > h + f.r + 4) f.y = Math.random() * h;
      });
    };

    const resize = () => {
      const prevW = w;
      const prevH = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (flakes.length === 0) {
        flakes = Array.from({ length: FLAKE_COUNT }, () => createFlake(w, h));
      } else if (prevW > 0 && prevH > 0) {
        const scaleX = w / prevW;
        const scaleY = h / prevH;
        flakes.forEach((f) => {
          f.x *= scaleX;
          f.y *= scaleY;
        });
        redistributeForViewport();
      }
    };

    const draw = (now) => {
      if (!last) last = now;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      flakes.forEach((f) => {
        const vx = Math.sin(t * f.swayFreq + f.phase) * f.swayAmp + f.breeze;
        f.x += vx * dt;
        f.y += f.vy * dt;

        if (f.y > h + f.r + 4) {
          f.y = -f.r - 4;
          f.x = Math.random() * w;
        }
        if (f.x < -10) f.x = w + 10;
        if (f.x > w + 10) f.x = -10;

        ctx.globalAlpha = f.opacity;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  if (prefersReducedMotion()) return null;

  return (
    <canvas
      ref={canvasRef}
      className="snowfall"
      aria-hidden="true"
    />
  );
}