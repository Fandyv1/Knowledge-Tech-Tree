/**
 * 知识科技树 · 独立 Node 服务
 *
 * - 托管 Vite 构建产物 dist/
 * - 提供知乎 OAuth 登录：/auth/login、/auth/callback
 * - 提供登录态接口：/api/auth/status、/api/auth/logout
 * - 0 第三方依赖，Node 18+ 即可运行
 */
import http from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import {
  appendQuery,
  callbackUri,
  createAuth,
  createSession,
  safeNext,
} from './server/auth.mjs';
import {
  addCustomNode,
  CustomNodeError,
  listCustomNodes,
} from './server/custom-nodes.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));

// 本地密钥：.env.local（已在 .gitignore 中），不覆盖已有环境变量。
const envFile = path.join(root, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}

let config = { projectName: 'knowledge-tech-tree', appId: '', port: 4173, oauth: { redirectUri: null } };
try {
  config = { ...config, ...JSON.parse(readFileSync(path.join(root, 'hackathon.config.json'), 'utf8')) };
  config.oauth = { redirectUri: null, ...(config.oauth || {}) };
} catch {
  console.warn('[auth] 未找到可用的 hackathon.config.json，使用默认配置');
}

const dist = path.join(root, 'dist');
const auth = createAuth({ config });
const sessions = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function baseHeaders(type = 'application/json; charset=utf-8') {
  return {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; " +
      "script-src 'self'; connect-src 'self'; font-src 'self' data:; base-uri 'none'; " +
      "frame-ancestors 'none'; form-action 'self'",
  };
}

