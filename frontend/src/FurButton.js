import React, { useEffect, useRef, useCallback } from 'react';

/**
 * Hyperrealistic Interactive 3D-Fur Hero CTA button.
 *
 * Dual-stage rendering architecture for dense, cinema-grade fur at 60fps:
 *  - Stage 1 (pre-baked once per ape/resize into an offscreen canvas):
 *    Extracts the selected ape's OWN neck fur patch (prefers cached v7.2-clean
 *    3D render with CORS `*`, else same-origin 2D preview blob), mirror-tiles it
 *    proportionally, and grows ~5,500–7,000 ultra-fine root-to-tip shaded micro-fibers
 *    grouped in coherent groomed clumps with subtle ambient occlusion. Even flat
 *    2D cartoon fur (Cheetah/Leo spots, Blue, Noise, Gold) transforms into dense,
 *    velvety 3D CGI fur with softened hairy spot edges.
 *  - Stage 2 (live 60fps physics layer, auto-sleeps at 0% CPU when settled):
 *    ~1,700–2,200 ultra-fine spring-physics guard hairs colored directly from the
 *    ape's fur beneath each root, with dual-pass tapered sunlit tips and anisotropic
 *    Kajiya-Kay-style studio sheen tracking the mouse cursor (or touch drag).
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

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Smooth coherent multi-octave fur flow field (groomed direction + organic swirls). */
function flowAngle(x, y) {
  return (
    -0.24 +
    Math.sin(x * 0.014 + y * 0.036) * 0.22 +
    Math.cos(x * 0.009 - y * 0.052) * 0.14 +
    Math.sin(x * 0.042 - y * 0.025) * 0.08
  );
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

function extractFurFromImage(img) {
  if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    // Left-of-center neck zone avoids chin, shirt collars, and right-side pipes/bandoliers
    const sx = Math.round(nw * 0.435);
    const sy = Math.round(nh * 0.745);
    const sw = Math.max(8, Math.round(nw * 0.08));
    const sh = Math.max(8, Math.round(nh * 0.082));

    const patchW = 96;
    const patchH = 88;
    const patch = document.createElement('canvas');
    patch.width = patchW;
    patch.height = patchH;
    const pctx = patch.getContext('2d', { willReadFrequently: true });
    if (!pctx) return null;
    pctx.drawImage(img, sx, sy, sw, sh, 0, 0, patchW, patchH);

    const raw = pctx.getImageData(0, 0, patchW, patchH).data;

    const samples = [];
    for (let i = 0; i < raw.length; i += 16) {
      const r = raw[i];
      const g = raw[i + 1];
      const b = raw[i + 2];
      samples.push({ r, g, b, l: luminance(r, g, b) });
    }
    if (!samples.length) return null;
    samples.sort((a, b) => a.l - b.l);
    const palette = [0.06, 0.18, 0.30, 0.44, 0.58, 0.72, 0.86, 0.96].map((q) => {
      const p = samples[Math.min(samples.length - 1, Math.floor(q * samples.length))];
      return [p.r, p.g, p.b];
    });
    const highlight = samples[Math.min(samples.length - 1, Math.floor(0.84 * samples.length))];

    // Seamless mirrored tile (192x88) keeps leopard spots, noise, and fur grain sharp & unstretched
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

    return {
      tile,
      tileW,
      tileH: patchH,
      tileData,
      palette,
      accent: [
        Math.min(255, Math.round(highlight.r * 1.12 + 14)),
        Math.min(255, Math.round(highlight.g * 1.12 + 12)),
        Math.min(255, Math.round(highlight.b * 1.12 + 10)),
      ],
    };
  } catch (e) {
    return null;
  }
}

function sampleTileRgb(fur, x, y, width, height) {
  if (!fur || !fur.tileData) return null;
  const scale = Math.max(height + 20, 88) / fur.tileH;
  const drawW = fur.tileW * scale;
  const tx = (((x / drawW) % 1) + 1) % 1;
  const ty = clamp((y + 10) / (height + 20), 0, 0.999);
  const px = Math.min(fur.tileW - 1, Math.floor(tx * fur.tileW));
  const py = Math.min(fur.tileH - 1, Math.floor(ty * fur.tileH));
  const idx = (py * fur.tileW + px) * 4;
  return [fur.tileData[idx], fur.tileData[idx + 1], fur.tileData[idx + 2]];
}

