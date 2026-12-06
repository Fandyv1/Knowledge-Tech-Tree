import {
  appendQuery,
  createSession,
  safeNext,
} from '../../server/auth.mjs';
import {
  STATE_COOKIE,
  authFor,
  clearCookie,
  isHttps,
  readState,
  redirect,
  sessionCookie,
} from '../_lib/vercel-auth.js';

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    return redirect(response, '/?oauth=error&reason=METHOD_NOT_ALLOWED');
  }

  const url = new URL(request.url || '/', 'https://placeholder.local');
  const state = readState(request);
  const secure = isHttps(request);
  let next = '/';

  try {
    if (!state) {
      throw Object.assign(new Error('登录会话已失效'), { code: 'STATE_MISSING' });
    }
    next = safeNext(state.next);
    const auth = authFor();
    const session = createSession();
    session.state = state.state;
    session.next = next;

    const result = await auth.callback(session, request, url);
    return redirect(
      response,
      appendQuery(result.next, { oauth: 'success' }),
      [sessionCookie(session, request), clearCookie(STATE_COOKIE, secure)],
    );
  } catch (error) {
    return redirect(
      response,
      appendQuery(next, { oauth: 'error', reason: error?.code || 'OAUTH_FAILED' }),
      [clearCookie(STATE_COOKIE, secure)],
    );
  }
}
