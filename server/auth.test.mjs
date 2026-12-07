import { describe, expect, it } from 'vitest';
import {
  AuthError,
  appendQuery,
  buildAuthorizeUrl,
  callbackUri,
  createAuth,
  createSession,
  parseCallback,
  profileFromPayload,
  safeNext,
  TOKEN_URL,
  USER_URL,
} from './auth.mjs';

const request = {
  headers: { host: 'atlas.example.com', 'x-forwarded-proto': 'https' },
};

function fakeFetch(calls, { token = 'tok_123', expires = 3600, user } = {}) {
  return async (url, options = {}) => {
    calls.push({ url, options });
    if (url === TOKEN_URL) {
      return new Response(JSON.stringify({ access_token: token, expires_in: expires }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === USER_URL) {
      return new Response(
        JSON.stringify(
          user ?? {
            data: {
              uid: '1234567890123456789',
              hash_id: 'kai',
              fullname: 'Kai',
              avatar_path: 'https://pic.example.com/a.png',
              headline: '在知乎学习',
              url: 'https://www.zhihu.com/people/kai',
            },
          },
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`unexpected ${url}`);
  };
}

describe('safeNext', () => {
  it('keeps in-site paths and drops open redirects', () => {
    expect(safeNext('/tree/ai-llm?focus=rag')).toBe('/tree/ai-llm?focus=rag');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/a\nb')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });

  it('caps very long paths', () => {
    expect(safeNext(`/${'a'.repeat(500)}`).length).toBe(300);
  });
});

describe('appendQuery', () => {
  it('keeps existing query parameters', () => {
    expect(appendQuery('/tree/ai-llm?focus=rag', { oauth: 'success' })).toBe(
      '/tree/ai-llm?focus=rag&oauth=success',
    );
  });

  it('adds a question mark when there is no query', () => {
    expect(appendQuery('/', { oauth: 'error', reason: 'CODE_MISSING' })).toBe(
      '/?oauth=error&reason=CODE_MISSING',
    );
  });
});

describe('callbackUri', () => {
  it('derives https callback from forwarded headers', () => {
    expect(callbackUri({}, request, {})).toBe('https://atlas.example.com/auth/callback');
  });

  it('refuses local addresses so login only works after deployment', () => {
    expect(callbackUri({}, { headers: { host: 'localhost:4173' } }, {})).toBe(null);
    expect(callbackUri({}, { headers: { host: '127.0.0.1:4173' } }, {})).toBe(null);
  });

  it('prefers the explicit redirect override', () => {
    expect(
      callbackUri({}, request, { ZHIHU_OAUTH_REDIRECT_URI: 'https://fixed.example/auth/callback' }),
    ).toBe('https://fixed.example/auth/callback');
  });
});

describe('authorize url and callback parsing', () => {
  it('builds the authorize url', () => {
    const url = new URL(
      buildAuthorizeUrl({ appId: '1028', redirectUri: 'https://a.example/auth/callback', state: 's1' }),
    );
    expect(url.origin).toBe('https://openapi.zhihu.com');
    expect(url.searchParams.get('app_id')).toBe('1028');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('state')).toBe('s1');
  });

  it('accepts authorization_code first and falls back to code', () => {
    expect(parseCallback(new URLSearchParams('authorization_code=a&code=b&state=s')).code).toBe('a');
    expect(parseCallback(new URLSearchParams('code=b')).code).toBe('b');
  });
});

describe('profileFromPayload', () => {
  it('reads the nested user object', () => {
    expect(profileFromPayload({ data: { user: { name: 'Kai', avatar_url: 'https://a/b.png' } } })).toEqual({
      name: 'Kai',
      avatarUrl: 'https://a/b.png',
      headline: null,
      url: null,
    });
  });

  it('returns null when identity fields are absent', () => {
    expect(profileFromPayload({ data: { id: 1 } })).toBe(null);
  });
});

describe('createAuth login flow', () => {
  it('completes token exchange and profile fetch', async () => {
    const calls = [];
    let clock = 1_000_000;
    const auth = createAuth({
      config: { appId: '1028', oauth: { redirectUri: null } },
      env: { ZHIHU_OAUTH_APP_KEY: 'secret-key', ZHIHU_ACCESS_SECRET: 'access-secret' },
      fetchImpl: fakeFetch(calls),
      now: () => clock,
    });

    const session = createSession();
    const authorize = auth.start(session, request, '/tree/ai-llm?focus=rag');
    expect(authorize).toContain('app_id=1028');
    expect(authorize).toContain('state=');
    expect(session.next).toBe('/tree/ai-llm?focus=rag');

    const callbackUrl = new URL(
      `https://atlas.example.com/auth/callback?authorization_code=code_1&state=${session.state}`,
    );
    const result = await auth.callback(session, request, callbackUrl);

    expect(result.next).toBe('/tree/ai-llm?focus=rag');
    expect(result.profile?.name).toBe('Kai');
    expect(session.token).toBe('tok_123');
    expect(session.stateVerified).toBe(true);
    expect(session.expiresAt).toBe(clock + 3_600_000);

    const tokenCall = calls.find((call) => call.url === TOKEN_URL);
    const form = new URLSearchParams(tokenCall.options.body);
    expect(form.get('code')).toBe('code_1');
    expect(form.get('app_key')).toBe('secret-key');
    expect(form.get('redirect_uri')).toBe('https://atlas.example.com/auth/callback');

    const userCall = calls.find((call) => call.url === USER_URL);
    expect(userCall.options.headers.Authorization).toBe('Bearer tok_123');
    expect(userCall.options.headers['X-OAuth-Token']).toBeUndefined();

    const status = auth.status(session, request);
    expect(status.configured).toBe(true);
    expect(status.authorized).toBe(true);
    expect(status.profileAvailable).toBe(true);

    auth.logout(session);
    expect(auth.status(session, request).authorized).toBe(false);
  });

  it('expires the session and reports TOKEN_EXPIRED', async () => {
    let clock = 1_000_000;
    const auth = createAuth({
      config: { appId: '1028' },
      env: { ZHIHU_OAUTH_APP_KEY: 'k', ZHIHU_ACCESS_SECRET: 's' },
      fetchImpl: fakeFetch([], { expires: 60 }),
      now: () => clock,
    });
    const session = createSession();
    auth.start(session, request, '/');
    await auth.callback(
      session,
      request,
      new URL(`https://atlas.example.com/auth/callback?authorization_code=c&state=${session.state}`),
    );
    expect(auth.status(session, request).authorized).toBe(true);
    clock += 61_000;
    const status = auth.status(session, request);
    expect(status.authorized).toBe(false);
    expect(status.reason?.code).toBe('TOKEN_EXPIRED');
  });

  it('marks stateVerified false when Zhihu omits state', async () => {
    const auth = createAuth({
      config: { appId: '1028' },
      env: { ZHIHU_OAUTH_APP_KEY: 'k', ZHIHU_ACCESS_SECRET: 's' },
      fetchImpl: fakeFetch([]),
    });
    const session = createSession();
    auth.start(session, request, '/');
    await auth.callback(
      session,
      request,
      new URL('https://atlas.example.com/auth/callback?authorization_code=c'),
    );
    expect(session.stateVerified).toBe(false);
    expect(session.token).toBe('tok_123');
  });

  it('rejects a mismatched state', async () => {
    const auth = createAuth({
      config: { appId: '1028' },
      env: { ZHIHU_OAUTH_APP_KEY: 'k' },
      fetchImpl: fakeFetch([]),
    });
    const session = createSession();
    auth.start(session, request, '/');
    await expect(
      auth.callback(
        session,
        request,
        new URL('https://atlas.example.com/auth/callback?authorization_code=c&state=wrong'),
      ),
    ).rejects.toMatchObject({ code: 'STATE_MISMATCH' });
  });

  it('refuses to start from a local host', () => {
    const auth = createAuth({
      config: { appId: '1028' },
      env: { ZHIHU_OAUTH_APP_KEY: 'k' },
      fetchImpl: fakeFetch([]),
    });
    expect(() => auth.start(createSession(), { headers: { host: 'localhost:4173' } }, '/')).toThrow(
      AuthError,
    );
  });

  it('turns a token error payload into TOKEN_FAILED', async () => {
    const auth = createAuth({
      config: { appId: '1028' },
      env: { ZHIHU_OAUTH_APP_KEY: 'k' },
      fetchImpl: async () =>
        new Response(JSON.stringify({ data: { message: 'bad code' } }), { status: 200 }),
    });
    const session = createSession();
    auth.start(session, request, '/');
    await expect(
      auth.callback(
        session,
        request,
        new URL(`https://atlas.example.com/auth/callback?authorization_code=c&state=${session.state}`),
      ),
    ).rejects.toMatchObject({ code: 'TOKEN_FAILED' });
  });
});