/**
 * Pre-renders the ultra-dense plush undercoat (5,500–7,000 micro-fibers with clump AO
 * and root-to-tip shading) once into an offscreen canvas for effortless 60fps.
 */
function bakeDenseUndercoat(width, height, dpr, fur, muted) {
  const padX = 16;
  const padY = 10;
  const cw = width + padX * 2;
  const ch = height + padY * 2;
  const off = document.createElement('canvas');
  off.width = Math.round(cw * dpr);
  off.height = Math.round(ch * dpr);
  const ctx = off.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Softly blurred base texture (dissolves any hard 2D cartoon ink outlines into velvety depth)
  if (fur && fur.tile && !muted) {
    const scale = Math.max(height + 20, 88) / fur.tileH;
    const drawW = fur.tileW * scale;
    const drawH = fur.tileH * scale;
    const y = (ch - drawH) * 0.5;
    ctx.save();
    ctx.filter = 'blur(0.9px)';
    for (let x = -drawW; x < cw + drawW; x += drawW) {
      ctx.drawImage(fur.tile, x, y, drawW + 1, drawH);
    }
    ctx.restore();
    // Subtle deep plush base darkening so individual lighter hair strands pop with 3D depth
    ctx.fillStyle = 'rgba(10, 8, 6, 0.24)';
    ctx.fillRect(0, 0, cw, ch);
  } else {
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    if (muted) {
      bg.addColorStop(0, '#18191c');
      bg.addColorStop(0.5, '#25262a');
      bg.addColorStop(1, '#141518');
    } else {
      bg.addColorStop(0, '#2e1b08');
      bg.addColorStop(0.5, '#5b3913');
      bg.addColorStop(1, '#241506');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
  }

  // 2. Grow 5,200–7,000 hyper-fine overlapping micro-fibers with natural root-to-tip shading
  const rand = seededRandom(420814);
  const count = clamp(Math.round((cw * ch) / 6.8), 3800, 6800);
  const palette = muted ? MUTED_PALETTE : (fur ? fur.palette : DEFAULT_GOLDEN_PALETTE);
  ctx.lineCap = 'round';

  for (let i = 0; i < count; i += 1) {
    const rx = rand() * cw;
    const ry = rand() * ch;
    const f = flowAngle(rx, ry) + (rand() - 0.5) * 0.34;
    const tier = rand();
    // Dense short base fibers + longer soft mid-fibers
    const len = tier < 0.55 ? 8 + rand() * 8 : 13 + rand() * 12;
    const bend = (rand() - 0.5) * 0.42;
    const dx = Math.cos(f) * len;
    const dy = Math.sin(f) * len;
    const tx = rx + dx;
    const ty = ry + dy;
    const mx = (rx + tx) * 0.5 - dy * bend * 0.36;
    const my = (ry + ty) * 0.5 + dx * bend * 0.36;

    const baseRgb = muted
      ? palette[Math.floor(rand() * palette.length)]
      : (fur ? sampleTileRgb(fur, rx - padX, ry - padY, width, height) : null) || palette[Math.floor(rand() * palette.length)];

    // Ambient occlusion: darker root shadow + slightly brighter mid-tip
    const lumShift = tier < 0.3 ? -34 : tier < 0.72 ? -8 : 22 + rand() * 18;
    const jitter = (rand() - 0.5) * 18;
    const r = clamp(Math.round(baseRgb[0] + lumShift + jitter), 0, 255);
    const g = clamp(Math.round(baseRgb[1] + lumShift + jitter * 0.96), 0, 255);
    const b = clamp(Math.round(baseRgb[2] + lumShift + jitter * 0.9), 0, 255);

    // Occasional micro-AO shadow hair underneath tufts creates tangible fur thickness
    if (tier < 0.24) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(rx, ry + 0.7);
      ctx.quadraticCurveTo(mx, my + 0.8, tx, ty + 0.9);
      ctx.stroke();
    }

    ctx.strokeStyle = `rgba(${r},${g},${b},${(tier < 0.5 ? 0.54 : 0.62).toFixed(2)})`;
    ctx.lineWidth = tier < 0.5 ? 0.45 + rand() * 0.32 : 0.38 + rand() * 0.28;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();
  }

  return { canvas: off, padX, padY, cw, ch };
}

/**
 * Builds ~1,700–2,200 ultra-fine live spring-physics guard hairs colored directly
 * from the ape's own fur patch beneath each root.
 */
