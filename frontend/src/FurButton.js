import React, { useEffect, useRef, useCallback } from 'react';

/**
 * Tactile 3D-Fur Hero CTA button.
 * Layers a photorealistic v7.2-style golden-amber ape fur plate (`/cta/fur-base.webp`)
 * beneath a Retina Canvas 2D spring-physics strand simulation matched to the exact
 * diagonal flow and sampled tones of the fur texture.
 *
 * Moving the cursor (or dragging a finger) parts, combs, and catches warm anisotropic
 * studio light across the strands. The animation loop auto-sleeps at rest (0% idle CPU)
 * and respects `prefers-reduced-motion: reduce`.
 */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// Sampled directly from the v7.2 macro golden-amber fur plate (deep umber -> sunlit honey tips)
const GOLDEN_PALETTE = [
  [54, 30, 10],
  [84, 48, 17],
  [112, 66, 25],
  [136, 84, 33],
  [158, 104, 43],
  [184, 128, 56],
  [218, 166, 82],
  [246, 206, 124],
];

const MUTED_PALETTE = [
  [28, 29, 32],
  [42, 43, 47],
  [58, 60, 65],
  [76, 78, 84],
  [96, 98, 106],
  [118, 120, 128],
  [142, 145, 154],
  [172, 174, 182],
];

