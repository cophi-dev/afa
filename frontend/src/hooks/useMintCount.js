import { useEffect, useState } from 'react';

const TOTAL_SUPPLY = 10000;

/**
 * Fetches live minted count from same-origin /api/mints without flashing broken UI.
 * @returns {{ count: number | null, total: number, ready: boolean }}
 */
export function useMintCount() {
  const [count, setCount] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/mints')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Number.isInteger(data.count) && data.count >= 0) {
          setCount(data.count);
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { count, total: TOTAL_SUPPLY, ready };
}

export function formatMintCount(count, total = TOTAL_SUPPLY) {
  if (count == null) return null;
  return `${count.toLocaleString('en-US')} / ${total.toLocaleString('en-US')}`;
}