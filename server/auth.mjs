/**
 * 知乎 OAuth（Authorization Code）服务端逻辑。
 *
 * 约束（来自知乎开放平台现行协议）：
 * - app_key 只在服务端使用，绝不进入前端。
 * - 授权回调用的是 `authorization_code`，换 token 的表单字段仍是 `code`。
 * - 回调可能不返回 state，因此 stateVerified 只能如实标记，不能宣称标准 CSRF。
 * - 没有 refresh token / 撤销 / 解绑；token 过期后需要重新授权。
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';

export const AUTHORIZE_URL = 'https://openapi.zhihu.com/authorize';
export const TOKEN_URL = 'https://openapi.zhihu.com/access_token';
export const USER_URL = 'https://openapi.zhihu.com/user';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export function createSession() {
  return {
    id: null,
    token: null,
    expiresAt: null,
    profile: null,
    profileTriedAt: null,
    state: null,
    stateVerified: null,
    next: '/',
    error: null,
  };
}

/** 只允许站内路径，避免开放重定向。 */
export function safeNext(value) {
  if (typeof value !== 'string') return '/';
  const next = value.trim();
  if (!next.startsWith('/') || next.startsWith('//')) return '/';
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return '/';
  return next.slice(0, 300);
}

/** 在站内路径后追加查询参数，保留原有 query。 */
export function appendQuery(path, params) {
  const url = new URL(safeNext(path), 'https://placeholder.local');
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return `${url.pathname}${url.search}`;
}

/** 回调地址优先级：环境变量 → 配置 → 由请求 Host 推导。本机地址一律返回 null。 */
export function callbackUri(config, request, env = process.env) {
  const fixed = env.ZHIHU_OAUTH_REDIRECT_URI || config?.oauth?.redirectUri;
  if (fixed) return String(fixed);
  const headers = request?.headers ?? {};
  const rawHost = headers['x-forwarded-host'] || headers.host;
  const host = Array.isArray(rawHost) ? rawHost[0] : rawHost;
  if (!host) return null;
  const plainHost = String(host).split(',')[0].trim();
  if (!plainHost || /^(127\.|localhost|\[?::1\]?|0\.0\.0\.0)/i.test(plainHost)) return null;
  const rawProto = headers['x-forwarded-proto'] || 'https';
  const proto = String(Array.isArray(rawProto) ? rawProto[0] : rawProto).split(',')[0].trim();
  return `${proto === 'http' ? 'http' : 'https'}://${plainHost}/auth/callback`;
}

export function buildAuthorizeUrl({ appId, redirectUri, state }) {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('app_id', appId);
  url.searchParams.set('response_type', 'code');
  if (state) url.searchParams.set('state', state);
  return url.toString();
}

export function parseCallback(searchParams) {
  const get = (key) => searchParams.get(key) || '';
  return {
    code: get('authorization_code') || get('code'),
    state: get('state'),
    error: get('error') || get('error_code'),
  };
}

function pickString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function pickHttpsUrl(...values) {
  const value = pickString(...values);
  return value && /^https:\/\//i.test(value) ? value : null;
}

/** 兼容 /user 可能出现的几种包装与字段命名，拿不到就返回 null，不猜身份。 */
export function profileFromPayload(payload) {
  const candidates = [
    payload?.data?.user,
    payload?.data?.user_info,
    payload?.data?.profile,
    payload?.data?.me,
    payload?.data,
    payload?.user,
    payload?.me,
    payload?.Data?.User,
    payload?.Data?.UserInfo,
    payload?.Data?.Profile,
    payload?.Data,
    payload,
  ];
  const source = candidates.find(
    (item) => item && typeof item === 'object' && !Array.isArray(item),
  );
  if (!source) return null;

  const avatar =
    source.avatar_url ||
    source.avatarUrl ||
    source.AvatarUrl ||
    source.AvatarURL ||
    source.avatar_large ||
    source.avatarLarge ||
    source.avatar_path ||
    source.avatarPath ||
    source.AvatarPath ||
    (typeof source.avatar === 'string' ? source.avatar : source.avatar?.url) ||
    (typeof source.Avatar === 'string' ? source.Avatar : source.Avatar?.url) ||
    null;

  const profile = {
    name: pickString(
      source.name,
      source.Name,
      source.fullname,
      source.fullName,
      source.Fullname,
      source.nickname,
      source.Nickname,
      source.nick_name,
      source.NickName,
      source.user_name,
      source.UserName,
      source.display_name,
      source.DisplayName,
    ),
    avatarUrl: pickHttpsUrl(avatar),
    headline: pickString(
      source.headline,
      source.Headline,
      source.description,
      source.Description,
      source.bio,
      source.Bio,
    ),
    url: pickHttpsUrl(
      source.url,
      source.Url,
      source.URL,
      source.profile_url,
      source.profileUrl,
      source.ProfileUrl,
      source.web_url,
      source.WebUrl,
    ),
  };

  if (!profile.name && !profile.avatarUrl) return null;
  return profile;
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms).unref?.();
  return controller.signal;
}

