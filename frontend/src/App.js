import { holdBackground, releaseBackground, backgroundHeld, onBackgroundRelease, fetchWithTimeout } from './utils/apiLane';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import './App.css';
import {
    getAllTransactions,
    getMintedTokenIdsNewestFirst,
    buildMintDateRankMap,
    sortTokenIdsByMintDate,
    checkTokenMintStatus,
} from './services/etherscanService';
import { debug, error as logError } from './utils/debug';
import AssetStrip, { pickerTilePath } from './AssetStrip';
import { track } from './utils/track';
import { trackAssetClick, trackLookRender3d } from './utils/assetEvent';
import RecentCreations, { useRecentCreations } from './RecentCreations';
import { buildShareText, buildXIntentUrl } from './utils/shareText';
import { assetLabel } from './utils/assetLabels';
import { renderApefestLaunch, renderApefestTile } from './utils/apefestLaunch';
import { drawApefestText, canvasToBlob, loadImage, loadApefestFonts, APEFEST_CRT, APEFEST_PAGE_SCAN, APEFEST_JUMP, buildApefestShareText, apefestUnmintedText } from './utils/apefest';
import { parseTokenIdInput } from './utils/tokenId';
import {
    buildLookFingerprint,
    fetchComposed2dBlob,
    fetchCinemaCgiQuota,
    fetchRender3dCacheStatus,
    blobFromCgiImageUrl,
    formatCgiHeroBadge,
    formatCgiHeroMetaLine,
    formatCgiHeroPrimaryLabel,
    overlaysFromLook,
    requestVinylToyTransform,
} from './utils/vinylToyClient';
import { VINYL_TOY_UI_ENABLED } from './utils/vinylToyFeature';
import SiteBar from './SiteBar';
import UnmintedMintCTA from './UnmintedMintCTA';
import FurButton from './FurButton';
import Snowfall from './components/Snowfall';
import XmasHero from './components/XmasHero';
import XmasDropBar from './components/XmasDropBar';
import {
    applyLocalOverlayPipeline,
    buildForegroundLayerSearchParams,
    fetchBlobWithLocalOverlays,
    isLocalHatAsset,
    isLocalOutfitAsset,
    LOCAL_OVERLAY_IDS,
    resolveForegroundForLocalOverlays,
} from './utils/localOverlays';
import {
    XMAS_2026_ENABLED,
    XMAS_SPOTLIGHT_EXTRAS,
    XMAS_SPOTLIGHT_HANDS,
    XMAS_SPOTLIGHT_HATS,
    XMAS_SPOTLIGHT_OUTFITS,
} from './utils/xmas2026';

// ApeFest (10.17): while true, the "Add frame" button becomes the ApeFest toggle.
// Set to false after ApeFest to restore "Add frame"; nothing else needs to change.
const APEFEST_ENABLED = true;
// ApeFest default period. Official ApeFest 2026 weekend: Oct 15-18 (apefest.com, @BoredApeYC).
// Rollback 2 days after the end: from 20.10.2026 00:00 Berlin the hero shows the normal look again,
// 'OPEN YOUR APE' is back and the mode is opt-in only (toggle). Overrides for testing:
// ?apefestDefault=on|off, or env REACT_APP_APEFEST_DEFAULT=on|off.
export const APEFEST_DEFAULT_UNTIL = '2026-10-20T00:00:00+02:00';
function readApefestDefault() {
    const norm = (v) => (v === 'on' || v === 'off' ? v : null);
    try {
        const q = norm(new URLSearchParams(window.location.search).get('apefestDefault'));
        if (q) return q === 'on';
    } catch (e) { /* no window */ }
    const env = norm(process.env.REACT_APP_APEFEST_DEFAULT);
    if (env) return env === 'on';
    return Date.now() < Date.parse(APEFEST_DEFAULT_UNTIL);
}
const APEFEST_DEFAULT_ON = APEFEST_ENABLED && readApefestDefault();
// After the rollback the opt-in uses its own key, so the auto-on '1' from ApeFest week doesn't carry over.
const APEFEST_STORE_KEY = APEFEST_DEFAULT_ON ? 'afa.apefest' : 'afa.apefest.optin';

const OVERVIEW_PLACEHOLDER = '__overview__';

function OverviewLoopVideo() {
    return (
        <video
            className="overview-loop"
            autoPlay
            muted
            loop
            playsInline
            poster="./overview-poster.webp"
            width="1200"
            height="1200"
            aria-label="Looping preview of dressing up an Ape Facing Ape in the editor"
        >
            <source src="./overview.webm" type="video/webm" />
            <source src="./overview.mp4" type="video/mp4" />
        </video>
    );
}

const DEFAULT_API_URL = 'https://afa-editor.ew.r.appspot.com';
const MINT_SITE_URL = 'https://www.apefacingapes.com';
const GRID_VIEW_URL = 'https://afa-mint-progress.vercel.app';
const PREVIEW_CONCURRENCY = 2;
const PREVIEW_RETRIES = 2;
const PREVIEW_RETRY_COOLDOWN_MS = 15000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SUGGESTION_LIMIT = 20;
// Phillipp 14.10: all 'Mint to reveal' CTAs go to /claim (no id param; the site doesn't read it).
const MINT_URL = '/claim?utm_source=afa-editor&utm_medium=referral&utm_campaign=unminted-preview';
const LOADER_MESSAGES = [
    'Brewing ape magic...',
    'Polishing pixels...',
    'Mixing fresh traits...',
    'Dialing in drip...',
    'Composing your vibe...',
    'Rendering the flex...'
];
const MINT_GALLERY_SORT = {
    MINT_DATE: 'mintDate',
    TOKEN_ID: 'tokenId',
};

// Hero auto-swap (Design spec 14.10). Fixed minted ape + curated rotating looks (GO 14.11).
const HERO_ID = '2388';
// 384 until the next App Engine deploy adds 768 to THUMB_SIZES (live GAE answers 768 with a full PNG,
// which the immutable edge cache would then keep). Matches the static base frame.
const HERO_RENDER_SIZE = 384;
const HERO_BASE_STATIC = `${process.env.PUBLIC_URL || ''}/hero/2388-base.webp`;
const HERO_STEP_MS = 1200;
const HERO_HOLD_MS = 1000;
const HERO_PARAM = { hat: 'hatAssetType', outfit: 'secondAssetType', eyes: 'eyesAssetType', hand: 'assetType', mouth: 'mouthAssetType' };
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Three deterministic style cycles (HERO_ORDER: hat → outfit → eyes → hand → hat → mouth).
const HERO_CYCLES = [
    [
        { cat: 'hat', value: 'vegas' },
        { cat: 'outfit', value: 'vegas' },
        { cat: 'eyes', value: 'star_glasses' },
        { cat: 'hand', value: 'fireworks' },
        { cat: 'hat', value: 'glitter_cowboy_hat' },
        { cat: 'mouth', value: 'big_smile' },
    ],
    [
        { cat: 'hat', value: 'beret' },
        { cat: 'outfit', value: 'french_stripes' },
        { cat: 'eyes', value: 'vision_pro' },
        { cat: 'hand', value: 'gm_espresso' },
        { cat: 'hat', value: 'german_ape_club_hat' },
        { cat: 'mouth', value: 'lollipop' },
    ],
    [
        { cat: 'hat', value: 'pudgy_hat' },
        { cat: 'outfit', value: 'cheetah_hoodie' },
        { cat: 'eyes', value: 'btc_eyes' },
        { cat: 'hand', value: 'basketball' },
        { cat: 'hat', value: 'cats_hat' },
        { cat: 'mouth', value: 'banana_smile' },
    ],
];

function buildHeroStepsFromCycle(cycle) {
    const look = {};
    return cycle.map(({ cat, value }) => {
        look[cat] = value;
        return { look: { ...look }, cat, value };
    });
}

const lookParams = (look) => {
    const out = {};
    Object.entries(look || {}).forEach(([cat, v]) => { if (v) out[HERO_PARAM[cat]] = v; });
    if (!out.assetType) out.assetType = 'AFA';
    return out;
};

const heroAssetUrl = (look) => {
    const q = new URLSearchParams({ tokenId: HERO_ID, assetType: 'AFA', size: String(HERO_RENDER_SIZE), ...lookParams(look) });
    return pickerTilePath('get-asset', q.toString());
};

// Edge-cached /img URLs: decode in memory, reuse the same URL for display (browser + CDN cache).
const preloadHeroFrame = async (url) => {
    try {
        const img = new Image();
        img.src = url;
        if (img.decode) await img.decode();
        return url;
    } catch (e) {
        return url;
    }
};

const preloadImage = async (url) => {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blobUrl = URL.createObjectURL(await res.blob());
        const img = new Image();
        img.src = blobUrl;
        if (img.decode) await img.decode().catch(() => {});
        return blobUrl;
    } catch (e) {
        return url;
    }
};

// Hero in ApeFest mode (Phillipp 15.10): every frame gets the launch look. Server asset with a
// transparent background -> launch render in the worker -> exact pixels as BMP blob URL (no PNG encode).
// The worker is serial; renders queue up while the previous cycle is on screen.
const heroApefestFrame = async (url) => {
    const u = new URL(url, window.location.href);
    u.searchParams.set('thirdAssetType', 'transparent');
    const res = await fetch(u.toString());
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const canvas = await renderApefestLaunch(await res.blob(), 'square');
    const blob = canvas.apefestBmp || await canvasToBlob(canvas);
    return URL.createObjectURL(blob);
};

