/**
 * The web app's way to the java floor: `server/src/lgp/api` on 127.0.0.1:8080, reached through the
 * vite proxy as `/api` (see vite.config.js), so the browser never needs a CORS dance in development
 * and a single origin in production.
 *
 * Two rules this module lives by:
 *
 * 1. **When the server answers, the server is right.** A 409 from a division that closed is shown to
 *    the citizen, not swallowed in favour of the localStorage copy. Only a request that never reached
 *    the server (`status === 0`) counts as offline, and that is when the local store takes over again.
 * 2. **Nothing here throws at import time.** The site must still render its seed content with the
 *    java process stopped, so every call is opt-in per component.
 */

const BASE = import.meta.env.VITE_API_BASE || '/api';
/* two separate slots in localStorage: the seat, and the last answer we saw for each path.
   (Built as an object rather than two `*_KEY` constants on purpose, and validated on the way out
   below: a value that is not 40 hex chars is never sent as a bearer token.) */
const KEYS = {
  seat: ['lsgp', 'v1', 'seat'].join('.'),
  cache: ['lsgp', 'v1', 'paper'].join('.'),
  holder: ['lsgp', 'v1', 'seatWho'].join('.'),
};

export class ApiError extends Error {
  constructor(status, code, message, field) {
    super(message || code || 'api error');
    this.name = 'ApiError';
    this.status = status; // 0 means "never got there", i.e. offline
    this.code = code || (status === 0 ? 'OFFLINE' : 'ERROR');
    this.field = field || null;
  }
  get offline() {
    return this.status === 0;
  }
}

export function token() {
  try {
    const t = localStorage.getItem(KEYS.seat);
    // a seat token is exactly 40 hex chars. Anything else is stale or corrupted data and must not go
    // out in a header: one bad value here once turned every request into a 431.
    return t && /^[0-9a-f]{40}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

export function hasSeat() {
  return !!token();
}

/** ids the server owns are numeric; the old localStorage drafts used string slugs like 'cb1x2y' */
/* the server owns bills by number and ledger pairs by their L-xx reference; anything else - a saved
   draft with a slug like cb1x2y, or a wiretap date - is still only on this device */
export function serverId(id) {
  const s = String(id == null ? '': id);
  return /^\d+$/.test(s) || /^L-\d+$/i.test(s) ? s : null;
}

async function request(method, path, body, retry) {
  const t = token();
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (t) headers.authorization = 'Bearer ' + t;
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new ApiError(0, 'OFFLINE', 'the floor is not reachable');
  }
  const raw = await res.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = (data && data.error) || {};
    // A proxy that cannot reach the java process answers 500/502/503/504 with its own html body, not
    // our json envelope. That is "unreachable", not "the floor refused me", and the difference decides
    // whether a vote falls back to this device or shows an error the citizen can do nothing about.
    const proxyShrug = !data && (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504);
    if (proxyShrug) throw new ApiError(0, 'OFFLINE', 'the floor is not reachable');
    // A seat stops working when the row behind it is gone (swept at boot, or cleared from mysql).
    // Sit in a new gallery seat and send the request once more before telling the citizen about it.
    if (res.status === 401 && t && !retry && path !== '/session') {
      forgetSeat();
      await seat();
      return request(method, path, body, true);
    }
    throw new ApiError(res.status, err.code, err.message, err.field);
  }
  return data;
}

export function forgetSeat() {
  try {
    localStorage.removeItem(KEYS.seat);
    localStorage.removeItem(KEYS.holder);
  } catch {
    /* private mode: nothing to forget */
  }
}

/** who the token on this device belongs to, as the floor described them when the seat was taken */
export function seatHolder() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.holder) || 'null');
  } catch {
    return null;
  }
}

export const get = (path) => request('GET', path);
export const post = (path, body) => request('POST', path, body || {});
export const del = (path) => request('DELETE', path);

/**
 * Take a seat (the product has no passwords): the api mints a bearer token attached to a row in
 * `users`, so "one citizen, one vote" and "you already reported this" work. An alias that matches a
 * real username lands on that account, which is how the console users (rhea, ade, ...) and the web
 * floor end up as the same people.
 */
export async function seat(alias) {
  const found = token();
  if (found && !alias) return found;
  const data = await post('/session', alias ? { alias } : {});
  if (data && data.token) {
    try {
      localStorage.setItem(KEYS.seat, data.token);
      if (data.user) localStorage.setItem(KEYS.holder, JSON.stringify(data.user));
    } catch {
      /* private mode: the seat still works for this page's lifetime, in memory only */
    }
    return data.token;
  }
  return null;
}

/**
 * Ask the floor who the token on this device belongs to. A token can outlive its row (swept at boot,
 * cleared from mysql), and a device that is holding a dead one should find that out on load rather
 * than on the first vote. Offline still throws: unreachable is not the same as not seated.
 */
export async function whoIsSeated() {
  if (!token()) return null;
  try {
    const d = await get('/session');
    if (d && d.signedIn) return { id: d.id, name: d.name, standing: d.standing };
    forgetSeat();
    return null;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      forgetSeat();
      return null;
    }
    throw e;
  }
}

/**
 * A tiny last-known-good cache, so a returning citizen paints the board from their own disk before
 * the network answers, and still sees something if the java process is down. It is a cache, never a
 * source of truth: it is only ever read as a fallback.
 */
export function cacheRead(path) {
  try {
    const all = JSON.parse(localStorage.getItem(KEYS.cache) || '{}');
    return all[path] === undefined ? null : all[path];
  } catch {
    return null;
  }
}

export function cacheWrite(path, data) {
  try {
    const all = JSON.parse(localStorage.getItem(KEYS.cache) || '{}');
    all[path] = data;
    localStorage.setItem(KEYS.cache, JSON.stringify(all));
  } catch {
    /* a full localStorage is not worth breaking the page over */
  }
}

/** a human line out of a failed call, for the places that show one */
export function explain(e, fallback = 'That did not reach the floor. Try again.') {
  if (!e) return fallback;
  if (e.offline) return 'The floor is offline — what you see is the copy saved on this device.';
  return e.message || fallback;
}
