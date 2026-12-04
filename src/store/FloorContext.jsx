import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { forgetSeat, hasSeat, seat as sitDown, seatHolder, whoIsSeated } from './api';

/**
 * The two facts every page on this site has to agree about, kept in one place instead of being
 * re-derived by each component:
 *
 * 1. **is this device sitting in a gallery seat?** the floor has no passwords, so a write (vote,
 *    comment, amendment, flag) needs a bearer token first. components used to each call `seat()`
 *    themselves before posting; now they ask the provider for one and read `seated` off the context;
 * 2. **did the java floor answer the last time we asked?** `useApi` reports every call back here, so
 *    the header can say "floor live" or "floor offline" once rather than nine components each
 *    noticing on their own. `offline` here means the request never arrived - a 409 from a division
 *    that closed is the floor answering perfectly well.
 */
const FloorContext = createContext(null);

export function FloorProvider({ children }) {
  const [seated, setSeated] = useState(() => hasSeat());
  const [who, setWho] = useState(() => seatHolder());
  const [connection, setConnection] = useState('unknown');
  const reported = useRef('unknown');
  const taking = useRef(null);

  const report = useCallback((next) => {
    if (reported.current === next) return;
    reported.current = next;
    setConnection(next);
  }, []);

  const ensureSeat = useCallback(async (alias) => {
    const t = await sitDown(alias);
    if (t) {
      setSeated(true);
      setWho(seatHolder());
    }
    return t;
  }, []);

  const leaveSeat = useCallback(() => {
    forgetSeat();
    setSeated(false);
    setWho(null);
  }, []);

  /** a device that came back with a token asks the floor whether it still means something */
  const checkSeat = useCallback(async () => {
    const found = await whoIsSeated();
    if (found) {
      setSeated(true);
      setWho({ ...(seatHolder() || {}), ...found });
      report('live');
      return found;
    }
    return ensureSeat();
  }, [ensureSeat, report]);

  useEffect(() => {
    if (taking.current) return;
    taking.current = (hasSeat() ? checkSeat() : ensureSeat())
      .then((t) => {
        if (t) report('live');
        return t;
      })
      .catch((e) => {
        if (e && e.offline) report('offline');
        return null;
      })
      .finally(() => {
        taking.current = null;
      });
  }, [ensureSeat, checkSeat, report]);

  const value = useMemo(
    () => ({ seated, who, connection, live: connection !== 'offline', ensureSeat, leaveSeat, report }),
    [seated, who, connection, ensureSeat, leaveSeat, report],
  );

  return <FloorContext.Provider value={value}>{children}</FloorContext.Provider>;
}

/** for components: this app always renders inside the provider, so a missing one is a bug worth naming */
export function useFloor() {
  const ctx = useContext(FloorContext);
  if (!ctx) throw new Error('useFloor was called outside a <FloorProvider>');
  return ctx;
}

/** for the store hooks: reporting is a bonus, so they must not explode when rendered bare in a test */
export function useFloorSafe() {
  return useContext(FloorContext);
}
