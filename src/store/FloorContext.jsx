import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  dropPaper,
  forgetSeat,
  hasSeat,
  seatHolder,
  signIn as enter,
  signOut as leave,
  signUp as join,
  whoIsSeated,
} from './api';

const FloorContext = createContext(null);

export function FloorProvider({ children }) {
  const [who, setWho] = useState(() => (hasSeat() ? seatHolder() : null));
  const [connection, setConnection] = useState('unknown');
  const [session, setSession] = useState(0);
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInWhy, setSignInWhy] = useState('');
  const reported = useRef('unknown');
  const checking = useRef(null);

  const report = useCallback((next) => {
    if (reported.current === next) return;
    reported.current = next;
    setConnection(next);
  }, []);

  const closeSignIn = useCallback(() => {
    setSignInOpen(false);
    setSignInWhy('');
  }, []);

  const askSignIn = useCallback((reason) => {
    setSignInWhy(reason || 'Sign in to take part.');
    setSignInOpen(true);
  }, []);

  const requireSeat = useCallback(
    (reason) => {
      if (who) return true;
      askSignIn(reason);
      return false;
    },
    [who, askSignIn],
  );

  const after = useCallback((user) => {
    if (!user) return null;
    dropPaper();
    setSession((n) => n + 1);
    setWho(user);
    report('live');
    closeSignIn();
    return user;
  }, [report, closeSignIn]);

  const signIn = useCallback(async (credentials) => after(await enter(credentials)), [after]);
  const signUp = useCallback(async (details) => after(await join(details)), [after]);

  const signOut = useCallback(async () => {
    await leave();
    dropPaper();
    setSession((n) => n + 1);
    setWho(null);
  }, []);

  useEffect(() => {
    if (checking.current || !hasSeat()) return;
    checking.current = whoIsSeated()
      .then((found) => {
        if (found) {
          setWho({ ...(seatHolder() || {}), ...found });
          report('live');
        } else {
          setWho(null);
        }
        return found;
      })
      .catch((e) => {
        if (e && e.offline) report('offline');
        return null;
      })
      .finally(() => {
        checking.current = null;
      });
  }, [report]);

  const value = useMemo(
    () => ({
      who,
      session,
      seated: !!who,
      connection,
      live: connection !== 'offline',
      signInOpen,
      signInWhy,
      askSignIn,
      closeSignIn,
      requireSeat,
      signIn,
      signUp,
      signOut,
      report,
    }),
    [who, session, connection, signInOpen, signInWhy, askSignIn, closeSignIn, requireSeat, signIn, signUp, signOut, report],
  );

  return <FloorContext.Provider value={value}>{children}</FloorContext.Provider>;
}

export function useFloor() {
  const ctx = useContext(FloorContext);
  if (!ctx) throw new Error('useFloor was called outside a <FloorProvider>');
  return ctx;
}

export function useFloorSafe() {
  return useContext(FloorContext);
}
