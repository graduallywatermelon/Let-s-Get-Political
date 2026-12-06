/**
 * Small stand-ins for the java floor. `fetch` is the only thing these tests replace: everything above
 * it (store/api.js, the hooks, the components) runs for real.
 */

import { KEYS } from '../store/api';

export const SEAT_TOKEN = 'ab'.repeat(20);
export const OTHER_SEAT = 'c'.repeat(40);

/** the account the floor says a token belongs to */
export const USER = { id: '7', username: 'rhea.m', name: 'Rhea', standing: 'Delegate for Portugal', admin: false };

/** what fetch resolves, in the shape store/api.js reads: status + a text body */
export function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined || body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

/**
 * A fetch that answers by "METHOD /path". Unmatched calls throw, so a test fails loudly instead of
 * passing on a request nobody meant to make.
 *
 *     fetch = router({ 'POST /api/session': () => reply(200, { token: SEAT_TOKEN }) })
 */
export function router(map) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : null;
    calls.push({ method, path, body, headers: init.headers || {} });
    const handler = map[method + ' ' + path];
    if (!handler) throw new Error('no route stubbed for ' + method + ' ' + path);
    const out = await handler(body, calls[calls.length - 1]);
    if (out instanceof Error) throw out;
    return out;
  };
  fn.calls = calls;
  fn.callsFor = (method, path) => calls.filter((c) => c.method === method && (path ? c.path === path : true));
  return fn;
}

/** a request that is simply still out there: nothing resolves, so nothing re-renders behind the test */
export function pendingFetch() {
  return () => new Promise(() => {});
}

/** a fetch that never answers: the floor is down, which is what "offline" means to this app */
export function downFetch() {
  return async () => {
    throw new TypeError('Failed to fetch');
  };
}

export function seatBody(token = SEAT_TOKEN, user = USER) {
  return { token, user };
}

/** what GET /api/session answers for a live token */
export function whoBody(user = USER) {
  return { signedIn: true, id: user.id, username: user.username, name: user.name, standing: user.standing };
}

/**
 * Put this device in the state a returning citizen is in: a token on file, and the person the floor
 * described when it was taken. The provider reads both synchronously, so a test can click a vote
 * button without waiting for the network.
 */
export function signedIn(token = SEAT_TOKEN, user = USER) {
  localStorage.setItem(KEYS.seat, token);
  localStorage.setItem(KEYS.holder, JSON.stringify(user));
  return token;
}
