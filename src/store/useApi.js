import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { get, cacheRead, cacheWrite } from './api';
import { useFloorSafe } from './FloorContext';

/**
 * Read an api path, with three things the plain fetch hook never gets right:
 *
 * - **first paint from disk.** the last good answer for this path is in localStorage, so the board is
 *   on screen before the network answers and the page does not jump;
 * - **a distinction between "empty" and "unreachable".** `offline` is only true when the request never
 *   arrived, so a component can fall back to its local copy without hiding a real 4xx;
 * - **no setState after unmount**, which is what a polling hook usually gets away with until you
 *   navigate during a poll.
 *
 *     const { data, offline, refresh } = useApi('/bills', { every: 12000, fallback: localBills })
 *
 * `data` is the server's answer when there is one, the cached answer when there is not, and the
 * `fallback` when there has never been either — so the seed content keeps the page alive on a first
 * visit with the java process stopped.
 */
export function useApi(path, { every = 0, enabled = true, fallback = null } = {}) {
  const live = enabled && !!path;
  const cached = useMemo(() => (live ? cacheRead(path) : null), [path, live]);

  const [server, setServer] = useState(null);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(live && cached == null);
  const mounted = useRef(true);
  const tellFloor = useFloorSafe()?.report;

  const load = useCallback(async () => {
    if (!live) return;
    try {
      const data = await get(path);
      if (!mounted.current) return;
      setServer(data);
      setError(null);
      setOffline(false);
      setLoading(false);
      cacheWrite(path, data);
      if (tellFloor) tellFloor('live');
    } catch (e) {
      if (!mounted.current) return;
      setError(e);
      setOffline(!!e.offline);
      setLoading(false);
      if (tellFloor) tellFloor(e.offline ? 'offline' : 'live');
    }
  }, [path, live, tellFloor]);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  useEffect(() => {
    if (!every || !live) return undefined;
    const t = setInterval(load, every);
    return () => clearInterval(t);
  }, [every, load, live]);

  return {
    data: server !== null ? server : cached !== null ? cached : fallback,
    /** true only when the answer on screen came from the server this session */
    served: server !== null && !offline,
    error,
    offline,
    loading,
    refresh: load,
  };
}

/**
 * Toggle one thing on the server and put the answer straight into state — the shape the vote, second
 * and re-check buttons need: busy flag, the row's own response, and an error message to show inline.
 */
export function useServerToggle(call) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const tellFloor = useFloorSafe()?.report;

  const run = useCallback(
    async (on) => {
      setPending(true);
      setError(null);
      try {
        const out = await call(on);
        setResult(out);
        setPending(false);
        if (tellFloor) tellFloor('live');
        return { ok: true, out };
      } catch (e) {
        setError(e);
        setPending(false);
        if (tellFloor) tellFloor(e && e.offline ? 'offline' : 'live');
        return { ok: false, err: e };
      }
    },
    [call, tellFloor],
  );

  return { run, pending, result, error, clear: () => setError(null) };
}
