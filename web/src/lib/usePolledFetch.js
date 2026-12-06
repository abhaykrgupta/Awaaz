import { useEffect, useRef, useState } from 'react';

// Fetches `url` immediately and then every `intervalMs`, skipping fetches while the tab is
// hidden and catching up immediately when it becomes visible again. Returns a `refetch` so
// callers can force an immediate refresh (e.g. right after a PATCH) without waiting for the
// next tick.
export function usePolledFetch(url, intervalMs = 3000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const reloadRef = useRef(() => {});

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const json = await res.json();
        if (!cancelled) {
          setData(json);
          setError(null);
          setUpdatedAt(Date.now());
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    reloadRef.current = load;
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, intervalMs);

    function handleVisibility() {
      if (!document.hidden) load();
    }
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [url, intervalMs]);

  return { data, error, loading, updatedAt, refetch: () => reloadRef.current() };
}
