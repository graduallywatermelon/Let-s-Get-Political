import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  cacheRead,
  cacheWrite,
  del,
  dropPaper,
  explain,
  forgetSeat,
  get,
  hasSeat,
  post,
  seatHolder,
  signIn,
  signOut,
  signUp,
  serverId,
  token,
  whoIsSeated,
} from './api';
import { OTHER_SEAT, SEAT_TOKEN, USER, downFetch, reply, router, seatBody, whoBody } from '../test/fakes';

const SEAT_KEY = ['lsgp', 'v1', 'seat'].join('.');

function sit(tokenValue) {
  localStorage.setItem(SEAT_KEY, tokenValue);
}

describe('a seat token', () => {
  it('is nothing before the floor hands one out', () => {
    expect(token()).toBeNull();
    expect(hasSeat()).toBe(false);
  });

  it('is refused when it is not forty hex characters, so a bad value never becomes a header', () => {
    sit('nope');
    expect(token()).toBeNull();
    sit(SEAT_TOKEN.slice(0, 39));
    expect(token()).toBeNull();
    sit('g'.repeat(40));
    expect(token()).toBeNull();
    sit(SEAT_TOKEN);
    expect(token()).toBe(SEAT_TOKEN);
    expect(hasSeat()).toBe(true);
  });

  it('is forgotten when the seat is left', () => {
    sit(SEAT_TOKEN);
    forgetSeat();
    expect(token()).toBeNull();
  });
});

describe('serverId', () => {
  it('accepts the ids the floor owns', () => {
    expect(serverId(12)).toBe('12');
    expect(serverId('L-01')).toBe('L-01');
  });

  it('refuses the local drafts, slugs and dates', () => {
    expect(serverId('cb1x2y')).toBeNull();
    expect(serverId('2026-12-01')).toBeNull();
    expect(serverId(null)).toBeNull();
  });
});

describe('requests', () => {
  it('hands back the parsed body', async () => {
    vi.stubGlobal('fetch', router({ 'GET /api/bills': () => reply(200, [{ id: '1' }]) }));
    await expect(get('/bills')).resolves.toEqual([{ id: '1' }]);
  });

  it('sends the seat as a bearer header', async () => {
    sit(SEAT_TOKEN);
    const f = router({ 'POST /api/comments': () => reply(200, { id: '9' }) });
    vi.stubGlobal('fetch', f);
    await post('/comments', { text: 'order' });
    expect(f.calls[0].headers.authorization).toBe('Bearer ' + SEAT_TOKEN);
  });

  it('sends no authorization header when nobody is seated', async () => {
    const f = router({ 'GET /api/bills': () => reply(200, []) });
    vi.stubGlobal('fetch', f);
    await get('/bills');
    expect(f.calls[0].headers.authorization).toBeUndefined();
  });

  it('calls a floor that never answers offline rather than an error', async () => {
    vi.stubGlobal('fetch', downFetch());
    const e = await get('/bills').catch((err) => err);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(0);
    expect(e.offline).toBe(true);
  });

  it('reads a proxy shrug as unreachable, not as the floor refusing', async () => {
    vi.stubGlobal('fetch', router({ 'GET /api/bills': () => reply(502, '<html>bad gateway</html>') }));
    const e = await get('/bills').catch((err) => err);
    expect(e.offline).toBe(true);
  });

  it('keeps a real refusal as a status with the field the form should underline', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/bills/1/vote': () => reply(400, { error: { code: 'BAD_INPUT', message: 'Say aye or nay.', field: 'side' } }),
      }),
    );
    const e = await post('/bills/1/vote', {}).catch((err) => err);
    expect(e.status).toBe(400);
    expect(e.offline).toBe(false);
    expect(e.field).toBe('side');
    expect(e.message).toBe('Say aye or nay.');
  });

  it('forgets a token the floor refuses, and does not quietly sign in as somebody else', async () => {
    sit(SEAT_TOKEN);
    const f = router({
      'DELETE /api/bills/1/vote': () => reply(401, { error: { code: 'NO_SEAT', message: 'sign in first' } }),
      'POST /api/session': () => reply(200, seatBody(OTHER_SEAT, USER)),
    });
    vi.stubGlobal('fetch', f);
    const e = await del('/bills/1/vote').catch((err) => err);
    expect(e.status).toBe(401);
    expect(e.code).toBe('NO_SEAT');
    expect(localStorage.getItem(SEAT_KEY)).toBeNull();
    expect(f.calls).toHaveLength(1);
  });

  it('leaves a working session alone when a sign-in attempt is the thing that failed', async () => {
    sit(SEAT_TOKEN);
    const f = router({
      'POST /api/session': () =>
        reply(401, { error: { code: 'BAD_CREDENTIALS', message: 'That name and password do not match.' } }),
    });
    vi.stubGlobal('fetch', f);
    const e = await signIn({ username: 'somebodyelse', pass: 'wrongbutlong1' }).catch((err) => err);
    expect(e.status).toBe(401);
    expect(localStorage.getItem(SEAT_KEY)).toBe(SEAT_TOKEN);
  });
});

