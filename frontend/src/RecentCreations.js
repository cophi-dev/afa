import React, { useEffect, useState } from 'react';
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

export default function RecentCreations({ onOpenCreation }) {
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

  if (!loaded) {
    return (
      <section className="recent-creations" aria-label="Recent community 3D creations" aria-busy="true">
        <h2 className="recent-creations__heading">Recent Creations</h2>
        <div className="recent-creations__grid recent-creations__grid--skeleton">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="recent-creations__card recent-creations__card--skeleton" aria-hidden="true" />
          ))}
        </div>
      </section>
    );
  }

  if (!items.length) {
    if (failed) return null;
    return (
      <section className="recent-creations recent-creations--empty" aria-label="Recent community 3D creations">
        <h2 className="recent-creations__heading">Recent Creations</h2>
        <p className="recent-creations__empty">Community 3D renders will show up here as creators generate them.</p>
      </section>
    );
  }

  return (
    <section className="recent-creations" aria-label="Recent community 3D creations">
      <h2 className="recent-creations__heading">Recent Creations</h2>
      <p className="recent-creations__sub">Latest Cinema CGI from the community — tap to open in the editor.</p>
      <div className="recent-creations__scroll">
        <div className="recent-creations__grid">
          {items.map((item, index) => {
            const key = `${item.apeId}-${item.createdAt}-${index}`;
            const pills = (item.overlays || []).slice(0, 3);
            return (
              <button
                type="button"
                key={key}
                className="recent-creations__card"
                onClick={() => onOpenCreation && onOpenCreation(item)}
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
    </section>
  );
}