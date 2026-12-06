import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FloorProvider, useFloor, useFloorSafe } from './FloorContext';
import { token } from './api';
import { SEAT_TOKEN, USER, downFetch, pendingFetch, reply, router, seatBody, signedIn, whoBody } from '../test/fakes';

const wrapper = ({ children }) => <FloorProvider>{children}</FloorProvider>;

describe('the floor provider', () => {
  it('does not sign anybody in on its own when the device holds nothing', async () => {
    const f = router({});
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    expect(result.current.seated).toBe(false);
    expect(result.current.who).toBeNull();
    expect(result.current.signInOpen).toBe(false);
    await waitFor(() => expect(result.current.seated).toBe(false));
    expect(f.calls).toHaveLength(0);
  });

  it('asks the floor about a token the device came back with, and believes the floor', async () => {
    signedIn(SEAT_TOKEN, { ...USER, name: 'A stale copy from last visit' });
    const f = router({ 'GET /api/session': () => reply(200, whoBody(USER)) });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    await waitFor(() => expect(result.current.connection).toBe('live'));
    expect(result.current.seated).toBe(true);
    expect(result.current.who.name).toBe('Rhea');
    expect(result.current.who.username).toBe('rhea.m');
    expect(f.callsFor('POST', '/api/session')).toHaveLength(0);
    expect(f.callsFor('GET', '/api/session')).toHaveLength(1);
  });

  it('forgets a token the floor no longer recognises, and does not quietly take another', async () => {
    signedIn();
    const f = router({
      'GET /api/session': () => reply(401, { error: { code: 'NO_SEAT', message: 'sign in first' } }),
      'POST /api/session': () => reply(200, seatBody()),
    });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    await waitFor(() => expect(result.current.seated).toBe(false));
    expect(token()).toBeNull();
    expect(f.callsFor('POST', '/api/session')).toHaveLength(0);
  });

  it('calls the floor offline when a returning token cannot be checked', async () => {
    signedIn();
    vi.stubGlobal('fetch', downFetch());
    const { result } = renderHook(() => useFloor(), { wrapper });
    await waitFor(() => expect(result.current.connection).toBe('offline'));
    expect(result.current.live).toBe(false);
    expect(result.current.seated).toBe(true);
  });

  it('marks the connection once and ignores the same news twice', () => {
    vi.stubGlobal('fetch', pendingFetch());
    const { result } = renderHook(() => useFloor(), { wrapper });
    act(() => result.current.report('live'));
    expect(result.current.connection).toBe('live');
    const afterFirst = result.current;
    act(() => result.current.report('live'));
    expect(result.current).toBe(afterFirst);
    act(() => result.current.report('offline'));
    expect(result.current.connection).toBe('offline');
  });

  it('lets a component write when somebody is signed in', () => {
    signedIn();
    vi.stubGlobal('fetch', pendingFetch());
    const { result } = renderHook(() => useFloor(), { wrapper });
    expect(result.current.requireSeat('Sign in to vote.')).toBe(true);
    expect(result.current.signInOpen).toBe(false);
  });

  it('opens the sign-in form with a reason when a write needs an account and there is none', () => {
    vi.stubGlobal('fetch', pendingFetch());
    const { result } = renderHook(() => useFloor(), { wrapper });
    let allowed = true;
    act(() => {
      allowed = result.current.requireSeat('Sign in to vote on this division.');
    });
    expect(allowed).toBe(false);
    expect(result.current.signInOpen).toBe(true);
    expect(result.current.signInWhy).toBe('Sign in to vote on this division.');
    act(() => result.current.closeSignIn());
    expect(result.current.signInOpen).toBe(false);
    expect(token()).toBeNull();
  });

  it('signs in with a name and a password, and remembers who the floor said it was', async () => {
    const f = router({ 'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    act(() => result.current.askSignIn('Sign in to vote.'));
    await act(async () => {
      await result.current.signIn({ username: 'Rhea.M', pass: 'meadow42' });
    });
    expect(token()).toBe(SEAT_TOKEN);
    expect(result.current.seated).toBe(true);
    expect(result.current.who.name).toBe('Rhea');
    expect(result.current.signInOpen).toBe(false);
    expect(f.callsFor('POST', '/api/session')[0].body).toEqual({ username: 'Rhea.M', pass: 'meadow42' });
  });

  it('creates an account and signs this device in with it straight away', async () => {
    const f = router({ 'POST /api/accounts': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    await act(async () => {
      await result.current.signUp({ username: 'rhea.m', pass: 'meadow42', name: 'Rhea' });
    });
    expect(result.current.seated).toBe(true);
    expect(token()).toBe(SEAT_TOKEN);
    expect(f.callsFor('POST', '/api/accounts')[0].body).toEqual({ username: 'rhea.m', pass: 'meadow42', name: 'Rhea' });
  });

  it('gives the token back on sign out and forgets it here too', async () => {
    signedIn();
    const f = router({ 'DELETE /api/session': () => reply(200, { signedOut: true }) });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useFloor(), { wrapper });
    await act(async () => {
      await result.current.signOut();
    });
    const gone = f.callsFor('DELETE', '/api/session');
    expect(gone).toHaveLength(1);
    expect(gone[0].headers.authorization).toBe('Bearer ' + SEAT_TOKEN);
    expect(result.current.seated).toBe(false);
    expect(result.current.who).toBeNull();
    expect(token()).toBeNull();
  });

  it('is not required by the store hooks, which report when they can', () => {
    const { result } = renderHook(() => useFloorSafe());
    expect(result.current).toBeNull();
  });
});
