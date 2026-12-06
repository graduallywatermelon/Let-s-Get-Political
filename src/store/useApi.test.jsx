import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useApi, useServerToggle } from './useApi';
import { ApiError, cacheRead, cacheWrite } from './api';
import { FloorProvider, useFloor } from './FloorContext';
import { SEAT_TOKEN, downFetch, reply, router, seatBody } from '../test/fakes';

const wrapper = ({ children }) => <FloorProvider>{children}</FloorProvider>;

describe('useApi', () => {
  it('starts from the fallback when the floor is down and nothing was ever cached', async () => {
    vi.stubGlobal('fetch', downFetch());
    const { result } = renderHook(() => useApi('/bills', { fallback: [{ id: 'seed' }] }));
    expect(result.current.data).toEqual([{ id: 'seed' }]);
    await waitFor(() => expect(result.current.offline).toBe(true));
    expect(result.current.loading).toBe(false);
  });

  it('writes what it fetched away for the next visit', async () => {
    vi.stubGlobal('fetch', router({ 'GET /api/bills': () => reply(200, [{ id: '1', name: 'Server bill' }]) }));
    const { result } = renderHook(() => useApi('/bills'));
    await waitFor(() => expect(result.current.served).toBe(true));
    expect(result.current.data).toEqual([{ id: '1', name: 'Server bill' }]);
    expect(cacheRead('/bills')).toEqual([{ id: '1', name: 'Server bill' }]);
  });

  it('prefers the last good answer over the seed copy when the floor goes down', async () => {
    cacheWrite('/ledger', [{ id: 'L-01' }]);
    vi.stubGlobal('fetch', downFetch());
    const { result } = renderHook(() => useApi('/ledger', { fallback: [{ id: 'seed' }] }));
    await waitFor(() => expect(result.current.offline).toBe(true));
    expect(result.current.data).toEqual([{ id: 'L-01' }]);
  });

  it('tells a refusal apart from an unreachable floor', async () => {
    vi.stubGlobal('fetch', router({ 'GET /api/bills': () => reply(404, { error: { code: 'NOT_FOUND' } }) }));
    const { result } = renderHook(() => useApi('/bills'));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.offline).toBe(false);
  });

  it('asks nothing at all when there is no path to ask about', async () => {
    const f = router({});
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useApi(null, { fallback: [{ id: 'local' }] }));
    expect(result.current.data).toEqual([{ id: 'local' }]);
    expect(f.calls).toHaveLength(0);
  });

  it('refresh() asks again', async () => {
    const f = router({ 'GET /api/comments?ref=bill:1': () => reply(200, []) });
    vi.stubGlobal('fetch', f);
    const { result } = renderHook(() => useApi('/comments?ref=bill:1'));
    await waitFor(() => expect(result.current.served).toBe(true));
    await act(async () => {
      await result.current.refresh();
    });
    expect(f.calls).toHaveLength(2);
  });

  it('keeps asking on the timer it was given', async () => {
    vi.useFakeTimers();
    const f = router({ 'GET /api/ticker': () => reply(200, []) });
    vi.stubGlobal('fetch', f);
    renderHook(() => useApi('/ticker', { every: 1000 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(f.calls.length).toBeGreaterThanOrEqual(3);
    vi.useRealTimers();
  });

  it('stops caring about an answer that arrives after the component went away', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    vi.stubGlobal('fetch', async () => gate);
    const { result, unmount } = renderHook(() => useApi('/bills'));
    unmount();
    release(reply(200, [{ id: 'late' }]));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.data).toBeNull();
  });
});

describe('useServerToggle', () => {
  it('hands the answer back and reports success', async () => {
    const call = vi.fn(async () => ({ checks: 3 }));
    const { result } = renderHook(() => useServerToggle(call));
    let out;
    await act(async () => {
      out = await result.current.run(true);
    });
    expect(out.ok).toBe(true);
    expect(result.current.result).toEqual({ checks: 3 });
    expect(result.current.pending).toBe(false);
  });

  it('keeps the floor’s reason for saying no', async () => {
    const call = vi.fn(async () => {
      throw new Error('That division closed.');
    });
    const { result } = renderHook(() => useServerToggle(call));
    let out;
    await act(async () => {
      out = await result.current.run(true);
    });
    expect(out.ok).toBe(false);
    expect(result.current.error.message).toBe('That division closed.');
    await act(async () => result.current.clear());
    expect(result.current.error).toBeNull();
  });

  it('tells the provider whether the floor answered, which is what the header pill reads', async () => {
    vi.stubGlobal('fetch', router({ 'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN)) }));
    const up = renderHook(() => ({ t: useServerToggle(async () => ({ ok: 1 })), floor: useFloor() }), { wrapper });
    await act(async () => {
      await up.result.current.t.run(true);
    });
    expect(up.result.current.floor.connection).toBe('live');

    const down = renderHook(
      () => ({
        t: useServerToggle(async () => {
          throw new ApiError(0, 'OFFLINE');
        }),
        floor: useFloor(),
      }),
      { wrapper },
    );
    await act(async () => {
      await down.result.current.t.run(false);
    });
    expect(down.result.current.floor.connection).toBe('offline');
    expect(down.result.current.floor.live).toBe(false);
  });
});