function buildStrands(width, height, fur) {
  const rand = seededRandom(81472);
  const cols = clamp(Math.round(width / 4.4), 76, 114);
  const rows = clamp(Math.round(height / 3.9), 15, 20);
  const cellW = (width + 32) / cols;
  const cellH = (height + 28) / rows;
  const strands = [];
  const palette = fur ? fur.palette : DEFAULT_GOLDEN_PALETTE;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rx = -16 + (c + 0.06 + rand() * 0.88) * cellW;
      const ry = -14 + (r + 0.06 + rand() * 0.88) * cellH;
      const flow = flowAngle(rx, ry) + (rand() - 0.5) * 0.24;
      const tier = rand();
      const layer = tier < 0.5 ? 0 : 1; // 0 = fine body hair, 1 = silky luminous guard hair
      const len = layer === 0 ? 11 + rand() * 9 : 16 + rand() * 14;
      const thick = layer === 0 ? 0.52 + rand() * 0.28 : 0.34 + rand() * 0.22;
      const bend = (rand() - 0.5) * 0.48;
      const restDx = Math.cos(flow) * len;
      const restDy = Math.sin(flow) * len;

      const paletteIdx = layer === 0 ? 1 + Math.floor(rand() * 4) : 4 + Math.floor(rand() * 4);
      const localRgb = fur ? sampleTileRgb(fur, rx, ry, width, height) : null;
      const baseRgb = localRgb || palette[paletteIdx];
      const toneShift = (layer === 0 ? -12 : 24) + (rand() - 0.5) * 26;
      const rgb = [
        clamp(Math.round(baseRgb[0] + toneShift), 0, 255),
        clamp(Math.round(baseRgb[1] + toneShift), 0, 255),
        clamp(Math.round(baseRgb[2] + toneShift), 0, 255),
      ];
      // Brighter specular tip tone for tapered hyperrealistic hair ends
      const tipRgb = [
        clamp(Math.round(rgb[0] + 46), 0, 255),
        clamp(Math.round(rgb[1] + 42), 0, 255),
        clamp(Math.round(rgb[2] + 34), 0, 255),
      ];

      strands.push({
        rx,
        ry,
        len,
        layer,
        rgb,
        tipRgb,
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
    undercoat: null,
    undercoatMuted: false,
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

  const ensureUndercoat = useCallback(() => {
    const st = stateRef.current;
    if (!st.width || !st.height) return;
    if (!st.undercoat || st.undercoatMuted !== st.isMuted) {
      st.undercoat = bakeDenseUndercoat(st.width, st.height, st.dpr, st.fur, st.isMuted);
      st.undercoatMuted = st.isMuted;
    }
  }, []);

  const drawFrame = useCallback((nowSec) => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const st = stateRef.current;
    const { width, height, strands, pointer, light, isMuted: muted, isGenerating: gen, isCacheCheck: checking } = st;
    if (!width || !height) return false;

    ensureUndercoat();
    ctx.clearRect(0, 0, width, height);

    // 1. Pre-baked ultra-dense 6,000-fiber plush undercoat with subtle volumetric parallax
    if (st.undercoat && st.undercoat.canvas) {
      const shiftX = (0.5 - light.x) * 10;
      const shiftY = (0.5 - light.y) * 5;
      ctx.drawImage(
        st.undercoat.canvas,
        -st.undercoat.padX + shiftX,
        -st.undercoat.padY + shiftY,
        st.undercoat.cw,
        st.undercoat.ch,
      );
    }

    // 2. Soft dark parting depression directly beneath pointer / finger (reveals deep undercoat AO)
    if (pointer.active && !st.reducedMotion) {
      const partGrad = ctx.createRadialGradient(pointer.x, pointer.y, 1, pointer.x, pointer.y, 52);
      partGrad.addColorStop(0, 'rgba(6, 4, 2, 0.44)');
      partGrad.addColorStop(0.55, 'rgba(6, 4, 2, 0.16)');
      partGrad.addColorStop(1, 'rgba(6, 4, 2, 0)');
      ctx.fillStyle = partGrad;
      ctx.fillRect(pointer.x - 56, pointer.y - 56, 112, 112);
    }

    // 3. ~1,900 ultra-fine live spring-physics hairs with tapered sunlit guard-hair tips
    const lx = light.x * width;
    const ly = light.y * height;
    const radius = 86;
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
        targetDy += Math.cos(nowSec * 2.3 - s.rx * 0.015) * 2.8;
      }

      if (pointer.active && !st.reducedMotion) {
        const vx = s.rx - pointer.x;
        const vy = s.ry - pointer.y;
        const dSq = vx * vx + vy * vy;
        if (dSq < radiusSq) {
          const dist = Math.sqrt(dSq) || 0.001;
          const falloff = 1 - dist / radius;
          const f = falloff * falloff;
          const partStrength = f * 17;
          s.vx += (vx / dist) * partStrength * 0.3;
          s.vy += (vy / dist) * partStrength * 0.3;
          if (pSpeed > 0.3) {
            const drag = Math.min(24, pSpeed * 0.68) * f;
            s.vx += (pointer.vx / (pSpeed || 1)) * drag * 0.44;
            s.vy += (pointer.vy / (pSpeed || 1)) * drag * 0.44;
          }
        }
      }

      if (!st.reducedMotion) {
        const ax = (targetDx - s.dx) * 0.092;
        const ay = (targetDy - s.dy) * 0.092;
        s.vx = (s.vx + ax) * 0.8;
        s.vy = (s.vy + ay) * 0.8;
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
      const spec = clamp(1 - ld / (width * 0.34), 0, 1);
      const brushed = clamp(Math.hypot(s.dx - s.restDx, s.dy - s.restDy) / 10, 0, 1);
      const c = muted ? MUTED_PALETTE[s.paletteIdx] : s.rgb;
      const lift = muted ? spec * 22 + brushed * 16 : spec * 44 + brushed * 32;
      const cr = Math.min(255, Math.round(c[0] + lift));
      const cg = Math.min(255, Math.round(c[1] + lift * (muted ? 1 : 0.96)));
      const cb = Math.min(255, Math.round(c[2] + lift * (muted ? 1 : 0.9)));
      const alpha = (s.layer === 0 ? 0.58 : 0.52) + brushed * 0.28 + spec * 0.16;

      // Primary fine hair shaft
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(0.92, alpha).toFixed(2)})`;
      ctx.lineWidth = s.thick;
      ctx.beginPath();
      ctx.moveTo(s.rx, s.ry);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();

      // Secondary tapered specular tip pass on silky guard hairs (gives real photorealistic hair gleam)
      if (s.layer === 1 && !muted && (spec > 0.18 || brushed > 0.14)) {
        const tc = s.tipRgb;
        const tipAlpha = Math.min(0.75, spec * 0.42 + brushed * 0.38);
        const midX = (s.rx + mx * 2 + tx) * 0.25;
        const midY = (s.ry + my * 2 + ty) * 0.25;
        ctx.strokeStyle = `rgba(${tc[0]},${tc[1]},${tc[2]},${tipAlpha.toFixed(2)})`;
        ctx.lineWidth = s.thick * 0.65;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }

    // 4. Anisotropic studio sheen band following cursor
    const sheen = ctx.createRadialGradient(lx, ly, 2, lx, ly, width * 0.44);
    if (muted) {
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    } else {
      sheen.addColorStop(0, 'rgba(255, 250, 236, 0.16)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
      sheen.addColorStop(1, 'rgba(8, 6, 4, 0.26)');
    }
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);

    pointer.vx *= 0.65;
    pointer.vy *= 0.65;

    return windActive || pointer.active || energy > 1.0;
  }, [ensureUndercoat]);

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
    st.undercoat = null; // trigger high-density re-bake for this ape's fur
    const btn = btnRef.current;
    if (btn && fur && fur.accent) {
      const [ar, ag, ab] = fur.accent;
      btn.style.setProperty('--fur-border', `rgba(${ar}, ${ag}, ${ab}, 0.54)`);
      btn.style.setProperty('--fur-glow', `rgba(${ar}, ${ag}, ${ab}, 0.22)`);
    }
    if (st.width && st.height) {
      st.strands = buildStrands(st.width, st.height, fur);
    }
    drawFrame(performance.now() * 0.001);
  }, [drawFrame]);

  // Extract fur from the selected ape (fast 2D preview blob, upgraded seamlessly by cached v7.2 3D render)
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

    if (previewSourceUrl && (previewSourceUrl.startsWith('blob:') || previewSourceUrl.startsWith('data:'))) {
      loadAndExtract(previewSourceUrl, false);
    }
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
    st.undercoat = null;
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