function Hero({ mintedIds, onSubmitId, onOpenLook, onExplore, apefest = false, explore = false }) {
    const [value, setValue] = useState('');
    const [heroIdError, setHeroIdError] = useState('');

    const urlFor = useCallback((look) => heroAssetUrl(look), []);

    const reduceMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
    const [steps, setSteps] = useState(null);      // current cycle
    const [ready, setReady] = useState(false);     // all 6 preloaded
    const [stepIdx, setStepIdx] = useState(-1);    // -1 = original ape
    const [layers, setLayers] = useState(() => (
        apefest ? { a: null, b: null, front: 'a' } : { a: HERO_BASE_STATIC, b: null, front: 'a' }
    ));
    const [stopped, setStopped] = useState(false);
    const hoverRef = useRef(false);
    const inViewRef = useRef(true);
    const stageRef = useRef(null);
    const cycleIdxRef = useRef(0);

    // Cycles: build + preload all 6 looks first. The next cycle preloads during the
    // current one, so the reset to the original ape is short.
    const nextCycleRef = useRef(null);
    const baseSrcRef = useRef(apefest ? null : HERO_BASE_STATIC);
    const prevStepsRef = useRef(null);
    const baseReadyRef = useRef(null);
    const prepareCycle = useCallback(() => {
        const cycle = HERO_CYCLES[cycleIdxRef.current % HERO_CYCLES.length];
        cycleIdxRef.current += 1;
        const next = buildHeroStepsFromCycle(cycle);
        const load = apefest
            ? (url) => heroApefestFrame(url).catch(() => preloadImage(url))
            : preloadHeroFrame;
        const done = (apefest && baseReadyRef.current ? baseReadyRef.current : Promise.resolve())
            .then(() => Promise.all(next.map((st) => load(urlFor(st.look)))))
            .then((srcs) => next.map((st, i) => ({ ...st, src: srcs[i] })));
        nextCycleRef.current = done;
        return done;
    }, [urlFor, apefest]);
    const startCycle = useCallback(async () => {
        const pending = nextCycleRef.current || prepareCycle();
        nextCycleRef.current = null;
        setReady(false);
        const next = await pending;
        // Free ApeFest blob URLs from the previous cycle once off screen.
        const old = prevStepsRef.current;
        prevStepsRef.current = next;
        if (old) window.setTimeout(() => old.forEach((st) => { if (st.src && st.src.startsWith('blob:')) URL.revokeObjectURL(st.src); }), 3000);
        setSteps(next);
        setReady(true);
    }, [prepareCycle]);

    useEffect(() => {
        setStepIdx(-1);
        nextCycleRef.current = null;
        cycleIdxRef.current = 0;
        let cancelled = false;
        if (apefest) {
            // ApeFest: never show the plain ape; the base frame renders first, the cycle after it.
            baseSrcRef.current = null;
            setLayers({ a: null, b: null, front: 'a' });
            baseReadyRef.current = heroApefestFrame(urlFor(null))
                .catch(() => preloadImage(urlFor(null)))
                .then((src) => {
                    baseSrcRef.current = src;
                    if (!cancelled) setLayers((prev) => (prev.a || prev.b ? prev : { a: src, b: null, front: 'a' }));
                });
        } else {
            baseReadyRef.current = null;
            baseSrcRef.current = HERO_BASE_STATIC;
            setLayers({ a: HERO_BASE_STATIC, b: null, front: 'a' });
        }
        startCycle();
        return () => { cancelled = true; };
    }, [urlFor, startCycle, apefest]);

    // Reduced motion: show the full look statically.
    useEffect(() => {
        if (reduceMotion && ready && steps) {
            setStepIdx(steps.length - 1);
            setLayers({ a: steps[steps.length - 1].src || urlFor(steps[steps.length - 1].look), b: null, front: 'a' });
        }
    }, [reduceMotion, ready, steps, urlFor]);

    // Pause when out of viewport.
    useEffect(() => {
        const el = stageRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') return undefined;
        const io = new IntersectionObserver(([e]) => { inViewRef.current = e.isIntersecting; }, { threshold: 0.1 });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    useEffect(() => {
        if (reduceMotion || stopped || !ready || !steps) return undefined;
        const isLast = stepIdx === steps.length - 1;
        const delay = isLast ? HERO_STEP_MS + HERO_HOLD_MS : HERO_STEP_MS;
        let timer = null;
        const tick = () => {
            if (document.hidden || hoverRef.current || !inViewRef.current) { timer = window.setTimeout(tick, 250); return; }
            const show = (url) => setLayers((prev) => (prev.front === 'a' ? { ...prev, b: url, front: 'b' } : { ...prev, a: url, front: 'a' }));
            if (isLast) {
                // Reset to the original ape, then prepare a fresh cycle.
                show(baseSrcRef.current || HERO_BASE_STATIC);
                setStepIdx(-1);
                startCycle();
            } else {
                show(steps[stepIdx + 1].src || urlFor(steps[stepIdx + 1].look));
                setStepIdx(stepIdx + 1);
                if (stepIdx + 1 === 2 && !nextCycleRef.current) prepareCycle();
            }
        };
        timer = window.setTimeout(tick, delay);
        return () => window.clearTimeout(timer);
    }, [reduceMotion, stopped, ready, steps, stepIdx, urlFor, startCycle, prepareCycle]);

    const current = steps && stepIdx >= 0 ? steps[stepIdx] : null;
    const currentLook = current ? current.look : {};
    const openThis = () => {
        setStopped(true);
        onOpenLook(HERO_ID, currentLook);
    };
    const onStageClick = () => {
        // Mobile: tap stops the swap and opens this ape with the current look.
        if (window.matchMedia('(hover: none)').matches) openThis();
    };

    const submit = (e) => {
        e.preventDefault();
        setHeroIdError('');
        const parsed = parseTokenIdInput(value);
        if (explore) {
            // ApeFest CTA: typed ID, otherwise the ape currently shown in the hero.
            if (parsed.ok) onExplore(parsed.value, null);
            else { setStopped(true); onExplore(HERO_ID, currentLook); }
            return;
        }
        if (parsed.ok) onSubmitId(parsed.value);
        else if (parsed.reason === 'invalid_range') {
            setHeroIdError('Enter a token ID from 0 to 9999.');
        } else {
            document.getElementById('hero-token-id')?.focus();
        }
    };
    const tryRandom = () => {
        if (!mintedIds.length) return;
        const id = String(pick(mintedIds));
        setValue(id);
        onSubmitId(id);
    };
    const catLabel = { hat: 'Hat', outfit: 'Outfit', eyes: 'Eyes', hand: 'Hand', mouth: 'Mouth' };

    return (
        <section className="hero hero--try" aria-labelledby="hero-title">
            <div className="hero-copy">
                <p className="hero-eyebrow">AFA Editor</p>
                <h1 id="hero-title" className="hero-title">Dress up your Ape Facing Ape.</h1>
                <p className="hero-lede">Pick an ape, try on hats, outfits and effects.</p>
                <div className="hero-art">
                    <div className="hero-stage" ref={stageRef} onClick={onStageClick}
                        onMouseEnter={() => { hoverRef.current = true; }} onMouseLeave={() => { hoverRef.current = false; }}
                        data-apefest={apefest ? 'on' : undefined}
                        role="img" aria-label={`AFA #${HERO_ID} trying on traits`}>
                        {layers.a && <img src={layers.a} alt={`Styling preview for AFA #${HERO_ID}`} width="480" height="480" decoding="sync"
                            fetchPriority={layers.front === 'a' ? 'high' : undefined}
                            className={`hero-ape ${layers.front === 'a' ? 'is-front' : ''}`} />}
                        {layers.b && <img src={layers.b} alt={`Styling preview for AFA #${HERO_ID}`} width="480" height="480" decoding="sync"
                            fetchPriority={layers.front === 'b' ? 'high' : undefined}
                            className={`hero-ape ${layers.front === 'b' ? 'is-front' : ''}`} />}
                    </div>
                    <div className="hero-caption">
                            <span className="hero-caption-left">
                                <span className="hero-caption-name">AFA #{HERO_ID}</span>
                                {reduceMotion ? (
                                    <span className="hero-caption-trait"> · styled</span>
                                ) : (
                                    <span className="hero-caption-trait" key={stepIdx}>
                                        {' · '}<span className="hero-caption-cat">{current ? catLabel[current.cat] : 'Original'}</span>
                                        {current && <>{' · '}<span className="hero-caption-val">{assetLabel(current.cat, current.value) || current.value}</span></>}
                                    </span>
                                )}
                            </span>
                            <button type="button" className="hero-style-link" onClick={openThis}>Style this ape →</button>
                        </div>
                </div>
                <form className="hero-form" onSubmit={submit} role="search">
                    <label htmlFor="hero-token-id" className="visually-hidden">Ape ID</label>
                    <input id="hero-token-id" className="hero-input" inputMode="numeric" autoComplete="off"
                        placeholder="Ape ID, e.g. 2388" value={value}
                        onChange={(e) => { setHeroIdError(''); setValue(e.target.value.replace(/[^0-9]/g, '').slice(0, 5)); }} />
                    {explore
                        ? <button type="submit" className="hero-cta hero-cta--apefest">Explore ApeFest mode</button>
                        : <button type="submit" className="hero-cta">Open your ape</button>}
                </form>
                {heroIdError ? <p className="token-id-error" role="alert">{heroIdError}</p> : null}
                <button type="button" className="hero-random" onClick={tryRandom} disabled={!mintedIds.length}>
                    or try a random one
                </button>
                <p className="hero-secondary">
                    Not minted yet? Try it on anyway. Your Ape stays blurred until it's yours.{' '}
                    <a className="hero-mint-link" href={MINT_URL} target="_blank" rel="noopener noreferrer" onClick={() => track('mint_cta_click')}>Mint to reveal →</a>
                </p>
            </div>
        </section>
    );
}

const TRAIT_CATEGORIES = [
    ['outfit', 'Outfit'], ['mouth', 'Mouth'], ['hat', 'Hat'], ['eyes', 'Eyes'], ['hand', 'Hand'], ['extra', 'Extra'],
];

// Mobile (<768) mini preview bar: appears under the site bar once <20% of the big preview is visible.
function MiniPreviewBar({ visible, tokenId, imageUrl, previewOnly, lastTrait, onJump }) {
    const name = previewOnly ? `Ape #${tokenId}` : `AFA #${tokenId}`;
    return (
        <div className={`mini-bar ${visible ? 'is-visible' : ''}`} aria-hidden={!visible}>
            <button type="button" className="mini-bar-main" onClick={onJump} tabIndex={visible ? 0 : -1}
                aria-label={`Back to ${name} preview`}>
                <span className={`mini-bar-thumb ${previewOnly ? 'is-blurred' : ''}`}>
                    {String(imageUrl).startsWith('blob:') && <img key={imageUrl} src={imageUrl} alt={`${name} thumbnail`} width="56" height="56" />}
                </span>
                <span className="mini-bar-text">
                    <span className="mini-bar-name">{name}</span>
                    {lastTrait && <span className="mini-bar-trait">{lastTrait}</span>}
                </span>
            </button>
        </div>
    );
}

function Footer() {
    return (
        <footer className="footer">
            <nav className="footer-nav" aria-label="AFA sites">
                <a href={GRID_VIEW_URL} target="_blank" rel="noopener noreferrer">
                    Mint progress: afa-mint-progress.vercel.app
                </a>
                <a href={`${MINT_SITE_URL}/`} target="_blank" rel="noopener noreferrer">
                    Mint on apefacingapes.com
                </a>
            </nav>
        </footer>
    );
}

function MintedGalleryItem({ id, imageUrl, isFailed, isSelected, onSelect, onBecomeVisible, apefestTileUrl = null }) {
    const ref = useRef(null);

    useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    onBecomeVisible(id);
                }
            },
            { rootMargin: '300px' }
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [id, onBecomeVisible]);

    // A failed tile used to stay dark forever: the observer only fires on entering the
    // viewport, so nothing re-requested it after the cooldown. Retry while it is on screen.
    useEffect(() => {
        if (!isFailed) return undefined;
        const t = setTimeout(() => {
            const r = ref.current && ref.current.getBoundingClientRect();
            if (r && r.bottom > -300 && r.top < window.innerHeight + 300) onBecomeVisible(id);
        }, PREVIEW_RETRY_COOLDOWN_MS + 500);
        return () => clearTimeout(t);
    }, [isFailed, id, onBecomeVisible]);

    // ApeFest: small launch frame from the transparent thumbnail (worker, queued, cached).
    const [festUrl, setFestUrl] = useState(null);
    useEffect(() => {
        if (!apefestTileUrl || !imageUrl) { setFestUrl(null); return undefined; }
        let alive = true;
        renderApefestTile(apefestTileUrl).then((u) => { if (alive) setFestUrl(u); }).catch(() => {});
        return () => { alive = false; };
    }, [apefestTileUrl, imageUrl]);

    return (
        <button
            ref={ref}
            type="button"
            className={`gallery-item ${imageUrl ? 'has-image' : 'is-pending'} ${isFailed ? 'is-failed' : ''} ${isSelected ? 'is-selected' : ''} ${festUrl ? 'is-fest' : ''}`}
            onClick={() => onSelect(id)}
            aria-pressed={isSelected}
        >
            <span className="visually-hidden">Select AFA </span>
            <div className="gallery-thumb" aria-hidden={imageUrl ? undefined : true}>
                {imageUrl ? (
                    <>
                        <img src={imageUrl} alt={`AFA #${id}`} width="1000" height="1000" decoding="async" 
                            className={festUrl ? 'has-fest' : undefined} />
                        {festUrl && <img src={festUrl} alt={`ApeFest frame for AFA #${id}`} width="1000" height="1000" decoding="async" className="gallery-thumb-fest" />}
                    </>
                ) : (
                    <div className={`gallery-skeleton ${isFailed ? 'is-failed' : ''}`}>
                        {isFailed && <span className="gallery-skeleton-label">Retry…</span>}
                    </div>
                )}
            </div>
            <div className="gallery-meta">
                <span className="gallery-id">#{id}</span>
            </div>
        </button>
    );
}

