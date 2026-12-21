import React, { useEffect, useRef, useState } from 'react';
import { assetLabel } from './utils/assetLabels';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function traitPillLabel(overlay, look) {
  if (!overlay) return null;
  const categories = ['outfit', 'mouth', 'hat', 'eyes', 'hand', 'extra', 'club'];
  for (const cat of categories) {
    if (look && look[cat] === overlay) {
      return assetLabel(cat, overlay) || overlay.replace(/_/g, ' ');
    }
  }
  return overlay.replace(/_/g, ' ');
}

/** Shared single-fetch hook so desktop sidebar / mobile strip never double-fetch. */
export function useRecentCreations() {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/recent-creations');
        if (!res.ok) throw new Error(`recent ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        const list = Array.isArray(data.creations) ? data.creations : [];
        setItems(data.available === false && !list.length ? [] : list);
        setFailed(false);
      } catch (e) {
        if (!cancelled) {
          setItems([]);
          setFailed(true);
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  return { items, loaded, failed };
}

/**
 * Compact community 3D renders strip:
 * - `variant="sidebar"` sits cleanly under Download/Share on the desktop sticky left column
 * - `variant="strip"` sits below the trait editor controls on mobile
 * Clicking "See all" opens a native modal `<dialog>` with the full trait-tagged gallery.
 */
export default function RecentCreations({
  data,
  variant = 'sidebar',
  onOpenCreation,
}) {
  const dialogRef = useRef(null);
  const items = data ? data.items : [];
  const loaded = data ? data.loaded : false;
  const failed = data ? data.failed : false;

  // Fallback click-outside light dismiss for browsers lacking <dialog closedby="any"> (Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype)) {
      return undefined;
    }
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => {
      if (dialog.open) pressedOutside = outside(e);
    };
    const onUp = (e) => {
      if (dialog.open && pressedOutside && outside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const openModal = () => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.showModal === 'function' && !dialog.open) {
      dialog.showModal();
    }
  };

  const handlePick = (item, closeModal = false) => {
    if (closeModal && dialogRef.current && dialogRef.current.open) {
      dialogRef.current.close();
    }
    if (onOpenCreation) onOpenCreation(item);
  };

  const isSidebar = variant === 'sidebar';

  if (!loaded) {
    return (
      <section
        className={`recent-creations recent-creations--${variant}`}
        aria-label="Recent community 3D creations"
        aria-busy="true"
      >
        <div className="recent-creations__header">
          <h2 className="recent-creations__heading">{isSidebar ? 'Recent 3D' : 'Recent Creations'}</h2>
        </div>
        <div className="recent-creations__rail" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="recent-creations__tile recent-creations__tile--skeleton" />
          ))}
        </div>
      </section>
    );
  }

  if (!items.length) {
    if (failed) return null;
    return (
      <section
        className={`recent-creations recent-creations--${variant} recent-creations--empty`}
        aria-label="Recent community 3D creations"
      >
        <div className="recent-creations__header">
          <h2 className="recent-creations__heading">{isSidebar ? 'Recent 3D' : 'Recent Creations'}</h2>
        </div>
        <p className="recent-creations__empty">Community 3D renders appear here as they are generated.</p>
      </section>
    );
  }

  return (
    <section
      className={`recent-creations recent-creations--${variant}`}
      aria-label="Recent community 3D creations"
    >
      <div className="recent-creations__header">
        <h2 className="recent-creations__heading">
          {isSidebar ? 'Recent 3D' : 'Recent Creations'}
        </h2>
        <button
          type="button"
          className="recent-creations__more"
          onClick={openModal}
        >
          See all ({items.length})
        </button>
      </div>

      <div className="recent-creations__rail-wrap">
        <div className="recent-creations__rail">
          {items.map((item, index) => {
            const key = `${item.apeId}-${item.createdAt}-${index}`;
            const timeLabel = formatRelativeTime(item.createdAt);
            return (
              <button
                type="button"
                key={key}
                className="recent-creations__tile"
                onClick={() => handlePick(item, false)}
                title={`AFA #${item.apeId}${timeLabel ? ` · ${timeLabel}` : ''}`}
                aria-label={`Open AFA #${item.apeId} 3D creation`}
              >
                <span className="recent-creations__tile-thumb">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt=""
                      width={140}
                      height={140}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span className="recent-creations__thumb-fallback" aria-hidden="true">3D</span>
                  )}
                </span>
                <span className="recent-creations__tile-id">#{item.apeId}</span>
              </button>
            );
          })}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className="recent-dialog"
        closedby="any"
        aria-labelledby="recent-dialog-title"
      >
        <div className="recent-dialog__header">
          <div>
            <h1 id="recent-dialog-title" className="recent-dialog__title">Recent 3D Creations</h1>
            <p className="recent-dialog__sub">Latest Cinema CGI from the community — tap any ape to open it in the editor.</p>
          </div>
          <form method="dialog">
            <button type="submit" className="recent-dialog__close" aria-label="Close recent creations" autoFocus>
              Close
            </button>
          </form>
        </div>

        <div className="recent-dialog__body">
          <div className="recent-creations__grid">
            {items.map((item, index) => {
              const key = `modal-${item.apeId}-${item.createdAt}-${index}`;
              const pills = (item.overlays || []).slice(0, 3);
              return (
                <button
                  type="button"
                  key={key}
                  className="recent-creations__card"
                  onClick={() => handlePick(item, true)}
                >
                  <div className="recent-creations__thumb">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        width={280}
                        height={280}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="recent-creations__thumb-fallback" aria-hidden="true">3D</span>
                    )}
                  </div>
                  <div className="recent-creations__meta">
                    <span className="recent-creations__id">#{item.apeId}</span>
                    <span className="recent-creations__time">{formatRelativeTime(item.createdAt)}</span>
                  </div>
                  {pills.length > 0 && (
                    <div className="recent-creations__pills" aria-label="Traits">
                      {pills.map((o) => (
                        <span key={o} className="recent-creations__pill">{traitPillLabel(o, item.look)}</span>
                      ))}
                      {item.overlays.length > 3 && (
                        <span className="recent-creations__pill recent-creations__pill--more">+{item.overlays.length - 3}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </dialog>
    </section>
  );
}
