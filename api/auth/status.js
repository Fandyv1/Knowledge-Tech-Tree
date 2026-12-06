import { createSession } from '../../server/auth.mjs';
import {
  SESSION_COOKIE,
  authFor,
  clearCookie,
  isHttps,
  json,
  readSession,
  statusPayload,
} from '../_lib/vercel-auth.js';

export default function handler(request, response) {
  if (request.method !== 'GET') {
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    });
  }

  const auth = authFor();
  const stored = readSession(request);
  const session = stored ?? createSession();
  const payload = statusPayload(auth, session, request);

  const headers = {};
  if (stored && session.expiresAt && session.expiresAt <= Date.now()) {
    headers['Set-Cookie'] = clearCookie(SESSION_COOKIE, isHttps(request));
  }
  json(response, 200, payload, headers);
}