function buildStrands(width, height) {
  const rand = seededRandom(81472);
  const cols = clamp(Math.round(width / 7.2), 46, 76);
  const rows = clamp(Math.round(height / 5.2), 10, 15);
  const cellW = (width + 32) / cols;
  const cellH = (height + 28) / rows;
  const strands = [];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rx = -16 + (c + 0.08 + rand() * 0.84) * cellW;
      const ry = -14 + (r + 0.08 + rand() * 0.84) * cellH;
      // Match the underlying photo's organic bottom-left -> top-right groomed wave (~-17deg)
      const flow =
        -0.30 +
        Math.sin(rx * 0.019 + ry * 0.042) * 0.22 +
        Math.cos(rx * 0.012 - ry * 0.058) * 0.14 +
        (rand() - 0.5) * 0.24;
      const len = 15 + rand() * 15;
      const tier = rand();
      const layer = tier < 0.3 ? 0 : tier < 0.68 ? 1 : 2;
      const paletteIdx =
        layer === 0
          ? Math.floor(rand() * 3)
          : layer === 1
            ? 2 + Math.floor(rand() * 3)
            : 4 + Math.floor(rand() * 4);
      const thick =
        layer === 0 ? 1.15 + rand() * 0.45 : layer === 1 ? 0.8 + rand() * 0.38 : 0.55 + rand() * 0.32;
      const bend = (rand() - 0.5) * 0.52;
      const restDx = Math.cos(flow) * len;
      const restDy = Math.sin(flow) * len;

      strands.push({
        rx,
        ry,
        len,
        layer,
        paletteIdx,
        thick,
        bend,
        restDx,
        restDy,
        dx: restDx,
        dy: restDy,
        vx: 0,
        vy: 0,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  strands.sort((a, b) => a.layer - b.layer);
  return strands;
}

export default function FurButton({
  className = '',
  onClick,
  disabled = false,
  ariaBusy,
  ariaLabel,
  title,
  label,
  badge,
  apeDetailUrl = '',
  isCached = false,
  isGenerating = false,
  isCacheCheck = false,
  isMuted = false,
}) {
  const btnRef = useRef(null);
  const canvasRef = useRef(null);
  const baseImgRef = useRef(null);
  const fallbackDetailUrl = `${process.env.PUBLIC_URL || ''}/cta/ape814-3d-detail.webp`;
  const [detailSrc, setDetailSrc] = React.useState(apeDetailUrl || fallbackDetailUrl);
  useEffect(() => {
    setDetailSrc(apeDetailUrl || fallbackDetailUrl);
  }, [apeDetailUrl, fallbackDetailUrl]);
  const isRemoteSquare = detailSrc !== fallbackDetailUrl;
  const stateRef = useRef({
    width: 0,
    height: 0,
    dpr: 1,
    strands: [],
    pointer: { x: -999, y: -999, vx: 0, vy: 0, active: false },
    light: { x: 0.36, y: 0.28 },
    rafId: 0,
    reducedMotion: false,
    isMuted,
    isGenerating,
    isCacheCheck,
  });

  stateRef.current.isMuted = isMuted;
  stateRef.current.isGenerating = isGenerating;
  stateRef.current.isCacheCheck = isCacheCheck;

  const drawFrame = useCallback((nowSec) => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const st = stateRef.current;
    const { width, height, strands, pointer, light, isMuted: muted, isGenerating: gen, isCacheCheck: checking } = st;
    if (!width || !height) return false;

    const palette = muted ? MUTED_PALETTE : GOLDEN_PALETTE;
    const img = baseImgRef.current;

    ctx.clearRect(0, 0, width, height);

    // 1. Macro v7.2 golden-amber fur base with gentle volumetric parallax
    if (img && img.complete && img.naturalWidth > 0) {
      const shiftX = (0.5 - light.x) * 10;
      const shiftY = (0.5 - light.y) * 6;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const boxAspect = (width + 24) / (height + 16);
      let dw;
      let dh;
      if (imgAspect > boxAspect) {
        dh = height + 16;
        dw = dh * imgAspect;
      } else {
        dw = width + 24;
        dh = dw / imgAspect;
      }
      ctx.drawImage(img, (width - dw) * 0.5 + shiftX, (height - dh) * 0.5 + shiftY, dw, dh);
      if (muted) {
        ctx.fillStyle = 'rgba(18, 19, 22, 0.78)';
        ctx.fillRect(0, 0, width, height);
      } else {
        // Subtle warm cinema-grade vignette for deep plush edges
        ctx.fillStyle = 'rgba(32, 16, 4, 0.12)';
        ctx.fillRect(0, 0, width, height);
      }
    } else {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      if (muted) {
        bg.addColorStop(0, '#1e1f23');
        bg.addColorStop(0.5, '#2a2b30');
        bg.addColorStop(1, '#18191c');
      } else {
        bg.addColorStop(0, '#4f2e0b');
        bg.addColorStop(0.45, '#8c5a18');
        bg.addColorStop(1, '#3b2108');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Soft dark parting depression directly beneath the cursor / finger
    if (pointer.active && !st.reducedMotion) {
      const partGrad = ctx.createRadialGradient(pointer.x, pointer.y, 2, pointer.x, pointer.y, 48);
      partGrad.addColorStop(0, 'rgba(20, 10, 2, 0.42)');
      partGrad.addColorStop(0.55, 'rgba(24, 12, 2, 0.16)');
      partGrad.addColorStop(1, 'rgba(24, 12, 2, 0)');
      ctx.fillStyle = partGrad;
      ctx.fillRect(pointer.x - 52, pointer.y - 52, 104, 104);
    }

    // 3. Individual spring-physics hair strands matched to the photo's diagonal flow
    const lx = light.x * width;
    const ly = light.y * height;
    const radius = 84;
    const radiusSq = radius * radius;
    const pSpeed = Math.hypot(pointer.vx, pointer.vy);
    const windActive = (gen || checking) && !st.reducedMotion;
    let energy = 0;

    ctx.lineCap = 'round';

    for (let i = 0; i < strands.length; i += 1) {
      const s = strands[i];
      let targetDx = s.restDx;
      let targetDy = s.restDy;

      if (windActive) {
        const wave = Math.sin(nowSec * 3.0 - s.rx * 0.02 + s.phase * 0.12);
        targetDx += wave * 7;
        targetDy += Math.cos(nowSec * 2.3 - s.rx * 0.015) * 3;
      }

      if (pointer.active && !st.reducedMotion) {
        const vx = s.rx - pointer.x;
        const vy = s.ry - pointer.y;
        const dSq = vx * vx + vy * vy;
        if (dSq < radiusSq) {
          const dist = Math.sqrt(dSq) || 0.001;
          const falloff = 1 - dist / radius;
          const f = falloff * falloff;
          // Radial parting as if pressing a fingertip into thick plush fur
          const partStrength = f * 18;
          s.vx += (vx / dist) * partStrength * 0.3;
          s.vy += (vy / dist) * partStrength * 0.3;
          // Directional combing in exact pointer motion vector
          if (pSpeed > 0.3) {
            const drag = Math.min(22, pSpeed * 0.65) * f;
            s.vx += (pointer.vx / (pSpeed || 1)) * drag * 0.42;
            s.vy += (pointer.vy / (pSpeed || 1)) * drag * 0.42;
          }
        }
      }

      if (!st.reducedMotion) {
        // Soft velvety spring recovery
        const ax = (targetDx - s.dx) * 0.088;
        const ay = (targetDy - s.dy) * 0.088;
        s.vx = (s.vx + ax) * 0.81;
        s.vy = (s.vy + ay) * 0.81;
        s.dx += s.vx;
        s.dy += s.vy;

        const curLen = Math.hypot(s.dx, s.dy);
        const maxLen = s.len * 1.55;
        if (curLen > maxLen) {
          const k = maxLen / curLen;
          s.dx *= k;
          s.dy *= k;
        }
        energy +=
          Math.abs(s.vx) +
          Math.abs(s.vy) +
          Math.abs(targetDx - s.dx) * 0.05 +
          Math.abs(targetDy - s.dy) * 0.05;
      } else {
        s.dx = s.restDx;
        s.dy = s.restDy;
      }

      const tx = s.rx + s.dx;
      const ty = s.ry + s.dy;
      const mx = (s.rx + tx) * 0.5 - s.dy * s.bend * 0.34;
      const my = (s.ry + ty) * 0.5 + s.dx * s.bend * 0.34;

      const ld = Math.hypot(tx - lx, ty - ly);
      const spec = clamp(1 - ld / (width * 0.36), 0, 1);
      const brushed = clamp(Math.hypot(s.dx - s.restDx, s.dy - s.restDy) / 12, 0, 1);
      const c = palette[s.paletteIdx];
      const lift = muted ? spec * 24 + brushed * 18 : spec * 52 + brushed * 38;
      const cr = Math.min(255, Math.round(c[0] + lift));
      const cg = Math.min(255, Math.round(c[1] + lift * (muted ? 1 : 0.86)));
      const cb = Math.min(255, Math.round(c[2] + lift * (muted ? 1 : 0.52)));
      // Keep strands seamlessly blended at rest, brightening crisply when brushed or lit
      const alpha = (s.layer === 0 ? 0.28 : s.layer === 1 ? 0.38 : 0.48) + brushed * 0.36 + spec * 0.14;

      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(0.92, alpha).toFixed(2)})`;
      ctx.lineWidth = s.thick;
      ctx.beginPath();
      ctx.moveTo(s.rx, s.ry);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();
    }

    // 4. Warm anisotropic studio sheen following cursor
    const sheen = ctx.createRadialGradient(lx, ly, 2, lx, ly, width * 0.42);
    if (muted) {
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    } else {
      sheen.addColorStop(0, 'rgba(255, 232, 168, 0.26)');
      sheen.addColorStop(0.45, 'rgba(246, 201, 83, 0.06)');
      sheen.addColorStop(1, 'rgba(18, 9, 2, 0.26)');
    }
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);

    pointer.vx *= 0.65;
    pointer.vy *= 0.65;

    return windActive || pointer.active || energy > 1.0;
  }, []);

  const ensureRunning = useCallback(() => {
    const st = stateRef.current;
    if (st.rafId || st.reducedMotion) return;
    const tick = (ms) => {
      const keepAlive = drawFrame(ms * 0.001);
      if (keepAlive) {
        st.rafId = window.requestAnimationFrame(tick);
      } else {
        st.rafId = 0;
      }
    };
    st.rafId = window.requestAnimationFrame(tick);
  }, [drawFrame]);

  const resizeCanvas = useCallback(() => {
    const btn = btnRef.current;
    const canvas = canvasRef.current;
    if (!btn || !canvas) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const st = stateRef.current;
    if (st.width === width && st.height === height && st.dpr === dpr) return;
    st.width = width;
    st.height = height;
    st.dpr = dpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    st.strands = buildStrands(width, height);
    drawFrame(performance.now() * 0.001);
  }, [drawFrame]);

  useEffect(() => {
    const st = stateRef.current;
    const mq = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    const syncMotion = () => {
      st.reducedMotion = Boolean(mq && mq.matches);
      if (st.reducedMotion && st.rafId) {
        window.cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
      drawFrame(performance.now() * 0.001);
    };
    syncMotion();
    if (mq && mq.addEventListener) mq.addEventListener('change', syncMotion);

    const img = new Image();
    img.src = `${process.env.PUBLIC_URL || ''}/cta/fur-base.webp`;
    img.onload = () => {
      baseImgRef.current = img;
      drawFrame(performance.now() * 0.001);
    };
    baseImgRef.current = img;

    resizeCanvas();
    const ro = typeof ResizeObserver !== 'undefined' && btnRef.current
      ? new ResizeObserver(() => resizeCanvas())
      : null;
    if (ro && btnRef.current) ro.observe(btnRef.current);
    window.addEventListener('resize', resizeCanvas);

    return () => {
      if (st.rafId) window.cancelAnimationFrame(st.rafId);
      st.rafId = 0;
      if (mq && mq.removeEventListener) mq.removeEventListener('change', syncMotion);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [drawFrame, resizeCanvas]);

  useEffect(() => {
    drawFrame(performance.now() * 0.001);
    if (isGenerating || isCacheCheck) ensureRunning();
  }, [isMuted, isGenerating, isCacheCheck, drawFrame, ensureRunning]);

  const handlePointerMove = useCallback((e) => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const st = stateRef.current;
    const prev = st.pointer;
    if (prev.active) {
      prev.vx = clamp((x - prev.x) * 1.15, -38, 38);
      prev.vy = clamp((y - prev.y) * 1.15, -38, 38);
    } else {
      prev.vx = 0;
      prev.vy = 0;
    }
    prev.x = x;
    prev.y = y;
    prev.active = true;
    st.light.x = clamp(x / (rect.width || 1), 0, 1);
    st.light.y = clamp(y / (rect.height || 1), 0, 1);
    if (!st.reducedMotion) {
      const rx = ((0.5 - st.light.y) * 4.5).toFixed(2);
      const ry = ((st.light.x - 0.5) * 4.5).toFixed(2);
      const apx = ((st.light.x - 0.5) * 8).toFixed(1);
      const apy = ((st.light.y - 0.5) * 5).toFixed(1);
      btn.style.setProperty('--fur-rx', `${rx}deg`);
      btn.style.setProperty('--fur-ry', `${ry}deg`);
      btn.style.setProperty('--ape-px', `${apx}px`);
      btn.style.setProperty('--ape-py', `${apy}px`);
      ensureRunning();
    }
  }, [ensureRunning]);

  const handlePointerLeave = useCallback(() => {
    const btn = btnRef.current;
    const st = stateRef.current;
    st.pointer.active = false;
    st.pointer.x = -999;
    st.pointer.y = -999;
    st.light.x = 0.36;
    st.light.y = 0.28;
    if (btn) {
      btn.style.setProperty('--fur-rx', '0deg');
      btn.style.setProperty('--fur-ry', '0deg');
      btn.style.setProperty('--ape-px', '0px');
      btn.style.setProperty('--ape-py', '0px');
    }
    if (!st.reducedMotion) ensureRunning();
  }, [ensureRunning]);

  const handlePointerDown = useCallback((e) => {
    const btn = btnRef.current;
    if (!btn || disabled) return;
    const rect = btn.getBoundingClientRect();
    const st = stateRef.current;
    st.pointer.x = e.clientX - rect.left;
    st.pointer.y = e.clientY - rect.top;
    st.pointer.vx = 0;
    st.pointer.vy = 8;
    st.pointer.active = true;
    if (!st.reducedMotion) ensureRunning();
  }, [disabled, ensureRunning]);

  return (
    <button
      ref={btnRef}
      type="button"
      className={className}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      onPointerDown={handlePointerDown}
      disabled={disabled}
      aria-busy={ariaBusy}
      aria-label={ariaLabel}
      title={title}
    >
      <canvas ref={canvasRef} className="fur-btn__canvas" aria-hidden="true" />
      <span className={`fur-btn__ape${isRemoteSquare ? ' is-full-render' : ''}`} aria-hidden="true">
        <img
          src={detailSrc}
          alt=""
          decoding="async"
          onError={() => {
            if (detailSrc !== fallbackDetailUrl) setDetailSrc(fallbackDetailUrl);
          }}
        />
      </span>
      <span className="fur-btn__scrim" aria-hidden="true" />
      <span className="fur-btn__content">
        <span className="fur-btn__label">{label}</span>
        {badge && (
          <span className={`fur-btn__pill${isCached ? ' is-cached' : ''}`}>
            {isCached && <span className="fur-btn__dot" aria-hidden="true" />}
            {badge}
          </span>
        )}
      </span>
      {(isGenerating || isCacheCheck) && (
        <span className="preview-vinyl-toy__loading-bar" aria-hidden="true" />
      )}
    </button>
  );
}
