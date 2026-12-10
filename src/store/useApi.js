import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { get, cacheRead, cacheWrite } from './api';
import { useFloorSafe } from './FloorContext';

export function useApi(path, { every = 0, enabled = true, fallback = null } = {}) {
  const live = enabled && !!path;
  const cached = useMemo(() => (live ? cacheRead(path) : null), [path, live]);

  const [server, setServer] = useState(null);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(live && cached == null);
  const mounted = useRef(true);
  const floor = useFloorSafe();
  const tellFloor = floor?.report;

  const session = floor?.session || 0;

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
  }, [path, live, tellFloor, session]);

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

    served: server !== null && !offline,
    error,
    offline,
    loading,
    refresh: load,
  };
}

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
