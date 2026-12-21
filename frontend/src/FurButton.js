import React, { useEffect, useRef, useCallback } from 'react';

/**
 * Interactive 3D-Fur Hero CTA button.
 *
 * Dynamically extracts the selected ape's OWN fur/skin patch from the neck zone
 * (prefers the v7.2-clean 3D render when cached — Vercel Blob serves CORS `*` —
 * otherwise falls back immediately to the same-origin 2D preview blob URL).
 *
 * The extracted patch is mirror-tiled proportionally (so Cheetah/Leo spots,
 * Noise/Trippy patterns, and metal seams never stretch), and each interactive
 * spring-physics strand samples its exact RGB color directly from the ape's fur
 * beneath its root. Moving the cursor (or dragging a finger) parts, combs, and
 * illuminates the fur in real time. Auto-sleeps at rest (0% idle CPU).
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

const DEFAULT_GOLDEN_PALETTE = [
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

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Extracts a crisp, square-ish fur patch from the ape's neck zone
 * (x: 44.5%..55.5%, y: 73.5%..82.5%) which stays unobstructed on shirts,
 * hoodies, bandoliers, hats, and glasses across the BAYC/AFA template.
 * Returns a mirror-tiled offscreen canvas + sampled pixel buffer + accent color.
 */
function extractFurFromImage(img) {
  if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    // Left-of-center neck zone crop avoids chin, shirt collars, and right-side pipes/bandoliers
    const sx = Math.round(nw * 0.435);
    const sy = Math.round(nh * 0.745);
    const sw = Math.max(8, Math.round(nw * 0.08));
    const sh = Math.max(8, Math.round(nh * 0.082));

    // Step 1: isolate raw fur patch (96x84)
    const patchW = 96;
    const patchH = 84;
    const patch = document.createElement('canvas');
    patch.width = patchW;
    patch.height = patchH;
    const pctx = patch.getContext('2d', { willReadFrequently: true });
    if (!pctx) return null;
    pctx.drawImage(img, sx, sy, sw, sh, 0, 0, patchW, patchH);

    // Trigger security check early (throws if canvas tainted by CORS)
    const raw = pctx.getImageData(0, 0, patchW, patchH).data;

    // Step 2: compute 8-step luminance palette + bright accent border hue
    const samples = [];
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (let i = 0; i < raw.length; i += 16) {
      const r = raw[i];
      const g = raw[i + 1];
      const b = raw[i + 2];
      samples.push({ r, g, b, l: luminance(r, g, b) });
      rSum += r;
      gSum += g;
      bSum += b;
      count += 1;
    }
    if (!count) return null;
    samples.sort((a, b) => a.l - b.l);
    const palette = [0.06, 0.18, 0.30, 0.44, 0.58, 0.72, 0.86, 0.96].map((q) => {
      const p = samples[Math.min(samples.length - 1, Math.floor(q * samples.length))];
      return [p.r, p.g, p.b];
    });
    const highlight = samples[Math.min(samples.length - 1, Math.floor(0.84 * samples.length))];
    const avg = [Math.round(rSum / count), Math.round(gSum / count), Math.round(bSum / count)];

    // Step 3: build seamless 2-tile mirrored pattern (192x84) so spots/textures never stretch or seam
    const tileW = patchW * 2;
    const tile = document.createElement('canvas');
    tile.width = tileW;
    tile.height = patchH;
    const tctx = tile.getContext('2d', { willReadFrequently: true });
    if (!tctx) return null;
    tctx.drawImage(patch, 0, 0);
    tctx.save();
    tctx.translate(tileW, 0);
    tctx.scale(-1, 1);
    tctx.drawImage(patch, 0, 0);
    tctx.restore();

    const tileData = tctx.getImageData(0, 0, tileW, patchH).data;

    // Slight variance check: spotted/noise skins look awesome when slightly richer/crisper
    const spread = samples[Math.floor(0.9 * samples.length)].l - samples[Math.floor(0.1 * samples.length)].l;
    const isPatterned = spread > 48;

    return {
      tile,
      tileW,
      tileH: patchH,
      tileData,
      palette,
      avg,
      accent: [
        Math.min(255, Math.round(highlight.r * 1.12 + 12)),
        Math.min(255, Math.round(highlight.g * 1.12 + 10)),
        Math.min(255, Math.round(highlight.b * 1.12 + 8)),
      ],
      isPatterned,
    };
  } catch (e) {
    return null;
  }
}

function sampleTileRgb(fur, x, y, width, height) {
  if (!fur || !fur.tileData) return null;
  const scale = Math.max(height + 16, 84) / fur.tileH;
  const drawW = fur.tileW * scale;
  const tx = (((x / drawW) % 1) + 1) % 1;
  const ty = clamp((y + 8) / (height + 16), 0, 0.999);
  const px = Math.min(fur.tileW - 1, Math.floor(tx * fur.tileW));
  const py = Math.min(fur.tileH - 1, Math.floor(ty * fur.tileH));
  const idx = (py * fur.tileW + px) * 4;
  return [fur.tileData[idx], fur.tileData[idx + 1], fur.tileData[idx + 2]];
}

