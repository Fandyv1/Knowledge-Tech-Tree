import { authFor, json } from './_lib/vercel-auth.js';

export default function handler(request, response) {
  if (request.method !== 'GET') {
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
    });
  }
  const auth = authFor();
  json(response, 200, {
    ok: true,
    project: 'knowledge-tech-tree',
    oauthConfigured: auth.configured(request),
    customNodesStorage:
      process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? 'blob' : 'file',
  });
}
