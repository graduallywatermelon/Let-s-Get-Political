

// /config.js is served next to the build, so the api address can change without a rebuild.
const RUNTIME = typeof window !== 'undefined' ? window.__API_BASE__ : '';
const BASE = RUNTIME || import.meta.env.VITE_API_BASE || '/api';

export const API_BASE = BASE;

export const KEYS = {
  seat: ['lsgp', 'v1', 'seat'].join('.'),
  cache: ['lsgp', 'v1', 'paper'].join('.'),
  holder: ['lsgp', 'v1', 'seatWho'].join('.'),
};

export class ApiError extends Error {
  constructor(status, code, message, field) {
    super(message || code || 'api error');
    this.name = 'ApiError';
    this.status = status;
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

    return t && /^[0-9a-f]{40}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

export function hasSeat() {
  return !!token();
}

export function serverId(id) {
  const s = String(id == null ? '': id);
  return /^\d+$/.test(s) || /^L-\d+$/i.test(s) ? s : null;
}

async function request(method, path, body) {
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

    const proxyShrug = !data && (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504);
    if (proxyShrug) throw new ApiError(0, 'OFFLINE', 'the floor is not reachable');

    if (res.status === 401 && t && !AUTH.includes(path.split('?')[0])) forgetSeat();
    throw new ApiError(res.status, err.code, err.message, err.field);
  }
  return data;
}

const AUTH = ['/session', '/accounts'];

export function forgetSeat() {
  try {
    localStorage.removeItem(KEYS.seat);
    localStorage.removeItem(KEYS.holder);
  } catch {

  }
}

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

function remember(data) {
  if (!data || !data.token) return null;
  try {
    localStorage.setItem(KEYS.seat, data.token);
    if (data.user) localStorage.setItem(KEYS.holder, JSON.stringify(data.user));
  } catch {

  }
  return data.user || null;
}

export async function signUp({ username, pass, name }) {
  return remember(await post('/accounts', { username, pass, name: name || '' }));
}

export async function signIn({ username, pass }) {
  return remember(await post('/session', { username, pass }));
}

export async function signOut() {
  try {
    await del('/session');
  } catch {

  }
  forgetSeat();
}

export async function whoIsSeated() {
  if (!token()) return null;
  try {
    const d = await get('/session');
    if (d && d.signedIn) return { id: d.id, username: d.username, name: d.name, standing: d.standing };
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

export function cacheRead(path) {
  try {
    const all = JSON.parse(localStorage.getItem(KEYS.cache) || '{}');
    return all[path] === undefined ? null : all[path];
  } catch {
    return null;
  }
}

export function dropPaper() {
  try {
    localStorage.removeItem(KEYS.cache);
  } catch {

  }
}

export function cacheWrite(path, data) {
  try {
    const all = JSON.parse(localStorage.getItem(KEYS.cache) || '{}');
    all[path] = data;
    localStorage.setItem(KEYS.cache, JSON.stringify(all));
  } catch {

  }
}

export function explain(e, fallback = 'That did not reach the floor. Try again.') {
  if (!e) return fallback;
  if (e.offline) return 'The floor is offline — what you see is the copy saved on this device.';
  return e.message || fallback;
}
