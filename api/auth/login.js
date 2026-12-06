import {
  appendQuery,
  createSession,
  safeNext,
} from '../../server/auth.mjs';
import {
  authFor,
  json,
  redirect,
  stateCookie,
} from '../_lib/vercel-auth.js';

export default function handler(request, response) {
  if (request.method !== 'GET') {
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    });
  }

  const url = new URL(request.url || '/', 'https://placeholder.local');
  const next = safeNext(url.searchParams.get('next') || '/');

  try {
    const auth = authFor();
    const session = createSession();
    const target = auth.start(session, request, next);
    return redirect(response, target, [stateCookie(session.state, session.next, request)]);
  } catch (error) {
    return redirect(
      response,
      appendQuery(next, { oauth: 'error', reason: error?.code || 'OAUTH_FAILED' }),
    );
  }
}
