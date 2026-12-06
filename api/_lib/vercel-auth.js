import {
  createAuth,
  createSession,
} from '../../server/auth.mjs';
import { open, seal } from './session.js';

export const SESSION_COOKIE = 'ktt_session';
export const STATE_COOKIE = 'ktt_oauth';
const SESSION_MAX_AGE = 8 * 60 * 60;
const STATE_MAX_AGE = 10 * 60;

export function parseCookies(request) {
  const map = new Map();
  for (const part of String(request.headers?.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      map.set(key, decodeURIComponent(part.slice(index + 1).trim()));
    } catch {
      // 忽略无法解码的 cookie
    }
  }
  return map;
}

export function readCookie(request, name) {
  return parseCookies(request).get(name) || null;
}

export function isHttps(request) {
  const proto = String(request.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto !== 'http';
}

export function serializeCookie(name, value, { maxAge, secure }) {
  return `${name}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${
    secure ? '; Secure' : ''
  }`;
}

export function clearCookie(name, secure) {
  return `${name}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function json(response, status, payload, extraHeaders = {}) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [key, value] of Object.entries(extraHeaders)) {
    response.setHeader(key, value);
  }
  response.end(JSON.stringify(payload));
}

export function redirect(response, location, cookies = []) {
  response.statusCode = 302;
  response.setHeader('Location', location);
  response.setHeader('Cache-Control', 'no-store');
  if (cookies.length) response.setHeader('Set-Cookie', cookies);
  response.end();
}

export function authFor() {
  return createAuth({
    config: {
      appId: process.env.ZHIHU_OAUTH_APP_ID,
      oauth: { redirectUri: process.env.ZHIHU_OAUTH_REDIRECT_URI || null },
    },
    env: process.env,
  });
}

export function readSession(request) {
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return null;
  const data = open(raw);
  if (!data || typeof data.token !== 'string' || !data.token) return null;
  const session = createSession();
  session.token = data.token;
  session.expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : null;
  session.profile = data.profile && typeof data.profile === 'object' ? data.profile : null;
  session.profileTriedAt =
    typeof data.profileTriedAt === 'number' ? data.profileTriedAt : null;
  session.stateVerified = data.stateVerified ?? null;
  return session;
}

export function sessionCookie(session, request) {
  const value = seal({
    token: session.token,
    expiresAt: session.expiresAt,
    profile: session.profile,
    profileTriedAt: session.profileTriedAt,
    stateVerified: session.stateVerified,
  });
  return serializeCookie(SESSION_COOKIE, value, {
    maxAge: SESSION_MAX_AGE,
    secure: isHttps(request),
  });
}

export function stateCookie(state, next, request) {
  const value = seal({ state, next, ts: Date.now() });
  return serializeCookie(STATE_COOKIE, value, {
    maxAge: STATE_MAX_AGE,
    secure: isHttps(request),
  });
}

export function readState(request) {
  const raw = readCookie(request, STATE_COOKIE);
  if (!raw) return null;
  const data = open(raw);
  if (!data || typeof data.state !== 'string' || typeof data.next !== 'string') return null;
  if (typeof data.ts === 'number' && Date.now() - data.ts > STATE_MAX_AGE * 1000) return null;
  return data;
}

export function statusPayload(auth, session, request) {
  return { ok: true, ...auth.status(session, request) };
}
