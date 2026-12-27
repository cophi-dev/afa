import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@mui/material';
import { getBaycMetadata, getBaycMetadataAsync } from '../data/baycMetadata';
import {
  getAfaThumbnailFallbackUrl,
  getAfaLocalHiresUrl,
  getAfaServerHiresUrl,
  getBaycThumbnailUrl,
  getBaycThumbnailFallbackUrl,
  hasLocalHires,
  isLocalHiresSrc,
} from '../utils/imageUrls';
import { AFA_CLAIM_URL } from '../constants/editor';
import { claimUrl, shortAddress } from '../constants/links';
import './ApeDetailsModal.css';
import { track } from '../utils/track';

const MIN_HIRES_DIMENSION = 256;
const HIRES_MAX_RETRIES = 2;
const HIRES_RETRY_BASE_MS = 1200;
const getGaeHiresFallbackUrl = (tokenId) =>
  `https://afa-editor.ew.r.appspot.com/api/get-asset?tokenId=${tokenId}&assetType=AFA&size=768`;

const formatMintDate = (iso) => new Date(iso).toLocaleDateString('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const ApeDetailsModal = ({ open, onClose, apeData }) => {
  const [baycMetadata, setBaycMetadata] = useState(null);
  const [baseUrl, setBaseUrl] = useState(null);
  const [hiresUrl, setHiresUrl] = useState(null);
  const [hiresReady, setHiresReady] = useState(false);
  const [hiresPending, setHiresPending] = useState(false);
  const [hiresFailed, setHiresFailed] = useState(false);
  const [traitsOpen, setTraitsOpen] = useState(false);
  const currentTokenRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryCountRef = useRef(0);

  const stopPending = useCallback(() => setHiresPending(false), []);

  useEffect(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryCountRef.current = 0;
    if (!open || !apeData) {
      currentTokenRef.current = null;
      setBaycMetadata(null);
      setBaseUrl(null);
      setHiresUrl(null);
      setHiresReady(false);
      setHiresPending(false);
      setHiresFailed(false);
      return undefined;
    }

    let cancelled = false;
    const { tokenId, image, isMinted } = apeData;
    currentTokenRef.current = tokenId;
    track('ape_select', isMinted ? 'minted' : 'unminted');
    setBaseUrl(image);
    setHiresUrl(null);
    setHiresReady(false);
    setHiresPending(isMinted);
    setHiresFailed(false);
    setTraitsOpen(isMinted && window.matchMedia('(min-width: 900px)').matches);
    setBaycMetadata(getBaycMetadata(tokenId) ?? null);

    getBaycMetadataAsync(tokenId)
      .then((metadata) => { if (!cancelled) setBaycMetadata(metadata); })
      .catch(() => {});

    if (isMinted) {
      hasLocalHires(tokenId).then((local) => {
        if (!cancelled) setHiresUrl(local ? getAfaLocalHiresUrl(tokenId) : getAfaServerHiresUrl(tokenId));
      });
    }

    return () => {
      cancelled = true;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [open, apeData, stopPending]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Android/browser back closes the card instead of leaving the page.
  useEffect(() => {
    if (!open) return undefined;
    let closedByPop = false;
    window.history.pushState({ afaCard: true }, '');
    const onPop = () => {
      closedByPop = true;
      onCloseRef.current?.();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!closedByPop && window.history.state?.afaCard) window.history.back();
    };
  }, [open]);

  useEffect(() => {
    // One yellow button per screen: the header CTA hides while a card is open.
    const root = document.documentElement;
    root.classList.toggle('card-open', Boolean(open));
    return () => root.classList.remove('card-open');
  }, [open]);

  const isStale = (img) => {
    const tokenId = currentTokenRef.current;
    const src = img.currentSrc || img.src || '';
    return tokenId == null
      || !(src.includes(`/hires/${tokenId}.webp`) || src.includes(`tokenId=${tokenId}`));
  };

  const handleHiresLoad = (event) => {
    const img = event.currentTarget;
    if (isStale(img)) return;
    if (img.naturalWidth >= MIN_HIRES_DIMENSION) {
      setHiresReady(true);
      setHiresFailed(false);
    }
    stopPending();
  };

  const handleHiresError = (event) => {
    const img = event.currentTarget;
    if (isStale(img)) return;
    const src = img.currentSrc || img.src || '';
    const tokenId = apeData.tokenId;

    if (isLocalHiresSrc(src)) {
      retryCountRef.current = 0;
      setHiresUrl(getAfaServerHiresUrl(tokenId));
      return;
    }

    if (src.includes('/api/afa-image')) {
      if (retryCountRef.current < HIRES_MAX_RETRIES) {
        retryCountRef.current += 1;
        const attempt = retryCountRef.current;
        retryTimerRef.current = window.setTimeout(() => {
          if (currentTokenRef.current !== tokenId) return;
          setHiresUrl(`${getAfaServerHiresUrl(tokenId)}&r=${attempt}`);
        }, HIRES_RETRY_BASE_MS * attempt);
        return;
      }
      // Fall back to GAE compositor if /api/afa-image (IPFS) failed after retries.
      setHiresUrl(getGaeHiresFallbackUrl(tokenId));
      return;
    }

    setHiresUrl(null);
    setHiresFailed(true);
    stopPending();
  };

  const handleManualRetry = () => {
    if (!apeData) return;
    retryCountRef.current = 0;
    setHiresFailed(false);
    setHiresReady(false);
    setHiresPending(true);
    setHiresUrl(`${getAfaServerHiresUrl(apeData.tokenId)}&r=${Date.now()}`);
  };

  const handleBaseError = (event) => {
    const img = event.currentTarget;
    if (img.dataset.fallback) return;
    img.dataset.fallback = 'png';
    setBaseUrl(getAfaThumbnailFallbackUrl(apeData.tokenId));
  };

  if (!apeData) return null;

  const { tokenId, isMinted } = apeData;
  const title = isMinted ? `AFA #${tokenId}` : `Ape #${tokenId}`;
  // Never blur already-minted apes: show the crisp thumbnail immediately while full-res fades in.
  const blurred = !isMinted;
  const attributes = baycMetadata?.attributes ?? [];
  const holder = apeData.ens || shortAddress(apeData.owner);

  return (
    <Modal open={open} onClose={onClose} aria-labelledby="ape-card-title" sx={{ zIndex: 1700 }}>
      <div className="ape-card-backdrop" onClick={onClose} role="presentation">
        <article
          className={`ape-card ${isMinted ? 'is-minted' : 'is-unminted'}`}
          onClick={(event) => event.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ape-card-title"
        >
          <button type="button" className="ape-card-close" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z" />
            </svg>
          </button>

          <div className="ape-card-media">
            {baseUrl && (
              <img
                key={`base-${baseUrl}`}
                className={`ape-card-img${blurred ? ' is-blurred' : ''}`}
                src={baseUrl}
                alt={title}
                onError={handleBaseError}
              />
            )}
            {isMinted && hiresUrl && (
              <img
                key={`hires-${hiresUrl}`}
                className={`ape-card-img ape-card-hires${hiresReady ? ' is-ready' : ''}`}
                src={hiresUrl}
                alt=""
                fetchPriority="high"
                decoding="async"
                onLoad={handleHiresLoad}
                onError={handleHiresError}
              />
            )}
            {isMinted && hiresPending && !hiresReady && (
              <span className="ape-card-loading" role="status" aria-live="polite">Loading full quality…</span>
            )}
            {isMinted && hiresFailed && !hiresReady && (
              <button type="button" className="ape-card-retry" onClick={handleManualRetry}>
                Full quality unavailable · Retry
              </button>
            )}
          </div>

          <div className="ape-card-body">
            <div className="ape-card-head">
              <h2 id="ape-card-title" className="ape-card-title">{title}</h2>
              {isMinted && apeData.mintDate && (
                <span className="ape-card-date">
                  <i className="ape-card-dot" aria-hidden="true" />
                  Minted {formatMintDate(apeData.mintDate)}
                </span>
              )}
            </div>

            {!isMinted && (
              <figure className="ape-card-original">
                <img
                  src={getBaycThumbnailUrl(tokenId)}
                  alt={`Original BAYC #${tokenId}`}
                  width="56"
                  height="56"
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (img.dataset.fallback) return;
                    img.dataset.fallback = 'png';
                    img.src = getBaycThumbnailFallbackUrl(tokenId);
                  }}
                />
                <figcaption>{`Original BAYC #${tokenId}`}</figcaption>
              </figure>
            )}

            {isMinted && holder && (
              <p className="ape-card-holder">
                <span className="ape-card-label">Holder</span>
                <span className="ape-card-address" title={apeData.owner || undefined}>{holder}</span>
              </p>
            )}

            {isMinted ? (
              apeData.editorUrl && (
                <a className="ape-card-cta" href={apeData.editorUrl} target="_blank" rel="noopener noreferrer" onClick={() => track('open_editor', apeData.tokenId)}>
                  Style this ape →
                </a>
              )
            ) : (
              <>
                <a
                  className="ape-card-cta"
                  href={claimUrl('card-unminted')}
                  onClick={() => track('mint_cta_click', apeData.tokenId)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Mint to reveal
                </a>
                <a className="cta-dest" href={AFA_CLAIM_URL} target="_blank" rel="noopener noreferrer">
                  on afa-editor.app ↗
                </a>
              </>
            )}

            {attributes.length > 0 && (
              <div className={`ape-card-traits${traitsOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="ape-card-traits-toggle"
                  aria-expanded={traitsOpen}
                  onClick={() => setTraitsOpen((value) => !value)}
                >
                  Traits
                  <span className="ape-card-chevron" aria-hidden="true">▾</span>
                </button>
                {traitsOpen && (
                  <dl className="ape-card-trait-list">
                    {attributes.map(({ trait_type: type, value }) => (
                      <div key={type} className="ape-card-trait">
                        <dt>{type}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>
        </article>
      </div>
    </Modal>
  );
};

export default ApeDetailsModal;