function buildStrands(width, height, fur) {
  const rand = seededRandom(81472);
  const cols = clamp(Math.round(width / 6.8), 48, 82);
  const rows = clamp(Math.round(height / 4.8), 11, 16);
  const cellW = (width + 32) / cols;
  const cellH = (height + 28) / rows;
  const strands = [];
  const palette = fur ? fur.palette : DEFAULT_GOLDEN_PALETTE;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rx = -16 + (c + 0.08 + rand() * 0.84) * cellW;
      const ry = -14 + (r + 0.08 + rand() * 0.84) * cellH;
      // Organic diagonal wave matching natural groomed ape fur
      const flow =
        -0.28 +
        Math.sin(rx * 0.02 + ry * 0.044) * 0.24 +
        Math.cos(rx * 0.012 - ry * 0.058) * 0.14 +
        (rand() - 0.5) * 0.26;
      const len = 14 + rand() * 14;
      const tier = rand();
      const layer = tier < 0.3 ? 0 : tier < 0.68 ? 1 : 2;
      const paletteIdx =
        layer === 0
          ? Math.floor(rand() * 3)
          : layer === 1
            ? 2 + Math.floor(rand() * 3)
            : 4 + Math.floor(rand() * 4);
      const thick =
        layer === 0 ? 1.2 + rand() * 0.45 : layer === 1 ? 0.85 + rand() * 0.36 : 0.55 + rand() * 0.32;
      const bend = (rand() - 0.5) * 0.52;
      const restDx = Math.cos(flow) * len;
      const restDy = Math.sin(flow) * len;

      // Exact pixel color directly beneath the strand root (preserves Leo spots, Trippy noise, etc.)
      const localRgb = fur ? sampleTileRgb(fur, rx, ry, width, height) : null;
      const baseRgb = localRgb || palette[paletteIdx];
      // Slight per-strand tonal variation so solid-color furs (Blue, Pink, Gold) still read rich & hairy
      const toneShift = (layer === 0 ? -24 : layer === 1 ? 0 : 22) + (rand() - 0.5) * 26;
      const rgb = [
        clamp(Math.round(baseRgb[0] + toneShift), 0, 255),
        clamp(Math.round(baseRgb[1] + toneShift), 0, 255),
        clamp(Math.round(baseRgb[2] + toneShift), 0, 255),
      ];

      strands.push({
        rx,
        ry,
        len,
        layer,
        rgb,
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
  furSourceUrl = '',
  previewSourceUrl = '',
  isCached = false,
  isGenerating = false,
  isCacheCheck = false,
  isMuted = false,
}) {
  const btnRef = useRef(null);
  const canvasRef = useRef(null);
  const stateRef = useRef({
    width: 0,
    height: 0,
    dpr: 1,
    fur: null,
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
    const { width, height, fur, strands, pointer, light, isMuted: muted, isGenerating: gen, isCacheCheck: checking } = st;
    if (!width || !height) return false;

    ctx.clearRect(0, 0, width, height);

    // 1. Base coat: mirror-tiled REAL fur patch from the selected ape (zero stretching!)
    if (fur && fur.tile) {
      const shiftX = (0.5 - light.x) * 12;
      const shiftY = (0.5 - light.y) * 6;
      const scale = Math.max(height + 16, 84) / fur.tileH;
      const drawW = fur.tileW * scale;
      const drawH = fur.tileH * scale;
      const startX = -drawW + ((((shiftX) % drawW) + drawW) % drawW);
      const y = (height - drawH) * 0.5 + shiftY;
      for (let x = startX; x < width + drawW; x += drawW) {
        ctx.drawImage(fur.tile, x, y, drawW + 1, drawH);
      }
      if (muted) {
        ctx.fillStyle = 'rgba(18, 19, 22, 0.78)';
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.fillStyle = 'rgba(10, 8, 6, 0.14)';
        ctx.fillRect(0, 0, width, height);
      }
    } else {
      const bg = ctx.createLinearGradient(0, 0, width, height);
      if (muted) {
        bg.addColorStop(0, '#1e1f23');
        bg.addColorStop(0.5, '#2a2b30');
        bg.addColorStop(1, '#18191c');
      } else {
        bg.addColorStop(0, '#3e270e');
        bg.addColorStop(0.5, '#6e491c');
        bg.addColorStop(1, '#311e0a');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Soft dark parting depression directly beneath pointer / finger
    if (pointer.active && !st.reducedMotion) {
      const partGrad = ctx.createRadialGradient(pointer.x, pointer.y, 2, pointer.x, pointer.y, 50);
      partGrad.addColorStop(0, 'rgba(8, 6, 4, 0.42)');
      partGrad.addColorStop(0.55, 'rgba(8, 6, 4, 0.16)');
      partGrad.addColorStop(1, 'rgba(8, 6, 4, 0)');
      ctx.fillStyle = partGrad;
      ctx.fillRect(pointer.x - 54, pointer.y - 54, 108, 108);
    }

    // 3. Spring-physics hair strands colored directly from the selected ape's own fur pixels
    const lx = light.x * width;
    const ly = light.y * height;
    const radius = 88;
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
        targetDx += wave * 7.5;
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
          const partStrength = f * 18;
          s.vx += (vx / dist) * partStrength * 0.32;
          s.vy += (vy / dist) * partStrength * 0.32;
          if (pSpeed > 0.3) {
            const drag = Math.min(24, pSpeed * 0.68) * f;
            s.vx += (pointer.vx / (pSpeed || 1)) * drag * 0.44;
            s.vy += (pointer.vy / (pSpeed || 1)) * drag * 0.44;
          }
        }
      }

      if (!st.reducedMotion) {
        const ax = (targetDx - s.dx) * 0.088;
        const ay = (targetDy - s.dy) * 0.088;
        s.vx = (s.vx + ax) * 0.81;
        s.vy = (s.vy + ay) * 0.81;
        s.dx += s.vx;
        s.dy += s.vy;

        const curLen = Math.hypot(s.dx, s.dy);
        const maxLen = s.len * 1.58;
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
      const brushed = clamp(Math.hypot(s.dx - s.restDx, s.dy - s.restDy) / 11, 0, 1);
      const c = muted ? MUTED_PALETTE[s.paletteIdx] : s.rgb;
      const lift = muted ? spec * 24 + brushed * 18 : spec * 48 + brushed * 36;
      const cr = Math.min(255, Math.round(c[0] + lift));
      const cg = Math.min(255, Math.round(c[1] + lift * (muted ? 1 : 0.96)));
      const cb = Math.min(255, Math.round(c[2] + lift * (muted ? 1 : 0.88)));
      const alpha = (s.layer === 0 ? 0.38 : s.layer === 1 ? 0.52 : 0.64) + brushed * 0.3 + spec * 0.14;

      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(0.95, alpha).toFixed(2)})`;
      ctx.lineWidth = s.thick;
      ctx.beginPath();
      ctx.moveTo(s.rx, s.ry);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();
    }

    // 4. Anisotropic studio sheen following cursor
    const sheen = ctx.createRadialGradient(lx, ly, 2, lx, ly, width * 0.44);
    if (muted) {
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    } else {
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
      sheen.addColorStop(1, 'rgba(8, 6, 4, 0.28)');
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

  const applyExtractedFur = useCallback((fur) => {
    const st = stateRef.current;
    st.fur = fur;
    const btn = btnRef.current;
    if (btn && fur && fur.accent) {
      const [ar, ag, ab] = fur.accent;
      btn.style.setProperty('--fur-border', `rgba(${ar}, ${ag}, ${ab}, 0.56)`);
      btn.style.setProperty('--fur-glow', `rgba(${ar}, ${ag}, ${ab}, 0.22)`);
    }
    if (st.width && st.height) {
      st.strands = buildStrands(st.width, st.height, fur);
    }
    drawFrame(performance.now() * 0.001);
  }, [drawFrame]);

  // Extract fur from the selected ape (prefers cached v7.2 3D render, immediately seeded by 2D preview blob)
  useEffect(() => {
    let cancelled = false;
    const loadAndExtract = (url, isCrossOrigin) => {
      if (!url) return;
      const img = new Image();
      if (isCrossOrigin) img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const fur = extractFurFromImage(img);
        if (fur) applyExtractedFur(fur);
      };
      img.src = url;
    };

    // Fast path: sample straight from same-origin 2D ape blob URL (0ms, zero extra network!)
    if (previewSourceUrl && (previewSourceUrl.startsWith('blob:') || previewSourceUrl.startsWith('data:'))) {
      loadAndExtract(previewSourceUrl, false);
    }

    // Upgrade path: when this ape has a cached v7.2 3D render on Vercel Blob (CORS *), sample the real CGI fur!
    if (furSourceUrl) {
      loadAndExtract(furSourceUrl, true);
    }

    return () => {
      cancelled = true;
    };
  }, [previewSourceUrl, furSourceUrl, applyExtractedFur]);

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
    st.strands = buildStrands(width, height, st.fur);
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
      btn.style.setProperty('--fur-rx', `${rx}deg`);
      btn.style.setProperty('--fur-ry', `${ry}deg`);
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