describe('an account', () => {
  it('signs in, keeps the token and remembers who it belongs to', async () => {
    const f = router({ 'POST /api/session': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    vi.stubGlobal('fetch', f);
    await expect(signIn({ username: 'rhea.m', pass: 'meadow42' })).resolves.toMatchObject({ username: 'rhea.m' });
    expect(localStorage.getItem(SEAT_KEY)).toBe(SEAT_TOKEN);
    expect(seatHolder().name).toBe('Rhea');
    expect(f.calls[0].body).toEqual({ username: 'rhea.m', pass: 'meadow42' });
  });

  it('adds a name to the register and signs this device in with it', async () => {
    const f = router({ 'POST /api/accounts': () => reply(200, seatBody(SEAT_TOKEN, USER)) });
    vi.stubGlobal('fetch', f);
    await expect(signUp({ username: 'rhea.m', pass: 'meadow42', name: 'Rhea' })).resolves.toMatchObject({
      username: 'rhea.m',
    });
    expect(f.calls[0].path).toBe('/api/accounts');
    expect(localStorage.getItem(SEAT_KEY)).toBe(SEAT_TOKEN);
  });

  it('reports what the floor said about a name that is already taken', async () => {
    vi.stubGlobal(
      'fetch',
      router({
        'POST /api/accounts': () => reply(409, { error: { code: 'CONFLICT', message: 'That name is already on the register.' } }),
      }),
    );
    const e = await signUp({ username: 'rhea.m', pass: 'meadow42' }).catch((err) => err);
    expect(e.status).toBe(409);
    expect(e.message).toMatch(/already on the register/i);
    expect(localStorage.getItem(SEAT_KEY)).toBeNull();
  });

  it('gives the token back on sign out, and forgets it here even if the floor is down', async () => {
    sit(SEAT_TOKEN);
    const f = router({ 'DELETE /api/session': () => reply(200, { signedOut: true }) });
    vi.stubGlobal('fetch', f);
    await signOut();
    expect(f.callsFor('DELETE', '/api/session')[0].headers.authorization).toBe('Bearer ' + SEAT_TOKEN);
    expect(token()).toBeNull();
    expect(seatHolder()).toBeNull();
    vi.stubGlobal('fetch', downFetch());
    sit(SEAT_TOKEN);
    await signOut();
    expect(token()).toBeNull();
  });
});

describe('checking a token already on the device', () => {
  it('says nothing when there is no token to check', async () => {
    const f = router({});
    vi.stubGlobal('fetch', f);
    await expect(whoIsSeated()).resolves.toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  it('hands back who the floor says it belongs to', async () => {
    sit(SEAT_TOKEN);
    vi.stubGlobal(
      'fetch',
      router({ 'GET /api/session': () => reply(200, whoBody({ ...USER, name: 'Rhea', standing: 'Delegate' })) }),
    );
    await expect(whoIsSeated()).resolves.toEqual({
      id: USER.id,
      username: USER.username,
      name: 'Rhea',
      standing: 'Delegate',
    });
  });

  it('forgets a well-formed token the floor says means nothing', async () => {
    sit(SEAT_TOKEN);
    vi.stubGlobal('fetch', router({ 'GET /api/session': () => reply(200, { signedIn: false }) }));
    await expect(whoIsSeated()).resolves.toBeNull();
    expect(token()).toBeNull();
  });

  it('forgets a token the floor does not recognise', async () => {
    sit(SEAT_TOKEN);
    vi.stubGlobal('fetch', router({ 'GET /api/session': () => reply(401, { error: { code: 'NO_SEAT' } }) }));
    await expect(whoIsSeated()).resolves.toBeNull();
    expect(token()).toBeNull();
  });

  it('still calls an unreachable floor an error, not an empty seat', async () => {
    sit(SEAT_TOKEN);
    vi.stubGlobal('fetch', downFetch());
    const e = await whoIsSeated().catch((err) => err);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.offline).toBe(true);
    expect(token()).toBe(SEAT_TOKEN);
  });
});

describe('the last good answer', () => {
  it('is null for a path nobody has asked about', () => {
    expect(cacheRead('/bills')).toBeNull();
  });

  it('comes back for the path it was written under', () => {
    cacheWrite('/bills', [{ id: '1' }]);
    cacheWrite('/ledger', { a: 1 });
    expect(cacheRead('/bills')).toEqual([{ id: '1' }]);
    expect(cacheRead('/ledger')).toEqual({ a: 1 });
  });

  it('is dropped when somebody signs in or out, because mine belongs to the last person', () => {
    cacheWrite('/bills/1/tally', { mine: 'aye', ayes: 3, noes: 1 });
    expect(cacheRead('/bills/1/tally')).not.toBeNull();
    dropPaper();
    expect(cacheRead('/bills/1/tally')).toBeNull();
  });

  it('survives a corrupted cache instead of throwing at the page', () => {
    localStorage.setItem(['lsgp', 'v1', 'paper'].join('.'), '{not json');
    expect(cacheRead('/bills')).toBeNull();
  });
});

describe('explain', () => {
  it('says the copy is on this device when the floor is offline', () => {
    expect(explain(new ApiError(0, 'OFFLINE'))).toMatch(/saved on this device/i);
  });

  it('says what the floor said when it did answer', () => {
    expect(explain(new ApiError(409, 'CLOSED', 'That division closed.'))).toBe('That division closed.');
  });

  it('falls back politely when there is nothing to go on', () => {
    expect(explain(null)).toMatch(/try again/i);
  });
});
