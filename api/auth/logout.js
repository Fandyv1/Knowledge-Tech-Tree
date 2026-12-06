import {
  SESSION_COOKIE,
  STATE_COOKIE,
  clearCookie,
  isHttps,
  json,
} from '../_lib/vercel-auth.js';

export default function handler(request, response) {
  if (request.method !== 'POST') {
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    });
  }
  const secure = isHttps(request);
  json(
    response,
    200,
    { ok: true },
    {
      'Set-Cookie': [
        clearCookie(SESSION_COOKIE, secure),
        clearCookie(STATE_COOKIE, secure),
      ],
    },
  );
}