function isSecure(request) {
  const proto = String(request.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https' || Boolean(request.socket.encrypted);
}

function parseCookies(request) {
  const map = new Map();
  for (const part of String(request.headers.cookie || '').split(';')) {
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

function sessionCookie(request, id) {
  const secure = isSecure(request) ? '; Secure' : '';
  return `ktt_session=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secure}`;
}

function sessionFor(request, response) {
  const cookies = parseCookies(request);
  const existing = cookies.get('ktt_session');
  let session = existing ? sessions.get(existing) : null;
  let created = false;
  if (!session) {
    session = createSession();
    session.id = randomBytes(24).toString('base64url');
    session.createdAt = Date.now();
    sessions.set(session.id, session);
    created = true;
  }
  if (created) response.setHeader('Set-Cookie', sessionCookie(request, session.id));
  return session;
}

/** 登录成功后换一个会话 ID，避免会话固定。 */
function rotateSession(request, response, session) {
  sessions.delete(session.id);
  session.id = randomBytes(24).toString('base64url');
  sessions.set(session.id, session);
  response.setHeader('Set-Cookie', sessionCookie(request, session.id));
}

function json(response, status, payload) {
  response.writeHead(status, baseHeaders());
  response.end(JSON.stringify(payload));
}

function redirect(response, location) {
  response.writeHead(302, {
    ...baseHeaders('text/plain; charset=utf-8'),
    Location: location,
  });
  response.end(`Redirecting to ${location}`);
}

async function readJsonBody(request) {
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
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new CustomNodeError('请求体不是合法 JSON。', {
      status: 400,
      code: 'INVALID_JSON',
    });
  }
}

function failurePage(message) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<title>服务尚未就绪</title>
<body style="background:#04050A;color:#EFEADE;font:15px/1.8 system-ui;padding:48px">
<h1 style="font-size:22px;color:#C9A96A">页面尚未构建</h1>
<p>${message}</p>
<p style="color:#7B776C">在项目根目录运行 <code>npm run build</code>，然后重新执行 <code>npm start</code>。</p>
</body></html>`;
}

function serveFile(request, response, filePath, cacheControl) {
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  response.writeHead(200, {
    ...baseHeaders(type),
    'Cache-Control': cacheControl,
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on('error', () => {
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
  stream.pipe(response);
}

async function handleStatic(request, response, pathname) {
  if (!existsSync(path.join(dist, 'index.html'))) {
    response.writeHead(503, baseHeaders('text/html; charset=utf-8'));
    response.end(
      failurePage('服务器正在运行，但还没有找到 <code>dist/index.html</code>。'),
    );
    return;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = '/';
  }
  const relative = decoded === '/' ? '/index.html' : decoded;
  const candidate = path.resolve(dist, `.${relative}`);
  const inside = candidate === dist || candidate.startsWith(dist + path.sep);

  if (inside && existsSync(candidate) && statSync(candidate).isFile()) {
    const immutable = relative.startsWith('/assets/');
    return serveFile(
      request,
      response,
      candidate,
      immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    );
  }

  // SPA history fallback：无扩展名的路由一律交给 index.html。
  if (!path.extname(relative)) {
    return serveFile(request, response, path.join(dist, 'index.html'), 'no-store');
  }

  response.writeHead(404, baseHeaders('text/plain; charset=utf-8'));
  response.end('Not Found');
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://placeholder.local');
  const { pathname } = url;

  try {
    if (pathname === '/api/health' && request.method === 'GET') {
      return json(response, 200, {
        ok: true,
        project: config.projectName,
        oauthConfigured: auth.configured(request),
      });
    }

    if (pathname === '/api/auth/status' && request.method === 'GET') {
      const session = sessionFor(request, response);
      if (
        session.token &&
        !session.profile &&
        auth._hasAccessSecret &&
        (!session.profileTriedAt || Date.now() - session.profileTriedAt > 10 * 60 * 1000)
      ) {
        await auth.refreshProfile(session);
      }
      return json(response, 200, { ok: true, ...auth.status(session, request) });
    }

    if (pathname === '/api/auth/logout' && request.method === 'POST') {
      const session = sessionFor(request, response);
      auth.logout(session);
      return json(response, 200, { ok: true });
    }

    if (pathname === '/auth/login' && request.method === 'GET') {
      const session = sessionFor(request, response);
      const nextRaw = url.searchParams.get('next') || '/';
      try {
        const target = auth.start(session, request, nextRaw);
        return redirect(response, target);
      } catch (error) {
        auth.record(session, error);
        return redirect(
          response,
          appendQuery(safeNext(nextRaw), {
            oauth: 'error',
            reason: error?.code || 'OAUTH_FAILED',
          }),
        );
      }
    }

    if (pathname === '/auth/callback' && request.method === 'GET') {
      const session = sessionFor(request, response);
      try {
        const result = await auth.callback(session, request, url);
        rotateSession(request, response, session);
        return redirect(
          response,
          appendQuery(result.next, { oauth: 'success' }),
        );
      } catch (error) {
        auth.record(session, error);
        return redirect(
          response,
          appendQuery(safeNext(session.next), {
            oauth: 'error',
            reason: error?.code || 'OAUTH_FAILED',
          }),
        );
      }
    }

    if (pathname === '/api/custom-nodes' && request.method === 'GET') {
      return json(response, 200, { ok: true, nodes: listCustomNodes() });
    }

    if (pathname === '/api/custom-nodes' && request.method === 'POST') {
      const session = sessionFor(request, response);
      if (
        !session.token ||
        (session.expiresAt && session.expiresAt <= Date.now())
      ) {
        return json(response, 401, {
          ok: false,
          error: { code: 'UNAUTHORIZED', message: '请先登录知乎。' },
        });
      }
      try {
        const body = await readJsonBody(request);
        const record = addCustomNode(body, {
          authorName: session.profile?.name || '',
        });
        return json(response, 201, { ok: true, record });
      } catch (error) {
        if (error instanceof CustomNodeError) {
          return json(response, error.status, {
            ok: false,
            error: { code: error.code, message: error.message },
          });
        }
        throw error;
      }
    }

    if (pathname.startsWith('/api/')) {
      return json(response, 404, {
        ok: false,
        error: { code: 'NOT_FOUND', message: '接口不存在' },
      });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json(response, 405, {
        ok: false,
        error: { code: 'METHOD_NOT_ALLOWED', message: '不支持的请求方法' },
      });
    }

    return handleStatic(request, response, pathname);
  } catch (error) {
    console.error('[server]', error?.message || error);
    if (!response.headersSent) {
      json(response, 500, {
        ok: false,
        error: { code: 'SERVER_ERROR', message: '服务器内部错误' },
      });
    } else {
      response.end();
    }
  }
});

const port = Number(process.env.PORT || config.port || 4173);
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

server.listen(port, host, () => {
  const probe = { headers: { host: 'example.com', 'x-forwarded-proto': 'https' } };
  console.log(
    `${config.projectName}: http://${host}:${port}/  (oauth ${
      auth.configured(probe) ? 'ready' : '未配置'
    })`,
  );
  console.log(`[auth] callback: ${callbackUri(config, { headers: {} }) || '按访问域名自动推导'}`);
});

const cleaner = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    const stale = now - (session.createdAt || 0) > 8 * 60 * 60 * 1000;
    if (stale) sessions.delete(id);
  }
}, 10 * 60 * 1000);
cleaner.unref?.();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
