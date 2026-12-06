export interface ZhihuProfile {
  name: string | null;
  avatarUrl: string | null;
  headline: string | null;
  url: string | null;
}

export interface AuthReason {
  code: string;
  message: string;
}

export interface AuthStatus {
  configured: boolean;
  credentialsConfigured: boolean;
  callbackConfigured: boolean;
  authorized: boolean;
  profile: ZhihuProfile | null;
  profileAvailable: boolean;
  expiresAt: string | null;
  appId: string | null;
  redirectUri: string | null;
  reason: AuthReason | null;
}

export const EMPTY_AUTH_STATUS: AuthStatus = {
  configured: false,
  credentialsConfigured: false,
  callbackConfigured: false,
  authorized: false,
  profile: null,
  profileAvailable: false,
  expiresAt: null,
  appId: null,
  redirectUri: null,
  reason: null,
};

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const response = await fetch('/api/auth/status', {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`auth status ${response.status}`);
  const data = (await response.json()) as Partial<AuthStatus>;
  return {
    configured: Boolean(data.configured),
    credentialsConfigured: Boolean(data.credentialsConfigured),
    callbackConfigured: Boolean(data.callbackConfigured),
    authorized: Boolean(data.authorized),
    profile: data.profile ?? null,
    profileAvailable: Boolean(data.profileAvailable),
    expiresAt: data.expiresAt ?? null,
    appId: data.appId ?? null,
    redirectUri: data.redirectUri ?? null,
    reason: data.reason ?? null,
  };
}

export async function logoutZhihu(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error(`logout ${response.status}`);
}

/** 登录后回到当前页面，避免从星图跳到首页。 */
export function loginHref(): string {
  const next = `${window.location.pathname}${window.location.search}`;
  return `/auth/login?next=${encodeURIComponent(next)}`;
}
