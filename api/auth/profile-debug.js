import { authFor, json, readSession } from '../_lib/vercel-auth.js';

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '只支持 GET。' },
    });
  }

  const session = readSession(request);
  if (!session?.token) {
    return json(response, 401, {
      ok: false,
      error: { code: 'UNAUTHORIZED', message: '请先登录知乎。' },
    });
  }

  const auth = authFor();
  const result = await auth.debugProfile(session);
  return json(response, 200, { ok: true, ...result });
}
