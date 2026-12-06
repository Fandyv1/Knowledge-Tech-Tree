import { createSession } from '../../server/auth.mjs';
import {
  SESSION_COOKIE,
  authFor,
  clearCookie,
  isHttps,
  json,
  readSession,
  sessionCookie,
  statusPayload,
} from '../_lib/vercel-auth.js';

export default async function handler(request, response) {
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
  const forceProfileRefresh =
    new URL(request.url || '/', 'https://placeholder.local').searchParams.get(
      'refreshProfile',
    ) === '1';

  const headers = {};
  if (stored && session.expiresAt && session.expiresAt <= Date.now()) {
    headers['Set-Cookie'] = clearCookie(SESSION_COOKIE, isHttps(request));
  } else if (
    stored?.token &&
    !session.profile &&
    auth._hasAccessSecret &&
    (!session.expiresAt || session.expiresAt > Date.now()) &&
    (forceProfileRefresh ||
      !session.profileTriedAt ||
      Date.now() - session.profileTriedAt > 10 * 60 * 1000)
  ) {
    // 兼容登录时 Access Secret 尚未配置 / 资料接口瞬时失败的旧会话。
    const profile = await auth.refreshProfile(session);
    headers['Set-Cookie'] = sessionCookie(session, request);
    if (profile) {
      payload.profile = profile;
      payload.profileAvailable = true;
    }
  }
  json(response, 200, payload, headers);
}
