'use client';

import * as React from 'react';

/* ==========================================================================
   useAsyncResource
   --------------------------------------------------------------------------
   Data fetching that does not setState synchronously inside the effect.

   The usual shape, `setLoading(true)` at the top of an effect, then fetch —
   schedules a second render before the first has committed, and React's
   compiler rules reject it for exactly that reason. The fix is to *derive*
   the pending flag rather than set it: the resource carries the dependency key
   it settled for, and anything newer is pending by definition.

   The effect then only ever setStates after an await, from a request that is
   still current.
   ========================================================================== */

export interface AsyncResource<T> {
  data: T | null;
  error: string | null;
  /** True while the current dependency key has no settled result yet. */
  pending: boolean;
  /** True on the very first load, when there is nothing to show meanwhile. */
  initial: boolean;
  /** Re-run the fetcher for the current dependencies. */
  reload: () => void;
  /** Replace the data locally, e.g. after a mutation, without a round trip. */
  mutate: (next: T | ((previous: T | null) => T)) => void;
}

interface Settled<T> {
  key: string;
  data: T | null;
  error: string | null;
}

function toMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function useAsyncResource<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: React.DependencyList,
  options?: { enabled?: boolean }
): AsyncResource<T> {
  const enabled = options?.enabled ?? true;
  // Serialising on every render is cheaper than memoising over a spread
  // dependency list, and it keeps the effect's dependency array a single string.
  const key = JSON.stringify(deps);

  const [settled, setSettled] = React.useState<Settled<T>>({ key: '\u0000never', data: null, error: null });
  const [nonce, setNonce] = React.useState(0);

  // Hold the latest fetcher without putting it in the dependency list — callers
  // routinely pass an inline closure, and including it would refetch every
  // render. Updated in an effect declared before the fetching one, so the
  // fetcher is current by the time that effect runs.
  const fetcherRef = React.useRef(fetcher);
  React.useEffect(() => {
    fetcherRef.current = fetcher;
  });

  React.useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      try {
        const data = await fetcherRef.current(controller.signal);
        if (!cancelled) setSettled({ key, data, error: null });
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setSettled({ key, data: null, error: toMessage(err) });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key, nonce, enabled]);

  const pending = enabled && settled.key !== key;
  const initial = pending && settled.key === '\u0000never';

  const reload = React.useCallback(() => setNonce((n) => n + 1), []);

  const mutate = React.useCallback((next: T | ((previous: T | null) => T)) => {
    setSettled((prev) => ({
      ...prev,
      data: typeof next === 'function' ? (next as (p: T | null) => T)(prev.data) : next,
    }));
  }, []);

  return {
    data: pending ? (initial ? null : settled.data) : settled.data,
    error: pending ? null : settled.error,
    pending,
    initial,
    reload,
    mutate,
  };
}