function MintedGallery({
    mintedCount,
    isLoading,
    sortedIds,
    mintPreviewUrls,
    mintPreviewFailed = {},
    tokenId,
    onSelect,
    onBecomeVisible,
    sort,
    onSort,
    search,
    collapsedLimit = 12,
    apefestTileBase = null,
}) {
    const [showAll, setShowAll] = useState(false);
    const query = '';
    useEffect(() => { setShowAll(false); }, [collapsedLimit, tokenId]);
    const filteredIds = query.trim()
        ? sortedIds.filter((id) => String(id).startsWith(query.trim()))
        : sortedIds;
    const visibleIds = showAll || query.trim() ? filteredIds : filteredIds.slice(0, collapsedLimit);
    const hiddenCount = filteredIds.length - visibleIds.length;
    return (
        <section className="gallery" aria-label="Minted AFAs">
            <div className="gallery-toolbar">
                {search}
                <h2 className="gallery-heading">
                    Minted AFAs{mintedCount > 0 ? ` (${mintedCount})` : ''}
                </h2>
                {!isLoading && (
                    <label className="gallery-sort" htmlFor="mint-gallery-sort">
                        <span className="gallery-sort-label">Sort by</span>
                        <select
                            id="mint-gallery-sort"
                            className="dropdown gallery-sort-select"
                            value={sort}
                            onChange={(event) => onSort(event.target.value)}
                        >
                            <option value={MINT_GALLERY_SORT.MINT_DATE}>Mint date</option>
                            <option value={MINT_GALLERY_SORT.TOKEN_ID}>Token ID</option>
                        </select>
                    </label>
                )}
            </div>
            {isLoading ? (
                <div className="gallery-scroll" aria-busy="true">
                    <p className="visually-hidden">Loading minted AFAs</p>
                    <div className="gallery-grid gallery-grid--skeleton">
                        {Array.from({ length: 8 }, (_, index) => (
                            <div key={index} className="gallery-item gallery-item--skeleton" aria-hidden="true">
                                <div className="gallery-thumb">
                                    <div className="gallery-skeleton" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="gallery-scroll">
                    <div className="gallery-grid">
                        {visibleIds.map((id) => (
                            <MintedGalleryItem
                                key={id}
                                id={id}
                                imageUrl={mintPreviewUrls[id]}
                                isFailed={Boolean(mintPreviewFailed[id])}
                                isSelected={String(tokenId) === String(id)}
                                onSelect={onSelect}
                                onBecomeVisible={onBecomeVisible}
                                apefestTileUrl={apefestTileBase ? `${apefestTileBase}/api/get-asset?tokenId=${id}&assetType=AFA&thirdAssetType=transparent&size=256` : null}
                            />
                        ))}
                    </div>
                    {(hiddenCount > 0 || showAll) && !query.trim() && (
                        <button
                            type="button"
                            className="gallery-toggle"
                            onClick={() => setShowAll((value) => !value)}
                            aria-expanded={showAll}
                        >
                            {showAll ? 'Show fewer' : `Show all ${sortedIds.length} minted apes`}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}

// Hard timeout per API call: a stalled render no longer hangs the loader (#4381 ~50s).
const API_TIMEOUT_MS = 20000;
const RENDER_CACHE = (typeof window !== 'undefined' && window.caches)
    ? window.caches.open('afa-renders-v1').catch(() => null) : null;

function App() {
    const apiBaseCandidates = useMemo(() => Array.from(new Set([
        process.env.REACT_APP_API_URL,
        DEFAULT_API_URL
    ].filter(Boolean))), []);

    const fetchFromAnyBase = useCallback(async (pathWithQuery, parser) => {
        let lastError = null;

        const edgePicker = /^\/img\/get-asset(-preview)?(\?|$)/.test(pathWithQuery);
        const candidates = edgePicker
            ? [pathWithQuery, ...apiBaseCandidates.map((base) => `${base}${pathWithQuery.replace(/^\/img\//, '/api/')}`)]
            : apiBaseCandidates.map((base) => `${base}${pathWithQuery}`);
        for (const url of candidates) {
            try {
                // Renders are deterministic per URL; keep them in Cache Storage so repeat views/visits
                // stay instant even offline or during GAE cold starts.
                const cacheable = RENDER_CACHE && /^\/(img|api)\/get-asset(-preview)?\?/.test(pathWithQuery) && !/[?&]refresh=1(&|$)/.test(pathWithQuery);
                const cacheKeyUrl = pathWithQuery.replace(/^\/img\//, '/api/');
                if (cacheable) {
                    const hit = await RENDER_CACHE.then((c) => c && (c.match(cacheKeyUrl) || c.match(url))).catch(() => null);
                    if (hit) return await parser(hit);
                }
                const response = await fetchWithTimeout(url, API_TIMEOUT_MS);
                if (!response.ok) {
                    const err = new Error(`HTTP ${response.status}`);
                    err.status = response.status;
                    throw err;
                }
                if (cacheable) RENDER_CACHE.then((c) => c && c.put(cacheKeyUrl, response.clone())).catch(() => null);
                return await parser(response);
            } catch (err) {
                lastError = err;
                debug('API base failed, trying next', { url, pathWithQuery, err });
                // Don't retry a 403 NOT_MINTED across duplicate bases unnecessarily if same upstream.
                if (err && err.status === 403 && url === candidates[candidates.length - 1]) break;
            }
        }

        throw lastError || new Error('All API bases failed');
    }, [apiBaseCandidates]);

    const [tokenId, setTokenId] = useState('');
    const [selectNonce, setSelectNonce] = useState(0);
    const [selectedAsset, setSelectedAsset] = useState('');
    const [secondAsset, setSecondAsset] = useState('');
    const [thirdAsset, setThirdAsset] = useState('');
    const [mouthAsset, setMouthAsset] = useState('');
    const [hatAsset, setHatAsset] = useState('');
    const [clubAsset, setClubAsset] = useState('');
    const [eyesAsset, setEyesAsset] = useState('');
    const [currentImageUrl, setCurrentImageUrl] = useState(OVERVIEW_PLACEHOLDER);
    const [tokenIdError, setTokenIdError] = useState('');
    const [showLoader, setShowLoader] = useState(false); // State to control loader visibility
    const [loaderMessage, setLoaderMessage] = useState(LOADER_MESSAGES[0]);
    const [fade, setFade] = useState(false);
    const [tokenInput, setTokenInput] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [mintedTokens, setMintedTokens] = useState(new Set());
    const [mintedTokenIds, setMintedTokenIds] = useState([]);
    const [mintGallerySort, setMintGallerySort] = useState(MINT_GALLERY_SORT.MINT_DATE);
    const [mintDateRankMap, setMintDateRankMap] = useState(() => new Map());
    const [mintPreviewUrls, setMintPreviewUrls] = useState({});
    const [mintPreviewFailed, setMintPreviewFailed] = useState({});
    const [liveMintCount, setLiveMintCount] = useState(null);

    useEffect(() => {
        let cancelled = false;
        fetch(`${GRID_VIEW_URL}/api/mints`, { headers: { Accept: 'application/json' } })
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => {
                if (!cancelled && data && Number.isFinite(data.count)) setLiveMintCount(data.count);
            })
            .catch((error) => debug('Live mint count failed', error));
        return () => { cancelled = true; };
    }, []);
    const previewQueueRef = useRef([]);
    const previewActiveRef = useRef(0);
    const previewFailedAtRef = useRef({});
    const [isCheckingMint, setIsCheckingMint] = useState(false);
    // Unminted IDs: editable, but only ever rendered as a server-side blurred preview.
    const [previewOnly, setPreviewOnly] = useState(false);
    const previewOnlyRef = useRef(false);
    previewOnlyRef.current = previewOnly;
    const [syncPendingTokenId, setSyncPendingTokenId] = useState('');
    const [renderError, setRenderError] = useState('');
    const suggestionsRef = useRef(null);
    const activeRenderRequestRef = useRef(0);
    const mintPreviewLoadingRef = useRef(new Set());
    const mintPreviewUrlsRef = useRef({});
    const [selectedSuggestionIndex] = useState(-1);
    const outfitRef = useRef(null);
    const mouthRef = useRef(null);
    const hatRef = useRef(null);
    const eyesRef = useRef(null);
    const handRef = useRef(null);
    const extraRef = useRef(null);
    const [vegasButtonClicked, setVegasButtonClicked] = useState(false); // State for glamour effect
    const [shareNote, setShareNote] = useState('');
    const [shareNoteFading, setShareNoteFading] = useState(false);
    const [downloaded, setDownloaded] = useState(false);
    const [vinylToyUrl, setVinylToyUrl] = useState('');
    const [vinylToyLoading, setVinylToyLoading] = useState(false);
    const [vinylToyStage, setVinylToyStage] = useState('');
    const [vinylView, setVinylView] = useState('2d');
    const [vinylToyError, setVinylToyError] = useState('');
    const recentCreations = useRecentCreations();
    const [isDesktopLayout, setIsDesktopLayout] = useState(() => (
        typeof window !== 'undefined' && window.matchMedia
            ? window.matchMedia('(min-width: 768px)').matches
            : true
    ));
    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mq = window.matchMedia('(min-width: 768px)');
        const sync = () => setIsDesktopLayout(mq.matches);
        sync();
        if (mq.addEventListener) {
            mq.addEventListener('change', sync);
            return () => mq.removeEventListener('change', sync);
        }
        return undefined;
    }, []);

    const [cgiQuota, setCgiQuota] = useState(null);
    const [cgiCacheNote, setCgiCacheNote] = useState('');
    const [cgiComboCached, setCgiComboCached] = useState(null);
    const [cgiCachedImageUrl, setCgiCachedImageUrl] = useState('');
    const [cgiCacheCheckLoading, setCgiCacheCheckLoading] = useState(false);
    const vinylToyUrlRef = useRef('');
    const vinylLookFingerprintRef = useRef('');
    // ApeFest look: minted apes only (unminted stay server-side blurred, no sharp pixels reach the browser).
    // ApeFest mode is ON by default for every visitor and stays on across ape/ID switches.
    // Turning it off is remembered in this browser (localStorage); ?mode=apefest always turns it on.
    const [apefest, setApefest] = useState(() => {
        try {
            if (new URLSearchParams(window.location.search).get('mode') === 'apefest') return true;
            const stored = window.localStorage.getItem(APEFEST_STORE_KEY);
            return APEFEST_DEFAULT_ON ? stored !== '0' : stored === '1';
        } catch (e) { return APEFEST_DEFAULT_ON; }
    });
    useEffect(() => {
        try { window.localStorage.setItem(APEFEST_STORE_KEY, apefest ? '1' : '0'); } catch (e) { /* storage blocked */ }
    }, [apefest]);
    const apefestRef = useRef(APEFEST_ENABLED && apefest);
    const apefestSrcRef = useRef(null);
    const apefestPngRef = useRef(null); // Promise<Blob> PNG of the shown ApeFest frame (download/share)
    const fadeStartRef = useRef(0);
    const [apefestBusy, setApefestBusy] = useState(false);
    useEffect(() => { apefestRef.current = APEFEST_ENABLED && apefest; }, [apefest]);
    useEffect(() => { if (APEFEST_ENABLED) loadApefestFonts(); }, []);
    useEffect(() => { setDownloaded(false); }, [tokenId]);

    const clearVinylPreview = useCallback(() => {
        if (vinylToyUrlRef.current && vinylToyUrlRef.current.startsWith('blob:')) {
            URL.revokeObjectURL(vinylToyUrlRef.current);
        }
        vinylToyUrlRef.current = '';
        setVinylToyUrl('');
        setVinylView('2d');
        setVinylToyError('');
        vinylLookFingerprintRef.current = '';
    }, []);

    useEffect(() => {
        clearVinylPreview();
        setCgiCacheNote('');
        setCgiComboCached(null);
        setCgiCachedImageUrl('');
    }, [tokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset, clearVinylPreview]);

    useEffect(() => {
        if (!VINYL_TOY_UI_ENABLED || !tokenId) return undefined;
        const controller = new AbortController();
        setCgiCacheCheckLoading(true);
        const overlays = overlaysFromLook({
            selectedAsset,
            secondAsset,
            thirdAsset,
            mouthAsset,
            hatAsset,
            eyesAsset,
            clubAsset,
        });
        fetchRender3dCacheStatus({ apeId: tokenId, overlays, signal: controller.signal })
            .then((status) => {
                setCgiComboCached(status.cached);
                setCgiCachedImageUrl(status.cached && status.imageUrl ? status.imageUrl : '');
            })
            .catch((e) => {
                if (e.name !== 'AbortError') {
                    setCgiComboCached(false);
                    setCgiCachedImageUrl('');
                }
            })
            .finally(() => setCgiCacheCheckLoading(false));
        return () => controller.abort();
    }, [
        tokenId,
        selectedAsset,
        secondAsset,
        thirdAsset,
        mouthAsset,
        hatAsset,
        eyesAsset,
        clubAsset,
    ]);

    useEffect(() => {
        if (!VINYL_TOY_UI_ENABLED) return undefined;
        let cancelled = false;
        (async () => {
            try {
                const quota = await fetchCinemaCgiQuota();
                if (!cancelled) setCgiQuota(quota);
            } catch (e) {
                debug('Cinema CGI quota check failed', e);
            }
        })();
        return () => { cancelled = true; };
    }, [tokenId]);

    const vinylLookFingerprint = useMemo(() => buildLookFingerprint({
        tokenId,
        selectedAsset,
        secondAsset,
        thirdAsset,
        mouthAsset,
        hatAsset,
        eyesAsset,
        clubAsset,
    }), [tokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset]);

  useEffect(() => {
        if (thirdAsset === 'selfie') {
            setSecondAsset('');
            setSelectedAsset('');
        }
    }, [thirdAsset]);
    
    const authoritativeMintsRef = useRef(new Set());
    const [mintListReady, setMintListReady] = useState(false);

    // Source of truth for "is minted": afa-mint-progress.vercel.app/api/mints via the
    // same-origin /api/mints proxy (complete list, count-checked, retried).
    useEffect(() => {
        let cancelled = false;
        (async () => {
            for (let attempt = 0; attempt < 5 && !cancelled; attempt += 1) {
                try {
                    const response = await fetch('/api/mints');
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const data = await response.json();
                    if (!Array.isArray(data.minted) || data.minted.length !== data.count) throw new Error('incomplete');
                    if (cancelled) return;
                    authoritativeMintsRef.current = new Set(data.minted.map(Number));
                    setMintedTokens((prev) => new Set([...prev, ...authoritativeMintsRef.current]));
                    setMintedTokenIds((prev) => {
                        const have = new Set(prev);
                        const missing = [...authoritativeMintsRef.current].filter((id) => !have.has(id)).sort((a, b) => b - a);
                        return missing.length ? [...prev, ...missing] : prev;
                    });
                    setMintListReady(true);
                    return;
                } catch (error) {
                    debug('Mint list (afa-progress) attempt failed', { attempt, error });
                    await wait(800 * (attempt + 1));
                }
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const applyMintedIdList = useCallback((ids) => {
        const seen = new Set();
        const numericIds = [];
        for (const rawId of ids) {
            const id = parseInt(String(rawId), 10);
            if (Number.isNaN(id) || seen.has(id)) continue;
            seen.add(id);
            numericIds.push(id);
        }
        if (numericIds.length === 0) return;
        // Merge, never replace: a later, incomplete source (e.g. a partial Etherscan
        // tx scan) must not drop IDs an earlier source (backend list, afa-progress) had.
        // Mints are permanent, so a union is always correct.
        setMintedTokens((prev) => new Set([...numericIds, ...prev, ...authoritativeMintsRef.current]));
        setMintedTokenIds((prev) => {
            const extra = [...new Set([...prev, ...authoritativeMintsRef.current])]
                .filter((id) => !seen.has(id))
                .sort((a, b) => b - a);
            return extra.length ? [...numericIds, ...extra] : numericIds;
        });
    }, []);

    const verifyTokenMinted = useCallback(async (rawId) => {
        const normalized = String(rawId || '').replace(/[^0-9]/g, '').slice(0, 4);
        if (!normalized) return false;

        const numericId = parseInt(normalized, 10);
        if (!Number.isNaN(numericId) && mintedTokens.has(numericId)) {
            return true;
        }

        try {
            const data = await fetchFromAnyBase(
                `/api/is-minted?tokenId=${encodeURIComponent(normalized)}`,
                (response) => response.json()
            );
            if (Boolean(data.minted)) {
                return true;
            }
        } catch (error) {
            debug('Mint verification API failed, trying Etherscan', { tokenId: normalized, error });
        }

        try {
            return await checkTokenMintStatus(normalized);
        } catch (error) {
            logError('Mint verification failed; denying access', { tokenId: normalized, error });
            return false;
        }
    }, [fetchFromAnyBase, mintedTokens]);

    const fetchMintedTokens = useCallback(async () => {
        const loadChainMintIds = async () => {
            const transactions = await getAllTransactions();
            const rankMap = buildMintDateRankMap(transactions);
            if (rankMap.size > 0) {
                setMintDateRankMap(rankMap);
            }
            return getMintedTokenIdsNewestFirst(transactions);
        };

        let backendCount = 0;

        try {
            const backendResult = await fetchFromAnyBase(
                '/api/minted-token-ids',
                (response) => response.json()
            );
            const backendIds = Array.isArray(backendResult) ? backendResult : [];
            if (backendIds.length > 0) {
                applyMintedIdList(backendIds);
                backendCount = backendIds.length;
            }
        } catch (error) {
            debug('Backend mint list unavailable', error);
        }

        if (backendCount === 0) {
            try {
                const chainIds = await loadChainMintIds();
                if (chainIds.length > 0) {
                    applyMintedIdList(chainIds);
                }
            } catch (error) {
                debug('Etherscan mint list unavailable', error);
            }
            return;
        }

        loadChainMintIds()
            .then(async (chainIds) => {
                if (chainIds.length <= backendCount) return;

                try {
                    await fetchFromAnyBase(
                        '/api/minted-token-ids?refresh=1',
                        (response) => response.json()
                    );
                } catch (error) {
                    debug('Backend mint cache refresh failed', error);
                }

                applyMintedIdList(chainIds);
            })
            .catch((error) => {
                debug('Etherscan mint list background refresh failed', error);
            });
    }, [applyMintedIdList, fetchFromAnyBase]);

    const sortedMintGalleryIds = useMemo(() => {
        if (mintGallerySort === MINT_GALLERY_SORT.TOKEN_ID) {
            return [...mintedTokenIds].sort((a, b) => a - b);
        }
        return sortTokenIdsByMintDate(mintedTokenIds, mintDateRankMap);
    }, [mintedTokenIds, mintGallerySort, mintDateRankMap]);

    useEffect(() => {
        let cancelled = false;
        getAllTransactions()
            .then((transactions) => {
                if (cancelled) return;
                const rankMap = buildMintDateRankMap(transactions);
                if (rankMap.size > 0) setMintDateRankMap(rankMap);
            })
            .catch((error) => debug('Mint date rank load failed', error));
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        fetchMintedTokens();
    }, [fetchMintedTokens]);

    const fetchMintPreview = useCallback(async (id) => {
        const previewQuery = new URLSearchParams({
            tokenId: id,
            assetType: 'AFA',
            size: '256' // list tiles: small WebP from the server (CDN-cached via /img)
        });
        const fetchPreviewBlob = (extra = '') => fetchFromAnyBase(
            pickerTilePath('get-asset', `${previewQuery.toString()}${extra}`),
            (response) => response.blob()
        );

        for (let attempt = 0; attempt <= PREVIEW_RETRIES; attempt += 1) {
            try {
                if (attempt === 1) {
                    await fetchFromAnyBase(
                        '/api/minted-token-ids?refresh=1',
                        (response) => response.json()
                    ).catch(() => null);
                }
                const blob = await fetchPreviewBlob(attempt > 0 ? '&refresh=1' : '');
                if (!blob || blob.size === 0) throw new Error('empty preview');
                return URL.createObjectURL(blob);
            } catch (error) {
                debug('Mint preview attempt failed', { id, attempt, error });
                if (attempt < PREVIEW_RETRIES) await wait(600 * (attempt + 1));
            }
        }
        return null;
    }, [fetchFromAnyBase]);

    const pumpPreviewQueue = useCallback(() => {
        if (backgroundHeld()) return; // main preview first
        while (previewActiveRef.current < PREVIEW_CONCURRENCY && previewQueueRef.current.length > 0) {
            const id = previewQueueRef.current.shift();
            previewActiveRef.current += 1;
            fetchMintPreview(id)
                .then((url) => {
                    if (url) {
                        mintPreviewUrlsRef.current[id] = url;
                        setMintPreviewUrls((prev) => ({ ...prev, [id]: url }));
                        setMintPreviewFailed((prev) => {
                            if (!prev[id]) return prev;
                            const next = { ...prev };
                            delete next[id];
                            return next;
                        });
                    } else {
                        previewFailedAtRef.current[id] = Date.now();
                        setMintPreviewFailed((prev) => ({ ...prev, [id]: true }));
                    }
                })
                .finally(() => {
                    previewActiveRef.current -= 1;
                    mintPreviewLoadingRef.current.delete(id);
                    pumpPreviewQueue();
                });
        }
    }, [fetchMintPreview]);

    useEffect(() => onBackgroundRelease(pumpPreviewQueue), [pumpPreviewQueue]);

    const loadMintPreview = useCallback((id) => {
        if (mintPreviewUrlsRef.current[id] || mintPreviewLoadingRef.current.has(id)) return;
        const failedAt = previewFailedAtRef.current[id];
        if (failedAt && Date.now() - failedAt < PREVIEW_RETRY_COOLDOWN_MS) return;

        mintPreviewLoadingRef.current.add(id);
        previewQueueRef.current.push(id);
        pumpPreviewQueue();
    }, [pumpPreviewQueue]);

    const handleMintPreviewVisible = useCallback((id) => {
        loadMintPreview(id);
    }, [loadMintPreview]);

    useEffect(() => {
        if (mintedTokenIds.length === 0) return;
        sortedMintGalleryIds.slice(0, 12).forEach((id) => {
            loadMintPreview(id);
        });
    }, [mintedTokenIds, sortedMintGalleryIds, loadMintPreview]);

    const fetchAsset = useCallback((
        newTokenId,
        newSelectedAsset,
        newSecondAsset,
        newThirdAsset,
        newMouthAsset,
        newHatAsset,
        newEyesAsset,
        newClubAsset
    ) => {
      const requestId = ++activeRenderRequestRef.current;
      holdBackground();
      setShowLoader(true);
      setLoaderMessage(LOADER_MESSAGES[requestId % LOADER_MESSAGES.length]);
      const resolvedBaseAsset = newSelectedAsset || 'AFA';
    
        const localHat = isLocalHatAsset(newHatAsset) ? newHatAsset : '';
        const localOutfit = isLocalOutfitAsset(newSecondAsset) ? newSecondAsset : '';
        const {
            fetchAssetType,
            fetchThirdAsset,
            foregroundHand,
            foregroundExtra,
        } = resolveForegroundForLocalOverlays({
            assetType: resolvedBaseAsset,
            thirdAssetType: newThirdAsset || '',
            localHat,
            localOutfit,
        });
        const queryParams = new URLSearchParams({
            tokenId: newTokenId,
            assetType: fetchAssetType,
            secondAssetType: localOutfit ? '' : (newSecondAsset || ''),
            thirdAssetType: fetchThirdAsset || '',
            mouthAssetType: newMouthAsset || '',
            eyesAssetType: newEyesAsset || '',
            hatAssetType: localHat ? '' : (newHatAsset || ''),
            clubAssetType: newClubAsset || ''
        });
    
        // Start fade-out effect
      setFade('fade-out');
      fadeStartRef.current = Date.now();

        const isPreviewOnly = previewOnlyRef.current;
        // Unminted: the server-blurred preview gets the look on top (never a sharp image).
        const isApefest = APEFEST_ENABLED && apefestRef.current;
        // ApeFest: background off (transparent), every other asset stays; the look is applied last, client-side.
        // Unminted keeps the original background: the launch key (afa key_reply) removes it to #0b0b0c.
        if (isApefest && !isPreviewOnly) queryParams.set('thirdAssetType', 'transparent');
        const endpointName = isPreviewOnly ? 'get-asset-preview' : 'get-asset';
        const fetchAssetBlob = (forceRefresh = false) => {
            const q = new URLSearchParams(queryParams);
            if (forceRefresh && !isPreviewOnly) q.set('refresh', '1');
            return fetchFromAnyBase(
                pickerTilePath(endpointName, q.toString()),
                (response) => response.blob()
            );
        };

        const refreshMintCache = () => fetchFromAnyBase(
            '/api/minted-token-ids?refresh=1',
            (response) => response.json()
        ).catch(() => null);

        setRenderError('');

        const fetchWithBackoff = async () => {
            let lastErr = null;
            for (let attempt = 0; attempt < 3; attempt += 1) {
                try {
                    if (attempt > 0 && requestId === activeRenderRequestRef.current) {
                        setLoaderMessage(attempt === 1 ? 'Waking up image server...' : 'Retrying render...');
                    }
                    return await fetchAssetBlob(attempt > 0);
                } catch (err) {
                    lastErr = err;
                    if (requestId !== activeRenderRequestRef.current) throw err;
                    if (attempt === 0 && !isPreviewOnly) {
                        await refreshMintCache();
                    }
                    if (attempt < 2) {
                        await wait(800 * (attempt + 1));
                    }
                }
            }
            throw lastErr;
        };

        fetchWithBackoff()
        .then(async (rawBlob) => {
            if (requestId !== activeRenderRequestRef.current) return;
            let composedBase = await applyLocalOverlayPipeline(rawBlob, {
                localHat,
                localOutfit,
                foregroundHand,
                foregroundExtra,
                fetchForegroundBlob: foregroundHand || foregroundExtra
                    ? () => {
                        const fgQ = buildForegroundLayerSearchParams({
                            tokenId: newTokenId,
                            foregroundHand,
                            foregroundExtra,
                        });
                        return fetchFromAnyBase(
                            pickerTilePath(endpointName, fgQ.toString()),
                            (response) => response.blob(),
                        );
                    }
                    : null,
            });
            let blob = composedBase;
            apefestSrcRef.current = null;
            if (isApefest) {
                const img = await loadImage(URL.createObjectURL(composedBase));
                // Minted: exact launch-post render (afa's scene maths, bit-exact, in a worker).
                // Unminted (blurred preview): editor look on top of the server blur.
                const square = await renderApefestLaunch(composedBase, 'square', { unminted: isPreviewOnly, tokenId: newTokenId });
                // Show the exact pixels at once (BMP); encode the PNG for download/share afterwards.
                blob = square.apefestBmp || await canvasToBlob(square);
                apefestPngRef.current = null;
                if (square.apefestBmp) {
                    let png = null;
                    apefestPngRef.current = () => { if (!png) png = canvasToBlob(square); return png; };
                    setTimeout(() => { if (apefestPngRef.current) apefestPngRef.current(); }, 1200);
                }
                apefestSrcRef.current = { img, blob: composedBase };
                if (requestId !== activeRenderRequestRef.current) return;
            }
            setSyncPendingTokenId('');
            setRenderError('');
            const newImageUrl = URL.createObjectURL(blob);
    
            // Update the image URL after the fade-out transition (no extra wait if it already finished)
            setTimeout(() => {
                if (requestId !== activeRenderRequestRef.current) return;
                setCurrentImageUrl(newImageUrl);
                setFade('fade-in'); // Start fade-in effect
            }, Math.max(0, 500 - (Date.now() - fadeStartRef.current)));
    
            setShowLoader(false);
            releaseBackground();
        })
        .catch(async (error) => {
            releaseBackground();
            if (requestId !== activeRenderRequestRef.current) return;
            if (isPreviewOnly) {
                logError('Blurred preview failed', error);
                setRenderError('Preview image could not be loaded right now. The image server may be waking up.');
                setShowLoader(false);
                setFade('fade-in');
                return;
            }

            let chainMinted = false;
            try {
                chainMinted = await checkTokenMintStatus(String(newTokenId));
            } catch (verifyError) {
                debug('On-chain mint re-check failed', { tokenId: newTokenId, verifyError });
            }

            if (chainMinted) {
                setRenderError('');
                setSyncPendingTokenId(String(newTokenId));
                setShowLoader(false);
                setFade('fade-in');
                logError('Asset fetch failed but token is minted on-chain; backend may be out of sync', error);
                return;
            }

            logError('Error fetching asset:', error);
            setSyncPendingTokenId('');
            setRenderError('');
            previewOnlyRef.current = true;
            setPreviewOnly(true);
            setTokenId(String(newTokenId));
            setShowLoader(false);
            setFade('fade-in');
        });
    
        // Fetch background color separately
        const fetchBackgroundColor = () => fetchFromAnyBase(
            `/api/get-background-color?tokenId=${newTokenId}`,
            (response) => response.json()
        );

        // Unminted: the server answers 403 NOT_MINTED here by design; don't ask (and don't retry).
        if (isPreviewOnly) return;
        fetchBackgroundColor()
        .catch(async () => {
            await refreshMintCache();
            return fetchBackgroundColor();
        })
        .then(data => {
            if (requestId !== activeRenderRequestRef.current) return;
            const [red, green, blue] = data.background_color;
            document.documentElement.style.setProperty(
                '--preview-frame-color',
                `rgb(${red}, ${green}, ${blue})`
            );
        })
        .catch((error) => logError('Error fetching background color:', error));
    }, [fetchFromAnyBase]);

    useEffect(() => {
        if (tokenId) {
            fetchAsset(tokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset);
        }
    }, [tokenId, previewOnly, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset, fetchAsset, apefest]);
    
    
    const handleSecondAssetChange = event => {
        const newSecondAsset = event.target.value;
        setSecondAsset(newSecondAsset);
        if (newSecondAsset) trackAssetClick('outfit', newSecondAsset);
        
        if (newSecondAsset === ('singe_hoodie')) {
            setHatAsset('');   
        }
        else if (newSecondAsset === ('singe_hoodie_glow')) {
            setHatAsset('');   
        }
        else {
            debug('[handleSecondAssetChange] Selected secondAsset', newSecondAsset);
        }
    };
    
    const handleMouthAssetChange = event => {
        const newMouthAsset = event.target.value;
        setMouthAsset(newMouthAsset);
        if (newMouthAsset) trackAssetClick('mouth', newMouthAsset);
    };

    const handleEyesAssetChange = event => {
        const newEyesAsset = event.target.value;
        setEyesAsset(newEyesAsset);
        if (newEyesAsset) trackAssetClick('eyes', newEyesAsset);
    };
    const handleHatAssetChange = event => {
        const newHatAsset = event.target.value;
        setHatAsset(newHatAsset);
        if (newHatAsset) trackAssetClick('hat', newHatAsset);
    };

    const handleThirdAssetChange = event => {
        const newThirdAsset = event.target.value;
        setThirdAsset(newThirdAsset);
        if (newThirdAsset) trackAssetClick('extra', newThirdAsset);
    
        if (newThirdAsset === 'selfie') {
            setSecondAsset('');
            setSelectedAsset('');
        }
    };
    const handleAssetChange = event => {
        const next = event.target.value;
        setSelectedAsset(next);
        if (next && next !== 'AFA') trackAssetClick('hand', next);
    };

    const buildSuggestions = useCallback((value) => {
        if (!value) return [];
        const minted = Array.from(mintedTokens)
            .map(Number)
            .filter((id) => id.toString().startsWith(value))
            .sort((a, b) => a - b);
        const exact = Number(value);
        const head = exact <= 9999 ? [exact] : [];
        const mintedRest = minted.filter((id) => id !== exact);
        // Unminted IDs are only offered once the full mint list is known,
        // so nothing minted is ever mislabelled "Preview".
        const rest = [];
        if (mintListReady) {
            const mintedSet = new Set(minted);
            for (let mult = 10; mult <= 1000 && rest.length < SUGGESTION_LIMIT; mult *= 10) {
                for (let k = 0; k < mult && rest.length < SUGGESTION_LIMIT; k += 1) {
                    const id = exact * mult + k;
                    if (id <= 9999 && !mintedSet.has(id)) rest.push(id);
                }
            }
        } else if (!mintedTokens.has(exact)) {
            head.length = 0; // exact unminted match waits for the list too
        }
        return [...head, ...mintedRest, ...rest].slice(0, SUGGESTION_LIMIT);
    }, [mintedTokens, mintListReady]);

    useEffect(() => {
        if (!tokenInput) return;
        const next = buildSuggestions(tokenInput);
        setSuggestions(next);
    }, [mintListReady]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleTokenInput = (e) => {
        const value = e.target.value.replace(/[^0-9]/g, '').slice(0, 5);
        setTokenInput(value);
        setTokenIdError('');
        
        if (value) {
            const suggestions = buildSuggestions(value.slice(0, 4));
            setSuggestions(suggestions);
            setShowSuggestions(suggestions.length > 0);
        } else {
            setSuggestions([]);
            setShowSuggestions(false);
        }
    };

    const resetTraitSelections = useCallback(() => {
        setSecondAsset('');
        setThirdAsset('');
        setMouthAsset('');
        setHatAsset('');
        setClubAsset('');
        setEyesAsset('');
        setSelectedAsset('');
    }, []);

    const handleTokenSubmit = useCallback(async (rawValue) => {
        const parsed = parseTokenIdInput(rawValue ?? tokenInput);
        if (!parsed.ok) {
            if (parsed.reason === 'invalid_range') {
                setTokenIdError('Enter a token ID from 0 to 9999.');
            }
            return { ok: false };
        }
        const value = parsed.value;
        setTokenIdError('');
        setSelectNonce((n) => n + 1);

        setIsCheckingMint(true);
        setSyncPendingTokenId('');
        setTokenInput(value);
        resetTraitSelections();
        setDownloaded(false);

        const minted = await verifyTokenMinted(value);
        // Apply token + preview mode together after mint is known so the asset effect runs
        // once with the correct endpoint (get-asset vs get-asset-preview).
        previewOnlyRef.current = !minted;
        setPreviewOnly(!minted);
        setTokenId(value);
        setIsCheckingMint(false);

        if (!minted) {
            track('ape_select', 'unminted');
            setShowSuggestions(false);
            return { ok: true, minted: false };
        }

        setSyncPendingTokenId('');
        setShowSuggestions(false);
        track('ape_select', 'minted');
        return { ok: true, minted: true };
    }, [resetTraitSelections, verifyTokenMinted, tokenInput]);

    // Hero "Style this ape": open a minted ape with the hero's current look.
    const handleOpenLook = useCallback(async (id, look) => {
        const result = await handleTokenSubmit(id);
        if (!result?.ok || !look) return;
        if (look.hat) setHatAsset(look.hat);
        if (look.outfit) setSecondAsset(look.outfit);
        if (look.eyes) setEyesAsset(look.eyes);
        if (look.hand) setSelectedAsset(look.hand);
        if (look.mouth) setMouthAsset(look.mouth);
        if (look.extra) setThirdAsset(look.extra);
        if (look.club) setClubAsset(look.club);
    }, [handleTokenSubmit]);

    const handleTryXmasLook = useCallback(async (id, { hat = '', outfit = '', hand = '', extra = '' }) => {
        const result = await handleTokenSubmit(id);
        if (!result?.ok) return;
        setSelectedAsset(hand);
        setSecondAsset(outfit);
        setThirdAsset(extra);
        setMouthAsset('');
        setHatAsset(hat);
        setEyesAsset('');
        setClubAsset('');
        track('xmas_look', String(id));
    }, [handleTokenSubmit]);

    const fetchAssetBlobWithLocalOverlays = useCallback(
        (path) => fetchBlobWithLocalOverlays(path, (p) => fetchFromAnyBase(p, (r) => r.blob())),
        [fetchFromAnyBase],
    );

    const handleOpenCreation = useCallback(async (item) => {
        if (!item || item.apeId == null || item.apeId === '') return;
        await handleOpenLook(String(item.apeId), item.look || {});
    }, [handleOpenLook]);

    // Hero 'EXPLORE APEFEST MODE': open the ape with ApeFest mode on.
    const handleExplore = useCallback((id, look) => {
        track('apefest_toggle', 'on');
        apefestRef.current = APEFEST_ENABLED;
        setApefest(true);
        handleOpenLook(id, look);
    }, [handleOpenLook]);

    const handleSuggestionClick = (value) => {
        // Suggestions are derived from minted token data, so select immediately.
        handleTokenSubmit(value);
    };

    // Deep links from mint progress / share URLs, e.g. ?tokenId=482&assetType=AFA
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const urlTokenId = params.get('tokenId');
        if (!urlTokenId) return;

        const parsed = parseTokenIdInput(urlTokenId);
        if (!parsed.ok) {
            if (parsed.reason === 'invalid_range') {
                setTokenIdError('Enter a token ID from 0 to 9999.');
            }
            return;
        }

        setIsCheckingMint(true);
        setTokenInput(parsed.value);

        let cancelled = false;

        (async () => {
            const loaded = await handleTokenSubmit(parsed.value);
            if (cancelled || !loaded?.ok || !loaded.minted) return;

            const applyTraitParam = (key, setter) => {
                const raw = params.get(key);
                if (raw == null || raw === '') return;
                setter(raw === 'AFA' ? '' : raw);
            };

            applyTraitParam('assetType', setSelectedAsset);
            applyTraitParam('secondAssetType', setSecondAsset);
            applyTraitParam('thirdAssetType', setThirdAsset);
            applyTraitParam('mouthAssetType', setMouthAsset);
            applyTraitParam('hatAssetType', setHatAsset);
            applyTraitParam('eyesAssetType', setEyesAsset);
            applyTraitParam('clubAssetType', setClubAsset);
        })();

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount from URL
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (suggestionsRef.current && !suggestionsRef.current.contains(event.target)) {
                setShowSuggestions(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleReset = () => {
        // Keep the token ID and input
        // const tokenId and tokenInput stay the same
        
        // Reset all other states
        setSelectedAsset('');
        setSecondAsset('');
        setThirdAsset('');
        setMouthAsset('');
        setHatAsset('');
        setClubAsset('');
        setEyesAsset('');
        
        // Keep base hand trait unselected; renderer falls back to AFA automatically.
    };

    const handleRandomize = () => {
        if (!tokenId) return;

        // Helper function to get random item from array
        const getRandomItem = (array) => array[Math.floor(Math.random() * array.length)];

        // Helper function to get available options from a select element
        const getAvailableOptions = (selectRef) => {
            if (!selectRef.current) return [];
            return Array.from(selectRef.current.options)
                .filter(option => option.value && !option.disabled)
                .map(option => option.value);
        };

        // Get all available options for each category
        const outfitOptions = getAvailableOptions(outfitRef);
        const mouthOptions = getAvailableOptions(mouthRef);
        const hatOptions = getAvailableOptions(hatRef);
        const eyesOptions = getAvailableOptions(eyesRef);
        const handOptions = getAvailableOptions(handRef);
        const extraOptions = getAvailableOptions(extraRef);

        // Pick random extra first to check if it's selfie
        const newThirdAsset = extraOptions.length ? getRandomItem(extraOptions) : '';

        const isSelfie = newThirdAsset === 'selfie';
        const newSecondAsset = isSelfie ? '' : (outfitOptions.length ? getRandomItem(outfitOptions) : '');
        const newMouthAsset = mouthOptions.length ? getRandomItem(mouthOptions) : '';
        const newHatAsset = hatOptions.length ? getRandomItem(hatOptions) : '';
        const newEyesAsset = eyesOptions.length ? getRandomItem(eyesOptions) : '';
        const newSelectedAsset = isSelfie ? '' : (handOptions.length ? getRandomItem(handOptions) : '');

        // Update states
        setSecondAsset(newSecondAsset);
        setMouthAsset(newMouthAsset);
        setHatAsset(newHatAsset);
        setEyesAsset(newEyesAsset);
        setSelectedAsset(newSelectedAsset);
        setThirdAsset(newThirdAsset);
    };

    // Add the new handler function for the Vegas set
    const handleFrameIt = () => {
        if (!tokenId) return; // Do nothing if no token ID is selected

        const frameAsset = 'vintage_frame';

        setThirdAsset(frameAsset);

        debug('[handleFrameIt] Applying frame', {
            tokenId,
            selectedAsset,
            secondAsset,
            thirdAsset: frameAsset,
            mouthAsset,
            hatAsset,
            eyesAsset,
            clubAsset
        });

        setVegasButtonClicked(true);
        setTimeout(() => setVegasButtonClicked(false), 1000);
    };

    useEffect(() => {
        if (!tokenId) return undefined;
        const next = new URLSearchParams();
        next.set('tokenId', String(tokenId));
        const setIf = (key, value) => {
            if (value) next.set(key, value);
        };
        setIf('assetType', selectedAsset);
        setIf('secondAssetType', secondAsset);
        setIf('thirdAssetType', thirdAsset);
        setIf('mouthAssetType', mouthAsset);
        setIf('hatAssetType', hatAsset);
        setIf('eyesAssetType', eyesAsset);
        setIf('clubAssetType', clubAsset);
        const query = next.toString();
        if (window.location.search === `?${query}`) return undefined;
        window.history.replaceState(null, '', `${window.location.pathname}?${query}`);
        return undefined;
    }, [tokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset]);

    useEffect(() => {
        if (!shareNote) return undefined;
        setShareNoteFading(false);
        // Design: visible ~4s, then 200ms fade-out.
        const fadeId = window.setTimeout(() => setShareNoteFading(true), 4000);
        const timerId = window.setTimeout(() => { setShareNote(''); setShareNoteFading(false); }, 4200);
        return () => { window.clearTimeout(fadeId); window.clearTimeout(timerId); };
    }, [shareNote]);

    // Hero/first impression (no ape picked yet) stays calm: the mode only shows once an ape is loaded.
    const apefestActive = APEFEST_ENABLED && apefest && !!tokenId;

    // Extra download for X: 1600x900 (primary output stays 1000x1000).
    const handleDownloadWide = async () => {
        if (!apefestActive || !apefestSrcRef.current) return;
        track('download', 'wide');
        setApefestBusy(true);
        try {
            let wide;
            wide = await renderApefestLaunch(apefestSrcRef.current.blob, 'wide', { unminted: previewOnly, tokenId });
            drawApefestText(wide.getContext('2d'), 'wide', previewOnly ? apefestUnmintedText(tokenId) : {});
            const blob = await canvasToBlob(wide);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `afa-${tokenId}-apefest-16x9.png`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
        } finally {
            setApefestBusy(false);
        }
    };

    useEffect(() => {
        document.body.classList.toggle('apefest-body', apefestActive);
        return () => document.body.classList.remove('apefest-body');
    }, [apefestActive]);

    useEffect(() => {
        const xmasThemeOn = XMAS_2026_ENABLED && !isCheckingMint;
        document.body.classList.toggle('xmas-body', xmasThemeOn);
        return () => document.body.classList.remove('xmas-body');
    }, [tokenId, isCheckingMint]);

    const previewActionsReady = Boolean(tokenId)
        && String(currentImageUrl).startsWith('blob:')
        && !showLoader
        && (apefestActive || !previewOnly);

    const handleGenerateVinylToy = async () => {
        if (!tokenId || !previewActionsReady || vinylToyLoading) return;
        const comboCached = Boolean(cgiComboCached);
        if (!comboCached && cgiQuota && cgiQuota.remaining <= 0) return;
        track('vinyl_toy', 'generate');
        trackLookRender3d({
            hand: selectedAsset,
            secondAsset,
            extra: thirdAsset,
            mouth: mouthAsset,
            hat: hatAsset,
            eyes: eyesAsset,
            club: clubAsset,
        });
        setVinylToyError('');
        setCgiCacheNote('');
        setVinylToyLoading(true);
        setVinylToyStage('');
        try {
            if (comboCached && cgiCachedImageUrl) {
                setVinylToyStage('load');
                const cachedBlob = await blobFromCgiImageUrl(cgiCachedImageUrl);
                if (vinylToyUrlRef.current && vinylToyUrlRef.current.startsWith('blob:')) {
                    URL.revokeObjectURL(vinylToyUrlRef.current);
                }
                const nextUrl = URL.createObjectURL(cachedBlob);
                vinylToyUrlRef.current = nextUrl;
                vinylLookFingerprintRef.current = vinylLookFingerprint;
                setVinylToyUrl(nextUrl);
                setVinylView('vinyl');
                setCgiCacheNote('cached — didn\'t use a render');
                return;
            }
            setVinylToyStage('compose');
            const composedBlob = await fetchComposed2dBlob({
                tokenId,
                previewOnly,
                selectedAsset,
                secondAsset,
                thirdAsset,
                mouthAsset,
                hatAsset,
                eyesAsset,
                clubAsset,
                fetchFromAnyBase,
                pickerTilePathFn: pickerTilePath,
            });
            let sourceBlob = composedBlob;
            if (apefestActive) {
                const square = await renderApefestLaunch(composedBlob, 'square', {
                    unminted: previewOnly,
                    tokenId,
                });
                sourceBlob = await canvasToBlob(square);
            }
            const overlays = overlaysFromLook({
                selectedAsset,
                secondAsset,
                thirdAsset,
                mouthAsset,
                hatAsset,
                eyesAsset,
                clubAsset,
            });
            setVinylToyStage('render');
            const { blob, cached, cacheNote, quota } = await requestVinylToyTransform(sourceBlob, {
                apeId: tokenId,
                overlays,
            });
            if (quota) setCgiQuota(quota);
            if (cached) setCgiComboCached(true);
            if (cached && cacheNote) setCgiCacheNote(cacheNote);
            if (vinylToyUrlRef.current && vinylToyUrlRef.current.startsWith('blob:')) {
                URL.revokeObjectURL(vinylToyUrlRef.current);
            }
            const nextUrl = URL.createObjectURL(blob);
            vinylToyUrlRef.current = nextUrl;
            vinylLookFingerprintRef.current = vinylLookFingerprint;
            setVinylToyUrl(nextUrl);
            setVinylView('vinyl');
        } catch (error) {
            logError('Cinema CGI generation failed', error);
            let message = error && error.message
                ? error.message
                : 'Cinema CGI generation failed. Please try again.';
            if (error && error.quota) setCgiQuota(error.quota);
            if (error && error.code === 'rate_limited' && error.retryAfterMinutes) {
                message = `${message} (${error.retryAfterMinutes} min)`;
            } else if (error && (error.resetAt || error.dailyLimitResetsAt)) {
                message = `${message} Next reset: ${error.resetAt || error.dailyLimitResetsAt}.`;
            }
            setVinylToyError(message);
        } finally {
            setVinylToyLoading(false);
            setVinylToyStage('');
        }
    };

    const handleDownload = async () => {
        if ((previewOnly && !apefestActive) || !currentImageUrl.startsWith('blob:')) return;
        const usingVinyl = VINYL_TOY_UI_ENABLED && vinylView === 'vinyl' && vinylToyUrl;
        track('download', usingVinyl ? 'vinyl' : 'square');
        const link = document.createElement('a');
        let href = usingVinyl ? vinylToyUrl : currentImageUrl;
        if (!usingVinyl && apefestActive && apefestPngRef.current) {
            href = URL.createObjectURL(await apefestPngRef.current());
            setTimeout(() => URL.revokeObjectURL(href), 4000);
        }
        link.href = href;
        if (usingVinyl) {
            link.download = `afa-${tokenId}-cinema-cgi.png`;
        } else {
            link.download = apefestActive ? `afa-${tokenId}-apefest.png` : `afa-${tokenId}.png`;
        }
        document.body.appendChild(link);
        link.click();
        link.remove();
        setDownloaded(true);
    };

    // Unminted IDs: thumbnails come from the server already blurred
    // (/api/get-asset-preview), so no sharp ape or asset layer reaches the client.
    const stripTokenId = tokenId;
    const stripEndpoint = previewOnly ? 'get-asset-preview' : 'get-asset';

    const shareText = useMemo(() => (apefestActive ? buildApefestShareText(tokenId, !previewOnly) : buildShareText({
        tokenId,
        traits: {
            outfit: secondAsset,
            hand: selectedAsset,
            extra: thirdAsset,
            mouth: mouthAsset,
            hat: hatAsset,
            eyes: eyesAsset,
        },
        framed: vegasButtonClicked,
        minted: !previewOnly,
    })), [apefestActive, tokenId, secondAsset, selectedAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, vegasButtonClicked, previewOnly]);
    const xShareUrl = useMemo(() => buildXIntentUrl(shareText), [shareText]);

    // Share = text + image, no URL (Phillipp). iOS share targets (incl. X) often drop
    // `text` when `files` is present, so the text is ALWAYS copied to the clipboard first
    // (inside the user gesture) and a paste hint is shown.
    const copyShareText = async () => {
        try { await navigator.clipboard.writeText(shareText); return true; } catch (e) { return false; }
    };
    const shareImageWithText = async () => {
        const copied = await copyShareText();
        if (navigator.share && typeof navigator.canShare === 'function' && String(currentImageUrl).startsWith('blob:')) {
            const blob = apefestActive && apefestPngRef.current ? await apefestPngRef.current() : await fetch(currentImageUrl).then((r) => r.blob());
            const file = new File([blob], `afa-${tokenId}.png`, { type: blob.type || 'image/png' });
            if (navigator.canShare({ files: [file], text: shareText })) {
                if (copied) setShareNote('Text copied, paste it into your post');
                await navigator.share({ files: [file], text: shareText });
                return true;
            }
        }
        if (navigator.share) {
            await navigator.share({ text: shareText });
            return true;
        }
        return false;
    };

    const handleShareOnX = async (event) => {
        track('share', 'x');
        const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (!isTouch || !navigator.share) return; // desktop: plain X intent link (text only)
        event.preventDefault();
        try {
            if (!(await shareImageWithText())) window.open(xShareUrl, '_blank', 'noopener,noreferrer');
        } catch (error) {
            if (error && error.name === 'AbortError') return;
            window.open(xShareUrl, '_blank', 'noopener,noreferrer');
        }
    };

    const handleShare = async () => {
        track('share', 'link');
        try {
            if (await shareImageWithText()) return;
            if (await copyShareText()) setShareNote('Text copied, paste it into your post');
            window.open(xShareUrl, '_blank', 'noopener,noreferrer');
        } catch (error) {
            if (error && error.name === 'AbortError') return;
            debug('Share failed', error);
            if (await copyShareText()) setShareNote('Text copied, paste it into your post');
        }
    };



  // Phillipp: selecting an ID (autofill, gallery tile, hero input) brings the studio
  // cleanly below the sticky site bar so both preview and quick actions stay unclipped.
  useEffect(() => {
    if (!tokenId) return;
    const raf = window.requestAnimationFrame(() => {
      const target = document.querySelector('.studio--editing') || document.querySelector('.studio-preview');
      if (!target) return;
      const bar = document.querySelector('.site-bar');
      const offset = (bar ? bar.getBoundingClientRect().height : 0) + 16;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tokenId, selectNonce]);

  // Caption under the main preview: all currently selected assets (empty = Original).
  const selectedTraits = useMemo(() => {
    const now = { outfit: secondAsset, mouth: mouthAsset, hat: hatAsset, eyes: eyesAsset, hand: selectedAsset, extra: thirdAsset };
    return TRAIT_CATEGORIES.filter(([key]) => now[key]).map(([key, title]) => [key, title, now[key]]);
  }, [secondAsset, mouthAsset, hatAsset, eyesAsset, selectedAsset, thirdAsset]);

  // Mobile: assets max 2 lines; overflow collapses into "+N" (Design #22).
  const captionTraitsRef = useRef(null);
  const [captionHidden, setCaptionHidden] = useState(0);
  useEffect(() => { setCaptionHidden(0); }, [selectedTraits]);
  useLayoutEffect(() => {
    const el = captionTraitsRef.current;
    if (!el || !window.matchMedia('(max-width: 767px)').matches) return;
    const items = [...el.children];
    if (!items.length) return;
    const tops = [];
    items.filter((n) => !n.hidden).forEach((n) => {
      const t = n.getBoundingClientRect().top;
      if (!tops.some((x) => Math.abs(x - t) < 8)) tops.push(t);
    });
    if (tops.length > 2 && captionHidden < selectedTraits.length) setCaptionHidden((n) => n + 1);
  }, [captionHidden, selectedTraits, tokenId, previewOnly]);
  useEffect(() => {
    const onResize = () => setCaptionHidden(0);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Last changed trait for the mini bar ("Hat · Party Hat").
  const [lastTrait, setLastTrait] = useState('');
  const prevTraitsRef = useRef(null);
  useEffect(() => {
    const now = { outfit: secondAsset, mouth: mouthAsset, hat: hatAsset, eyes: eyesAsset, hand: selectedAsset, extra: thirdAsset };
    const prev = prevTraitsRef.current;
    prevTraitsRef.current = now;
    if (!prev) return;
    const changed = TRAIT_CATEGORIES.find(([key]) => prev[key] !== now[key]);
    if (!changed) return;
    const [key, title] = changed;
    const v = now[key];
    setLastTrait(v ? `${title} · ${assetLabel(key, v) || v}` : `${title} · None`);
  }, [secondAsset, mouthAsset, hatAsset, eyesAsset, selectedAsset, thirdAsset]);
  useEffect(() => { setLastTrait(''); }, [tokenId]);

  // Expose the sticky header height to CSS (sticky preview top, scroll-margin).
  useEffect(() => {
    const bar = document.querySelector('.site-bar');
    if (!bar) return undefined;
    const apply = () => document.documentElement.style.setProperty('--site-bar-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    if (ro) ro.observe(bar);
    window.addEventListener('resize', apply);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', apply); };
  }, []);

  const [miniVisible, setMiniVisible] = useState(false);
  useEffect(() => {
    if (!tokenId || typeof IntersectionObserver === 'undefined') { setMiniVisible(false); return undefined; }
    const target = document.getElementById('asset-display');
    if (!target) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    let ratio = 1;
    // ApeFest: the claim sits at the top of the image, so the mini bar takes over as soon as
    // the image top slides under the site bar (never a cropped claim); otherwise the <20% rule.
    const claimHidden = () => {
        if (!apefestActive) return false;
        const bar = document.querySelector('.site-bar');
        const barBottom = bar ? bar.getBoundingClientRect().bottom : 0;
        const r = target.getBoundingClientRect();
        return r.top < barBottom - 1 && r.bottom > barBottom;
    };
    const update = () => setMiniVisible(mq.matches && (ratio < 0.2 || claimHidden()));
    const io = new IntersectionObserver(([entry]) => { ratio = entry.intersectionRatio; update(); },
      { threshold: [0, 0.2, 0.5, 1] });
    io.observe(target);
    mq.addEventListener('change', update);
    window.addEventListener('scroll', update, { passive: true });
    return () => { io.disconnect(); mq.removeEventListener('change', update); window.removeEventListener('scroll', update); };
  }, [tokenId, apefestActive]);

  const scrollToPreview = useCallback(() => {
    const target = document.querySelector('.studio-preview');
    if (!target) return;
    const bar = document.querySelector('.site-bar');
    const offset = (bar ? bar.getBoundingClientRect().height : 0) + 12;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  }, []);

  const vinylToyStale = Boolean(vinylToyUrl) && vinylLookFingerprintRef.current !== vinylLookFingerprint;
  const showingVinylToy = VINYL_TOY_UI_ENABLED && vinylView === 'vinyl' && vinylToyUrl && !vinylToyStale;
  const displayImageUrl = showingVinylToy ? vinylToyUrl : currentImageUrl;
  const vinylToyLoadingUi = VINYL_TOY_UI_ENABLED && vinylToyLoading;
  const cgiComboCachedKnown = cgiComboCached === true;
  const cgiQuotaExhausted = Boolean(cgiQuota && cgiQuota.remaining <= 0 && !cgiComboCachedKnown);
  const cgiCacheCheckPending = cgiCacheCheckLoading && cgiComboCached === null;
  const cgiHeroPrimaryLabel = formatCgiHeroPrimaryLabel({
    cached: cgiComboCachedKnown,
    loading: cgiCacheCheckPending,
    generating: vinylToyLoading,
    stage: vinylToyStage,
  });
  const cgiHeroBadge = formatCgiHeroBadge({
    cached: cgiComboCachedKnown,
    quota: cgiQuota,
    loading: cgiCacheCheckPending,
    generating: vinylToyLoading,
  });
  const cgiHeroMetaLine = formatCgiHeroMetaLine({
    cached: cgiComboCachedKnown,
    quota: cgiQuota,
    cacheCheckDone: cgiComboCached !== null && !cgiCacheCheckLoading,
    cacheNote: cgiCacheNote,
  });

  const traitEditorEnabled = Boolean(tokenId) && !previewOnly && !isCheckingMint;
  const showUnmintedMintFocus = Boolean(tokenId) && previewOnly && !isCheckingMint;
  const appClassName = `App ${vegasButtonClicked ? 'vegas-glamour' : ''} ${tokenId ? 'has-token' : ''} ${apefestActive ? 'apefest-mode' : ''} ${previewOnly ? 'is-unminted' : ''} ${showUnmintedMintFocus ? 'is-unminted-focus' : ''}`;

  return (
    // Apply glamour class conditionally
    <div className={appClassName} style={apefestActive ? { '--crt': APEFEST_CRT, '--scan': APEFEST_PAGE_SCAN, '--jump': APEFEST_JUMP } : undefined}>
      {apefestActive && (
        // Tile duotone, dark like the main preview: coloured backgrounds land ~#2a0608-#4a0a0e,
        // only the brightest outlines/highlights reach #e1141e-#ff5a4f. Shadows #0b0b0c.
        // Picker variant adds ~15% luminance contrast so outlines/patterns stay readable.
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
          <filter id="apefest-duo" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.043 0.07 0.1 0.13 0.16 0.19 0.22 0.25 0.29 0.45 0.95" />
              <feFuncG type="table" tableValues="0.043 0.028 0.024 0.024 0.026 0.03 0.034 0.038 0.044 0.06 0.33" />
              <feFuncB type="table" tableValues="0.047 0.032 0.03 0.032 0.036 0.04 0.044 0.05 0.056 0.08 0.29" />
            </feComponentTransfer>
          </filter>
          <filter id="apefest-duo-pick" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.15" intercept="-0.075" />
              <feFuncG type="linear" slope="1.15" intercept="-0.075" />
              <feFuncB type="linear" slope="1.15" intercept="-0.075" />
            </feComponentTransfer>
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.043 0.07 0.1 0.13 0.16 0.19 0.22 0.25 0.29 0.45 0.95" />
              <feFuncG type="table" tableValues="0.043 0.028 0.024 0.024 0.026 0.03 0.034 0.038 0.044 0.06 0.33" />
              <feFuncB type="table" tableValues="0.047 0.032 0.03 0.032 0.036 0.04 0.044 0.05 0.056 0.08 0.29" />
            </feComponentTransfer>
          </filter>
          <filter id="apefest-duo-asset" colorInterpolationFilters="sRGB">
            {/* Asset picker: brighter mids (~+25%) + stronger local contrast so patterns and the Eyes variants separate; still dark red. */}
            <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.35" intercept="-0.17" />
              <feFuncG type="linear" slope="1.35" intercept="-0.17" />
              <feFuncB type="linear" slope="1.35" intercept="-0.17" />
            </feComponentTransfer>
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.043 0.1 0.16 0.23 0.3 0.37 0.45 0.55 0.7 0.88 1" />
              <feFuncG type="table" tableValues="0.043 0.03 0.028 0.03 0.034 0.04 0.048 0.058 0.075 0.1 0.33" />
              <feFuncB type="table" tableValues="0.047 0.034 0.032 0.035 0.04 0.045 0.054 0.064 0.085 0.12 0.29" />
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      {apefestActive && previewOnly && (
        // Unminted picker tiles (server-blurred assets): own brighter curve so they read as soft red glowing shapes.
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
          <filter id="apefest-duo-blur" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.05 0.14 0.24 0.34 0.43 0.52 0.6 0.68 0.76" />
              <feFuncG type="table" tableValues="0.045 0.035 0.035 0.04 0.045 0.05 0.06 0.075 0.12" />
              <feFuncB type="table" tableValues="0.05 0.04 0.04 0.045 0.05 0.055 0.065 0.08 0.11" />
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      {apefestActive && (
        // Page CRT layer (same APEFEST_CRT as the baked image). Sits below the preview column
        // and the mini bar, so the image's own scanlines are never overlaid (no moiré, no double lines).
        <div className="apefest-overlay" aria-hidden="true">
          <span className="apefest-glitch apefest-glitch--1" />
          <span className="apefest-glitch apefest-glitch--2" />
          <span className="apefest-glitch apefest-glitch--3" />
        </div>
      )}
      <a className="skip-link" href="#editor-controls">Skip to editor</a>
      <SiteBar active="editor" variant="unified" xmasEdition={XMAS_2026_ENABLED && !isCheckingMint} />
      {XMAS_2026_ENABLED && !isCheckingMint && <Snowfall />}
      {!tokenId && !isCheckingMint && (
        XMAS_2026_ENABLED ? (
          <XmasHero
            mintedIds={mintedTokenIds}
            onSubmitId={handleTokenSubmit}
            onTryXmasLook={handleTryXmasLook}
          />
        ) : (
          <Hero
            mintedIds={mintedTokenIds}
            onSubmitId={handleTokenSubmit}
            onOpenLook={handleOpenLook}
            apefest={APEFEST_DEFAULT_ON && apefest}
            explore={APEFEST_DEFAULT_ON}
            onExplore={handleExplore}
          />
        )
      )}
      {tokenId && (
        <MiniPreviewBar
          visible={miniVisible}
          tokenId={tokenId}
          imageUrl={currentImageUrl}
          previewOnly={previewOnly}
          lastTrait={lastTrait}
          onJump={scrollToPreview}
        />
      )}
      <main className={`studio ${tokenId || isCheckingMint ? 'studio--editing' : 'studio--picking'}${XMAS_2026_ENABLED && !isCheckingMint ? ' studio--xmas' : ''}`}>
        <section className={`studio-preview ${tokenId ? 'has-token' : ''}`} aria-label="Preview">
          <div className="preview-card">
            <div id="asset-display" className={`${fade || ''} ${showLoader || vinylToyLoadingUi ? 'is-loading' : ''}`}>
              {displayImageUrl === OVERVIEW_PLACEHOLDER ? (
                <OverviewLoopVideo />
              ) : (
                <img
                  src={displayImageUrl}
                  alt={tokenId ? (previewOnly ? `Blurred preview of Ape #${tokenId}` : (showingVinylToy ? `AFA #${tokenId} Cinema CGI` : `AFA #${tokenId} preview`)) : 'Ape preview'}
                  width="1200"
                  height="1200"
                  fetchPriority="high"
                />
              )}
              {apefestActive && previewOnly && !showLoader && (
                // 390: the baked 13px note is ~5px on screen, so a readable page overlay sits on top (>=11px, 60%).
                <span className="apefest-note-overlay" aria-hidden="true">NOT YET MINTED</span>
              )}
              {(showLoader || vinylToyLoadingUi) && (
                <div className="loader" role="status" aria-live="polite">
                  <div className="loader-progress" aria-hidden="true">
                    <span />
                  </div>
                  <span>{
                    vinylToyLoadingUi
                      ? (vinylToyStage === 'compose'
                        ? 'Composing preview…'
                        : vinylToyStage === 'load'
                          ? 'Loading cached 3D…'
                          : 'Rendering Cinema CGI…')
                      : loaderMessage
                  }</span>
                </div>
              )}
            </div>
          </div>

          {tokenId && !previewOnly && (
            <div className="hero-caption preview-caption" aria-live="polite">
              <span className="hero-caption-name">AFA #{tokenId}</span>
              <div className="preview-caption-traits" ref={captionTraitsRef}>
                {selectedTraits.length === 0 ? (
                  <span className="preview-caption-item"><span className="hero-caption-val">Original</span></span>
                ) : selectedTraits.map(([key, title, v], i) => (
                  <span className="preview-caption-item" key={`${key}-${v}`} hidden={captionHidden > 0 && i >= selectedTraits.length - captionHidden}>
                    <span className="hero-caption-cat">{title}</span>{' '}<span className="hero-caption-val">{assetLabel(key, v) || v}</span>
                  </span>
                ))}
                {captionHidden > 0 && <span className="preview-caption-item preview-caption-more">+{captionHidden}</span>}
              </div>
            </div>
          )}
          {tokenId && isCheckingMint && (
            <p className="mint-status-check" role="status" aria-live="polite">Checking mint status…</p>
          )}
          {tokenId && !previewOnly && VINYL_TOY_UI_ENABLED && (
            <div className="preview-cgi-hero">
              <FurButton
                className={`preview-vinyl-toy preview-vinyl-toy--hero fur-btn${cgiComboCachedKnown ? ' is-cached-free' : ''}${cgiQuotaExhausted ? ' is-quota-exhausted' : ''}${vinylToyLoading ? ' is-generating' : ''}${cgiCacheCheckPending ? ' is-cache-check' : ''}`}
                onClick={handleGenerateVinylToy}
                disabled={!previewActionsReady || vinylToyLoading || cgiQuotaExhausted}
                ariaBusy={vinylToyLoading || cgiCacheCheckPending || undefined}
                ariaLabel={`${cgiHeroPrimaryLabel}${!cgiComboCachedKnown && cgiHeroBadge ? ` — ${cgiHeroBadge}` : ''}`}
                title={cgiComboCachedKnown
                  ? 'Load the saved Cinema CGI for this exact combo (free)'
                  : (cgiQuotaExhausted
                    ? 'No free renders left today for new combos (midnight UTC)'
                    : 'Feature-film CGI portrait (v7.2)')}
                label={cgiHeroPrimaryLabel}
                badge={cgiComboCachedKnown ? null : cgiHeroBadge}
                furSourceUrl={cgiComboCachedKnown ? cgiCachedImageUrl : ''}
                previewSourceUrl={String(currentImageUrl || '')}
                isCached={cgiComboCachedKnown}
                isGenerating={vinylToyLoading}
                isCacheCheck={cgiCacheCheckPending}
                isMuted={cgiQuotaExhausted || !previewActionsReady}
              />
              {cgiHeroMetaLine && (
                <p className="preview-cgi-hero-meta" aria-live="polite">{cgiHeroMetaLine}</p>
              )}
              {vinylToyError && (
                <p className="vinyl-toy-error vinyl-toy-error--hero" role="alert">{vinylToyError}</p>
              )}
            </div>
          )}
          {tokenId && !previewOnly && (
            <div className={`preview-actions${VINYL_TOY_UI_ENABLED ? ' preview-actions--vinyl-enabled' : ''}`}>
              {VINYL_TOY_UI_ENABLED && vinylToyUrl && !vinylToyStale && (
                <div className="preview-view-toggle" role="group" aria-label="Preview mode">
                  <button
                    type="button"
                    className={vinylView === '2d' ? 'is-active' : ''}
                    onClick={() => { setVinylView('2d'); track('vinyl_toy', 'view_2d'); }}
                    disabled={vinylToyLoading}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    className={vinylView === 'vinyl' ? 'is-active' : ''}
                    onClick={() => { setVinylView('vinyl'); track('vinyl_toy', 'view_vinyl'); }}
                    disabled={vinylToyLoading}
                  >
                    3D CGI
                  </button>
                </div>
              )}
              <button
                type="button"
                className="preview-download"
                onClick={handleDownload}
                disabled={!previewActionsReady || vinylToyLoadingUi}
              >
                {showingVinylToy
                  ? 'Download Cinema CGI'
                  : (apefestActive ? 'Download 1:1' : 'Download PNG')}
              </button>
              {apefestActive && (
                <button
                  type="button"
                  className="preview-download preview-download--wide"
                  onClick={handleDownloadWide}
                  disabled={apefestBusy || !String(currentImageUrl).startsWith('blob:')}
                  title="1600×900 for X"
                >
                  16:9 for X
                </button>
              )}
              <div className="share-wrap">
              {downloaded ? (
                <a
                  className="preview-share preview-share--x"
                  href={xShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleShareOnX}
                >
                  Share on X
                </a>
              ) : (
                <button type="button" className="preview-share" onClick={handleShare}>
                  Share
                </button>
              )}
              {shareNote && (
                <p className={`share-hint${shareNoteFading ? ' is-fading' : ''}`} role="status">
                  <svg className="share-hint-icon" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="#f5c542" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {shareNote}
                </p>
              )}
              </div>
            </div>
          )}

          {renderError && (
            <div className="claim-prompt" role="alert">
              <p className="claim-prompt-title">Preview temporarily unavailable</p>
              <p className="claim-prompt-copy">{renderError}</p>
              <button
                type="button"
                className="claim-prompt-cta"
                onClick={() => fetchAsset(tokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset)}
              >
                Try again
              </button>
            </div>
          )}

          {syncPendingTokenId && (
            <div className="claim-prompt" role="alert">
              <p className="claim-prompt-title">
                AFA #{syncPendingTokenId} is minted, but the image server is still syncing
              </p>
              <p className="claim-prompt-copy">
                We confirmed your mint on-chain, and the image server is catching up. Give it a moment and retry below.
              </p>
              <button
                type="button"
                className="claim-prompt-cta"
                onClick={() => fetchAsset(syncPendingTokenId, selectedAsset, secondAsset, thirdAsset, mouthAsset, hatAsset, eyesAsset, clubAsset)}
              >
                Try again
              </button>
            </div>
          )}

          {isDesktopLayout && (
            <RecentCreations
              data={recentCreations}
              variant="sidebar"
              onOpenCreation={handleOpenCreation}
            />
          )}

        </section>
        <section id="editor-controls" className="studio-controls" aria-label="Editor controls">
          {showUnmintedMintFocus && (
            <UnmintedMintCTA tokenId={tokenId} variant="panel" />
          )}
          {tokenId && isCheckingMint && (
            <p className="mint-status-check mint-status-check--panel" role="status">Checking mint status…</p>
          )}
          {traitEditorEnabled && (
            <div className="action-dock" aria-label="Quick actions">
              <div className="button-container">
                <button
                  type="button"
                  onClick={handleReset}
                  className="action-button reset-button"
                  title="Clears every trait. Keeps this ape."
                  data-tooltip="Clears every trait. Keeps this ape."
                >
                  Reset traits
                </button>
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="action-button random-button"
                  title="Randomizes outfit, mouth, hat, eyes, hand, and extra."
                  data-tooltip="Randomizes outfit, mouth, hat, eyes, hand, and extra."
                >
                  Randomize
                </button>
                {APEFEST_ENABLED ? (
                  <button
                    type="button"
                    onClick={() => {
                      const next = apefestActive ? 'off' : 'on';
                      track('apefest_toggle', next);
                      trackAssetClick('apefest', next);
                      setApefest((v) => !v);
                    }}
                    className={`action-button apefest-button ${apefestActive ? 'is-on' : ''}`}
                    aria-pressed={apefestActive}
                    title="Red CRT look for ApeFest. Your traits stay on."
                    data-tooltip="Red CRT look for ApeFest. Your traits stay on."
                  >
                    ApeFest{apefestActive && <span className="apefest-dot" aria-hidden="true" />}
                  </button>
                ) : (
                <button
                  type="button"
                  onClick={handleFrameIt}
                  className="action-button vegas-button"
                  title="Adds the vintage frame."
                  data-tooltip="Adds the vintage frame."
                >
                  Add frame
                </button>
                )}
              </div>
            </div>
          )}

          <details className={`panel-group token-panel ${!tokenId ? 'token-panel--prominent' : ''}`} open>
            <summary className="panel-summary">{tokenId ? 'Token' : 'Enter Token ID'}</summary>
            <div className="panel-body">
              <p className="token-help-text">Type an ID or pick one below.</p>
              <MintedGallery
                mintedCount={liveMintCount ?? mintedTokens.size}
                isLoading={mintedTokenIds.length === 0}
                sortedIds={sortedMintGalleryIds}
                mintPreviewUrls={mintPreviewUrls}
                mintPreviewFailed={mintPreviewFailed}
                collapsedLimit={tokenId ? 8 : 12}
                apefestTileBase={apefestActive ? apiBaseCandidates[0] : null}
                tokenId={tokenId}
                onSelect={handleTokenSubmit}
                onBecomeVisible={handleMintPreviewVisible}
                sort={mintGallerySort}
                onSort={setMintGallerySort}
                search={(
                  <div className="token-search">
                    <label className="token-search-label" htmlFor="afa-token-id">Token ID</label>
                    <div className="token-input-container">
                      <div className="token-input-row">
                        <svg className="token-search-icon" viewBox="0 0 24 24" aria-hidden="true">
                          <circle cx="11" cy="11" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.75" />
                          <path d="M16 16.5 20 20.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                        </svg>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          spellCheck={false}
                          value={tokenInput}
                          onChange={handleTokenInput}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              handleTokenSubmit(tokenInput);
                            }
                          }}
                          id="afa-token-id"
                          size={6}
                          placeholder="0–9999"
                          className={`token-input ${isCheckingMint ? 'checking' : ''}`}
                          disabled={isCheckingMint}
                          aria-busy={isCheckingMint}
                        />
                        <button
                          type="button"
                          className="token-go"
                          onClick={() => handleTokenSubmit(tokenInput)}
                          disabled={isCheckingMint || !String(tokenInput || '').trim()}
                          aria-label="Go"
                        >
                          Go
                        </button>
                      </div>
                      {tokenIdError ? (
                        <p className="token-id-error" role="alert">{tokenIdError}</p>
                      ) : null}
                      {showSuggestions && (
                        <div className="suggestions-container" ref={suggestionsRef} aria-label="Matching token IDs">
                          {suggestions.map((suggestion, index) => (
                            <button
                              type="button"
                              key={suggestion}
                              className={`suggestion-item ${index === selectedSuggestionIndex ? 'selected' : ''}`}
                              onClick={() => handleSuggestionClick(suggestion)}
                            >
                              <span>{suggestion}</span>
                              {(mintedTokens.has(suggestion) || mintedTokens.has(String(suggestion))) ? (
                                <span className="suggestion-tag">Minted</span>
                              ) : mintListReady ? (
                                <span className="suggestion-tag suggestion-tag--preview">Preview</span>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              />
            </div>
          </details>

          {traitEditorEnabled && XMAS_2026_ENABLED && tokenId && (
            <XmasDropBar
              hatAsset={hatAsset}
              secondAsset={secondAsset}
              handAsset={selectedAsset}
              extraAsset={thirdAsset}
              disabled={!tokenId || isCheckingMint || thirdAsset === 'selfie'}
              onToggleCap={() => setHatAsset(hatAsset === LOCAL_OVERLAY_IDS.HAT ? '' : LOCAL_OVERLAY_IDS.HAT)}
              onToggleJacket={() => setSecondAsset(secondAsset === LOCAL_OVERLAY_IDS.OUTFIT ? '' : LOCAL_OVERLAY_IDS.OUTFIT)}
              onToggleCandle={() => setSelectedAsset(selectedAsset === 'candle' ? '' : 'candle')}
              onToggleSnow={() => setThirdAsset(thirdAsset === 'snow' ? '' : 'snow')}
              onFullSet={() => {
                const allOn = hatAsset === LOCAL_OVERLAY_IDS.HAT
                  && secondAsset === LOCAL_OVERLAY_IDS.OUTFIT
                  && selectedAsset === 'candle'
                  && thirdAsset === 'snow';
                if (allOn) {
                  setHatAsset('');
                  setSecondAsset('');
                  setSelectedAsset('');
                  setThirdAsset('');
                } else {
                  setHatAsset(LOCAL_OVERLAY_IDS.HAT);
                  setSecondAsset(LOCAL_OVERLAY_IDS.OUTFIT);
                  setSelectedAsset('candle');
                  setThirdAsset('snow');
                }
              }}
            />
          )}
          {traitEditorEnabled && (
            <>
              <details className="panel-group" open>
                <summary className="panel-summary">Style</summary>
                <div className="panel-body">
                  <div className="dropdown-container">
                    <div className="dropdown-section">
                        <label className="dropdown-header" htmlFor="outfit-select">Outfit</label>
                        <div className="dropdown-with-arrows">
                            <select 
                                id="outfit-select" 
                                ref={outfitRef} 
                                value={secondAsset} 
                                onChange={handleSecondAssetChange} 
                                className="dropdown" 
                                disabled={thirdAsset === 'selfie' || clubAsset}
                            >
                                <option value="">Select</option>
                                <option value="xmas_jacket">Xmas Jacket</option>
                                <option value="apefest_merch_2025">Apefest Merch 2025</option>
                                <option value="vegas">Vegas BAYC</option>
                                <option value="german_ape_club_clothes">German Ape Club</option>
                                <option value="mindfully_bored_hoodie">Mindfully Bored Hoodie</option>
                                <option value="ape_solar_hoodie_black">Ape Solar Hoodie Black</option>
                                <option value="ape_solar_hoodie_blue">Ape Solar Hoodie Blue</option>
                                <option value="apefest_merch">Apefest Merch</option>
                                <option value="tt_hoodie">Top Trader Hoodie</option>
                                <option value="bimmer_jacket">Bimmer Jacket</option>
                                <option value="apechain_hoodie_black">Apechain Hoodie Black</option>
                                <option value="apechain_hoodie_orange">Apechain Hoodie Orange</option>
                                <option value="apechain_hoodie_blue">Apechain Hoodie Blue</option>
                                <option value="apefest_jacket">Apefest Jacket</option>
                                <option value="cheetah_hoodie">Cheetah Hoodie</option>
                                <option value="naked">No Clothes</option>
                                <option value="french_stripes">French Stripes</option>
                                <option value="cats_shirt">Cool Cats Shirt</option>
                                <option value="singe_hoodie">Singe Hoodie</option>
                                <option value="singe_hoodie_glow">Singe Hoodie Glow</option>
                                <option value="applied_primate_coat">Applied Primate Lab Coat</option>
                                <option value="btc_hoodie">BTC Hoodie</option>
                                <option value="jacket">Jacket</option>
                                <option value="blazer">Blazer</option>
                            </select>
                            <AssetStrip
                              selectRef={outfitRef}
                              param="secondAssetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={secondAsset}
                              onPick={(v) => handleSecondAssetChange({ target: { value: secondAsset === v ? '' : v } })}
                              disabled={thirdAsset === 'selfie' || Boolean(clubAsset)}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="outfit"
                              spotlightValues={XMAS_SPOTLIGHT_OUTFITS}
                            />
                        </div>
                    </div>
                </div>
                </div>
              </details>

              <details className="panel-group" open>
                <summary className="panel-summary">Accessories</summary>
                <div className="panel-body">
                  <div className="dropdown-container dropdown-container--grid">
                    <div className="dropdown-section">
                        <label className="dropdown-header" htmlFor="mouth-select">Mouth</label>
                        <div className="dropdown-with-arrows">
                            <select 
                                id="mouth-select" 
                                ref={mouthRef} 
                                value={mouthAsset} 
                                onChange={handleMouthAssetChange} 
                                className="dropdown" 
                                disabled={clubAsset === 'elite'}
                            >
                                <option value="">Select</option>
                                <option value="apechain_grin">Apechain Grin</option>
                                <option value="lollipop">Lollipop</option>
                                <option value="banana_punch_gm">Banana Punch GM</option>
                                <option value="banana_smile">Banana Smile</option>
                                <option value="doodles_rainbow">Doodles Rainbow</option>
                                <option value="big_smile">Big Smile</option>
                            </select>
                            <AssetStrip
                              selectRef={mouthRef}
                              param="mouthAssetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={mouthAsset}
                              onPick={(v) => handleMouthAssetChange({ target: { value: mouthAsset === v ? '' : v } })}
                              disabled={clubAsset === 'elite'}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="mouth"
                            />
                        </div>
                    </div>
                    <div className="dropdown-section">
                        <label className="dropdown-header" htmlFor="hat-select">Hat</label>
                        <div className="dropdown-with-arrows">
                            <select 
                                id="hat-select" 
                                ref={hatRef} 
                                value={hatAsset} 
                                onChange={handleHatAssetChange} 
                                className="dropdown" 
                                disabled={clubAsset || secondAsset === 'singe_hoodie_glow' || secondAsset === 'singe_hoodie'}
                            >
                                <option value="">Select</option>
                                <option value="xmas_cap">Xmas Cap</option>
                                <option value="vegas">Vegas BAYC</option>
                                <option value="german_ape_club_hat">German Ape Club</option>
                                <option value="mindfully_bored_cap">Mindfully Bored Cap</option>
                                <option value="apechain_cap">Apechain Hat</option>
                                <option value="apechain_hat_blue">Apechain Hat Blue</option>
                                <option value="apechain_hat_orange">Apechain Hat Orange</option>
                                <option value="designer_toshiro_hat">Designer Toshiro</option>
                                <option value="beret">Béret</option>
                                <option value="cats_hat">Cool Cats</option>
                                <option value="plunger">Dookey Dash</option>
                                <option value="pudgy_hat">Pudgy Penguins Hat</option>
                                <option value="pudgy_hat2">Pudgy Penguins Hat 2</option>
                                <option value="glitter_cowboy_hat">Glitter Cowboy Hat</option>
                            </select>
                            <AssetStrip
                              selectRef={hatRef}
                              param="hatAssetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={hatAsset}
                              onPick={(v) => handleHatAssetChange({ target: { value: hatAsset === v ? '' : v } })}
                              disabled={Boolean(clubAsset) || secondAsset === 'singe_hoodie_glow' || secondAsset === 'singe_hoodie'}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="hat"
                              spotlightValues={XMAS_SPOTLIGHT_HATS}
                            />
                        </div>
                    </div>
                    <div className="dropdown-section">
                        <label className="dropdown-header" htmlFor="eyes-select">Eyes</label>
                        <div className="dropdown-with-arrows">
                            <select 
                                id="eyes-select" 
                                ref={eyesRef} 
                                value={eyesAsset} 
                                onChange={handleEyesAssetChange} 
                                className="dropdown" 
                                disabled={clubAsset === 'elite'}
                            >
                                <option value="">Select</option>
                                <option value="vegas">Vegas BAYC</option>
                                <option value="apecoin_glasses">Apecoin Glasses</option>
                                <option value="apechain_glasses">Apechain Glasses</option>
                                <option value="vision_pro">Vision Pro</option>
                                <option value="dookey_eyes">Dookey Dash</option>
                                <option value="btc_eyes">BTC Coin</option>
                                <option value="star_glasses">Star Glasses</option>
                            </select>
                            <AssetStrip
                              selectRef={eyesRef}
                              param="eyesAssetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={eyesAsset}
                              onPick={(v) => handleEyesAssetChange({ target: { value: eyesAsset === v ? '' : v } })}
                              disabled={clubAsset === 'elite'}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="eyes"
                            />
                        </div>
                    </div>
                    <div className="dropdown-section">
                        <label className="dropdown-header" htmlFor="hand-select">Hand</label>
                        <div className="dropdown-with-arrows">
                            <select 
                                id="hand-select" 
                                ref={handRef} 
                                value={selectedAsset} 
                                onChange={handleAssetChange} 
                                className="dropdown" 
                                disabled={thirdAsset === 'selfie' || clubAsset === 'elite'}
                            >
                                <option value="">Select</option>
                                <option value="candle">Candle</option>
                                <option value="dr_bombay_strawberry_cream">Dr. Bombay Strawberry Cream</option>
                                <option value="dr_bombay_baked_blueberry_muffin">Dr. Bombay Baked Blueberry Muffin</option>
                                <option value="dr_bombay_iced_out_orange">Dr. Bombay Iced Out Orange</option>
                                <option value="dr_bombay_peanut_butter">Dr. Bombay Peanut Butter</option>
                                <option value="vegas">Vegas BAYC</option>
                                <option value="ape_solar_sun_hand">Ape Solar Sun Hand</option>
                                <option value="blever_pass">Blever Pass</option>
                                <option value="gordon">Gordon</option>
                                <option value="dookie_dash">Dookie Dash</option>
                                <option value="smartphone_gm">Smartphone GM</option>
                                <option value="sardines">Lisbon Sardines</option>
                                <option value="ramen">Ramen Bowl</option>
                                <option value="pray">Pray</option>
                                <option value="basketball">Basketball</option>
                                <option value="shiny-gm">GM</option>
                                <option value="pipe">Pipe</option>
                                <option value="thumbsup">Thumbs Up</option>
                                <option value="magic_eden">Magic Eden</option>
                                <option value="gm_espresso">GM Espresso</option>
                                <option value="peace">Peace</option>
                                <option value="cheers" disabled={clubAsset === 'dubai'}>Cheers</option>
                                <option value="banana">Banana Hand</option>
                                <option value="otherside">Otherside Bottle</option>
                                <option value="apecoin_hands1">Apecoin Hands 1</option>
                                <option value="apecoin_hands2">Apecoin Hands </option>
                                <option value="moon_coffee">Moon Coffee Company</option>
                                <option value="balloon_fireworks">Balloon & Fireworks</option>
                                <option value="fireworks">Fireworks</option>
                                <option value="baguette">Baguette</option>
                                <option value="clubhouse">Clubhouse Sketch</option>
                                <option value="matchstick">Matchstick</option>
                                <option value="balloon_moon">2024 Balloon</option>
                            </select>
                            <AssetStrip
                              selectRef={handRef}
                              param="assetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={selectedAsset}
                              onPick={(v) => handleAssetChange({ target: { value: selectedAsset === v ? '' : v } })}
                              disabled={thirdAsset === 'selfie' || clubAsset === 'elite'}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="hand"
                              spotlightValues={XMAS_SPOTLIGHT_HANDS}
                            />
                        </div>
                    </div>
                {/* <div className="dropdown-section">
                    <h3 className="dropdown-header">Club Assets</h3>
                    <div className="dropdown-with-arrows">
                        <select 
                            value={clubAsset} 
                            onChange={handleClubAssetChange} 
                            className="dropdown" 
                            disabled={!tokenId}
                            title={!tokenId ? "Enter a token ID first" : ""}
                        >
                            <option value="">Select</option>
                            <option 
                                value="dubai" 
                                disabled={!isDubaiEligible}
                                title={!isDubaiEligible ? "This token is not eligible for Dubai club" : ""}
                            >
                                Dubai Ape Yacht Club
                            </option>
                            <option value="elite" disabled={!isEliteEligible}>Elite Apes HK</option>
                            <option value="ape_solar_sun_hand">Ape Solar Sun Hand</option>
                        </select>
                    </div>
                </div> */}
                </div>
                </div>
              </details>

              <details className="panel-group" open>
                <summary className="panel-summary">Effects</summary>
                <div className="panel-body">
                  <div className="dropdown-container">
                    <div className="dropdown-section">
                      <label className="dropdown-header" htmlFor="extra-select">Extra</label>
                      {apefestActive && <p className="apefest-note">Backgrounds and effects are off in ApeFest mode.</p>}
                      <div className="dropdown-with-arrows">
                        <select
                          id="extra-select"
                          ref={extraRef}
                          value={thirdAsset}
                          onChange={handleThirdAssetChange}
                          className="dropdown"
                          disabled={clubAsset === 'elite' || apefestActive}
                        >
                          <option value="">Select</option>
                          <option value="snow">Snow</option>
                          <option value="top_trader">Top Trader</option>
                          <option value="top_trader_red">Top Trader Red</option>
                          <option value="unclogged">Unclogged</option>
                          <option value="hex_dark">Hex Dark</option>
                          <option value="hex_light">Hex Light</option>
                          <option
                            value="small_ape"
                            disabled={secondAsset === 'singe_hoodie_glow' || selectedAsset === 'dookie_dash'}
                          >
                            Tiny AFA
                          </option>
                          <option value="confetti">Confetti</option>
                          <option value="selfie" disabled={clubAsset === 'dubai'}>
                            Selfie Head
                          </option>
                          <option value="transparent">Transparent Background</option>
                          <option value="verified">Verified</option>
                          <option value="vintage_frame">Vintage Frame</option>
                        </select>
                            <AssetStrip
                              selectRef={extraRef}
                              param="thirdAssetType"
                              tokenId={stripTokenId}
                              endpoint={stripEndpoint}
                              apefest={apefestActive && !previewOnly}
                              value={thirdAsset}
                              onPick={(v) => handleThirdAssetChange({ target: { value: thirdAsset === v ? '' : v } })}
                              disabled={clubAsset === 'elite' || apefestActive}
                              fetchAssetBlob={fetchAssetBlobWithLocalOverlays}
                              crop="extra"
                              spotlightValues={XMAS_SPOTLIGHT_EXTRAS}
                            />
                      </div>
                    </div>
                  </div>
                </div>
              </details>
            </>
          )}

          {!isDesktopLayout && (
            <RecentCreations
              data={recentCreations}
              variant="strip"
              onOpenCreation={handleOpenCreation}
            />
          )}

        </section>
      </main>

      {/* Remove original button container */}
      {/* <div className="button-container">
        <button 
            onClick={handleReset}
            className="action-button reset-button"
            title="Reset all selections"
        >
            Reset All
        </button>
        <button 
            onClick={handleRandomize}
            className="action-button random-button"
            title="Randomize traits"
            disabled={!tokenId}
        >
            New Perspective
        </button>
        <button
            onClick={handleSelectVegas}
            className="action-button vegas-button"
            title="Select Vegas Set"
            disabled={!tokenId}
        >
            Vegas Set
        </button>
    </div> */}
      <Footer />
    </div>
  );
}
export default App;