function messageFrom(payload, fallback) {
  const data = payload?.data ?? payload?.Data;
  const text =
    (typeof data === 'string' ? data : null) ||
    data?.message ||
    data?.Message ||
    payload?.message ||
    payload?.Message ||
    payload?.error_description ||
    fallback;
  return String(text).slice(0, 160);
}

function accessTokenFrom(payload) {
  return (
    payload?.access_token ||
    payload?.accessToken ||
    payload?.data?.access_token ||
    payload?.data?.accessToken ||
    payload?.Data?.access_token ||
    payload?.Data?.AccessToken ||
    null
  );
}

function expiresInFrom(payload) {
  const value =
    payload?.expires_in ??
    payload?.expiresIn ??
    payload?.data?.expires_in ??
    payload?.Data?.expires_in;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function createAuth({
  config = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const appId = String(env.ZHIHU_OAUTH_APP_ID || config.appId || '').trim();
  const appKey = String(env.ZHIHU_OAUTH_APP_KEY || '').trim();
  const accessSecret = String(env.ZHIHU_ACCESS_SECRET || '').trim();

  if (typeof fetchImpl !== 'function') {
    throw new Error('当前 Node 运行时不支持 fetch，请使用 Node 18+');
  }

  function configured(request) {
    return Boolean(appId && appKey && callbackUri(config, request, env));
  }

  function status(session, request) {
    if (session.expiresAt && session.expiresAt <= now()) {
      session.token = null;
      session.profile = null;
      session.error = {
        code: 'TOKEN_EXPIRED',
        message: '授权已过期，请重新登录。',
      };
    }
    const callback = callbackUri(config, request, env);
    return {
      configured: Boolean(appId && appKey && callback),
      credentialsConfigured: Boolean(appId && appKey),
      appId: appId || null,
      callbackConfigured: Boolean(callback),
      redirectUri: callback,
      authorized: Boolean(session.token),
      profile: session.profile,
      profileAvailable: Boolean(accessSecret),
      expiresAt: session.expiresAt ? new Date(session.expiresAt).toISOString() : null,
      reason: session.error,
    };
  }

  function start(session, request, nextRaw) {
    const callback = callbackUri(config, request, env);
    if (!appId) throw new AuthError('APP_ID_MISSING', '未配置知乎 app_id');
    if (!appKey) throw new AuthError('APP_KEY_MISSING', '未配置知乎 app_key');
    if (!callback) {
      throw new AuthError(
        'DEPLOYMENT_REQUIRED',
        '本地地址无法完成知乎登录，请部署到公网 HTTPS 域名后再试',
      );
    }
    const state = randomBytes(24).toString('base64url');
    session.state = state;
    session.next = safeNext(nextRaw);
    session.error = null;
    return buildAuthorizeUrl({ appId, redirectUri: callback, state });
  }

  async function exchangeToken(code, request) {
    const callback = callbackUri(config, request, env);
    if (!callback) throw new AuthError('DEPLOYMENT_REQUIRED', '缺少公网回调地址');
    const form = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      grant_type: 'authorization_code',
      redirect_uri: callback,
      code,
    });
    let response;
    try {
      response = await fetchImpl(TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
        signal: timeoutSignal(15000),
      });
    } catch {
      throw new AuthError('NETWORK', '连接知乎开放平台失败');
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      throw new AuthError('TOKEN_FAILED', '知乎返回了无法解析的令牌响应');
    }
    const token = accessTokenFrom(payload);
    if (!token) {
      throw new AuthError('TOKEN_FAILED', messageFrom(payload, '未获得 OAuth access_token'));
    }
    return { token, expiresIn: expiresInFrom(payload) };
  }

  async function fetchProfile(token) {
    if (!accessSecret) return null;
    const attempts = [
      {
        Authorization: ['Bearer', token].join(' '),
      },
      {
        Authorization: ['Bearer', accessSecret].join(' '),
        'X-OAuth-Token': token,
      },
      {
        Authorization: token,
      },
    ];
    for (const headers of attempts) {
      try {
        const response = await fetchImpl(USER_URL, {
          headers: {
            ...headers,
            'X-Request-Timestamp': String(Math.floor(now() / 1000)),
            Accept: 'application/json',
          },
          signal: timeoutSignal(5000),
        });
        if (!response.ok) continue;
        const profile = profileFromPayload(await response.json());
        if (profile) return profile;
      } catch {
        // 尝试下一种鉴权头组合
      }
    }
    return null;
  }

  async function refreshProfile(session) {
    if (!session.token) return null;
    if (session.profile) return session.profile;
    session.profileTriedAt = now();
    session.profile = await fetchProfile(session.token);
    return session.profile;
  }

  /** 仅用于诊断：不返回 token / Access Secret，只返回 HTTP 状态与字段名。 */
  async function debugProfile(session) {
    if (!session.token) return { tokenPresent: false };
    if (!accessSecret) return { tokenPresent: true, accessSecret: false };
    try {
      const response = await fetchImpl(USER_URL, {
        headers: {
          Authorization: ['Bearer', session.token].join(' '),
          'X-Request-Timestamp': String(Math.floor(now() / 1000)),
          Accept: 'application/json',
        },
        signal: timeoutSignal(5000),
      });
      const text = await response.text();
      let payload = null;
      try {
        payload = JSON.parse(text);
      } catch {
        // ignore
      }
      return {
        tokenPresent: true,
        accessSecret: true,
        userStatus: response.status,
        code: payload?.code ?? null,
        message:
          typeof payload?.message === 'string'
            ? payload.message.slice(0, 200)
            : typeof payload?.data === 'string'
              ? payload.data.slice(0, 200)
              : null,
        keys: payload && typeof payload === 'object' ? Object.keys(payload) : [],
        dataKeys:
          payload?.data && typeof payload.data === 'object'
            ? Object.keys(payload.data)
            : [],
        profile: payload ? profileFromPayload(payload) : null,
      };
    } catch (error) {
      return { tokenPresent: true, accessSecret: true, error: error?.message || 'fetch failed' };
    }
  }

  async function callback(session, request, url) {
    const { code, state, error } = parseCallback(url.searchParams);
    if (error) throw new AuthError('AUTHORIZATION_DENIED', '用户取消或拒绝了授权');
    if (!code) throw new AuthError('CODE_MISSING', '回调缺少 authorization_code');
    if (state) {
      if (!session.state || !safeEqual(state, session.state)) {
        throw new AuthError('STATE_MISMATCH', '授权回调校验失败，请重新登录');
      }
      session.stateVerified = true;
    } else {
      // 知乎现行回调不保证回传 state，只能记录事实。
      session.stateVerified = false;
    }

    const { token, expiresIn } = await exchangeToken(code, request);
    session.token = token;
    session.expiresAt = expiresIn ? now() + expiresIn * 1000 : null;
    session.profile = await fetchProfile(token);
    session.state = null;
    session.error = null;
    return { next: safeNext(session.next), profile: session.profile };
  }

  function record(session, error) {
    session.error = {
      code: String(error?.code || 'OAUTH_FAILED'),
      message: String(error?.message || '登录失败').slice(0, 200),
    };
  }

  function logout(session) {
    session.token = null;
    session.expiresAt = null;
    session.profile = null;
    session.state = null;
    session.stateVerified = null;
    session.error = null;
  }

  return {
    appId,
    configured,
    status,
    start,
    callback,
    refreshProfile,
    debugProfile,
    record,
    logout,
    _hasAccessSecret: Boolean(accessSecret),
  };
}
