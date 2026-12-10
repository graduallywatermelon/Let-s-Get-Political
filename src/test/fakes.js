

import { KEYS } from '../store/api';

export const SEAT_TOKEN = 'ab'.repeat(20);
export const OTHER_SEAT = 'c'.repeat(40);

export const USER = { id: '7', username: 'rhea.m', name: 'Rhea', standing: 'Delegate for Portugal', admin: false };

export function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined || body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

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

export function pendingFetch() {
  return () => new Promise(() => {});
}

export function downFetch() {
  return async () => {
    throw new TypeError('Failed to fetch');
  };
}

export function seatBody(token = SEAT_TOKEN, user = USER) {
  return { token, user };
}

export function whoBody(user = USER) {
  return { signedIn: true, id: user.id, username: user.username, name: user.name, standing: user.standing };
}

export function signedIn(token = SEAT_TOKEN, user = USER) {
  localStorage.setItem(KEYS.seat, token);
  localStorage.setItem(KEYS.holder, JSON.stringify(user));
  return token;
}
