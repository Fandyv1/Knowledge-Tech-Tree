import {
  addCustomNode,
  CustomNodeError,
  listCustomNodes,
  removeCustomNode,
} from '../server/custom-nodes.mjs';
import {
  addBlobNode,
  blobConfigured,
  listBlobNodes,
  removeBlobNode,
} from '../server/custom-nodes-blob.mjs';
import { json, readSession } from './_lib/vercel-auth.js';

async function readJsonBody(request) {
  if (request.body && typeof request.body === 'object' && !Buffer.isBuffer(request.body)) {
    return request.body;
  }
  if (Buffer.isBuffer(request.body)) {
    return JSON.parse(request.body.toString('utf8'));
  }
  if (typeof request.body === 'string') {
    return JSON.parse(request.body);
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_000_000) {
      throw new CustomNodeError('请求体过大。', { status: 413, code: 'BODY_TOO_LARGE' });
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export default async function handler(request, response) {
  try {
    if (request.method === 'GET') {
      const blob = blobConfigured();
      const nodes = blob ? await listBlobNodes() : listCustomNodes();
      return json(response, 200, { ok: true, nodes, storage: blob ? 'blob' : 'file' });
    }

    if (request.method === 'POST') {
      const session = readSession(request);
      if (
        !session?.token ||
        (session.expiresAt && session.expiresAt <= Date.now())
      ) {
        return json(response, 401, {
          ok: false,
          error: { code: 'UNAUTHORIZED', message: '请先登录知乎。' },
        });
      }

      const body = await readJsonBody(request);
      const record = blobConfigured()
        ? await addBlobNode(body, { authorName: session.profile?.name || '' })
        : addCustomNode(body, { authorName: session.profile?.name || '' });
      return json(response, 201, { ok: true, record });
    }

    if (request.method === 'DELETE') {
      const session = readSession(request);
      if (
        !session?.token ||
        (session.expiresAt && session.expiresAt <= Date.now())
      ) {
        return json(response, 401, {
          ok: false,
          error: { code: 'UNAUTHORIZED', message: '请先登录知乎。' },
        });
      }
      const url = new URL(request.url || '/', 'https://placeholder.local');
      const id = url.searchParams.get('id') || '';
      if (!id) {
        return json(response, 400, {
          ok: false,
          error: { code: 'INVALID_ID', message: '缺少节点 id。' },
        });
      }
      const authorName = session.profile?.name || '';
      const record = blobConfigured()
        ? await removeBlobNode(id, { authorName })
        : removeCustomNode(id, { authorName });
      return json(response, 200, { ok: true, record });
    }

    response.setHeader('Allow', 'GET, POST, DELETE');
    return json(response, 405, {
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: '只支持 GET / POST / DELETE。' },
    });
  } catch (error) {
    if (error instanceof CustomNodeError) {
      return json(response, error.status, {
        ok: false,
        error: { code: error.code, message: error.message },
      });
    }
    if (error instanceof SyntaxError) {
      return json(response, 400, {
        ok: false,
        error: { code: 'INVALID_JSON', message: '请求体不是合法 JSON。' },
      });
    }
    console.error('[custom-nodes]', error);
    return json(response, 500, {
      ok: false,
      error: { code: 'INTERNAL', message: '保存失败，请稍后再试。' },
    });
  }
}
