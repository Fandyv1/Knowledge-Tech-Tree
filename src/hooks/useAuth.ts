import { useCallback, useEffect, useState } from 'react';
import {
  EMPTY_AUTH_STATUS,
  fetchAuthStatus,
  logoutZhihu,
  type AuthStatus,
} from '../lib/auth';

interface AuthState {
  status: AuthStatus | null;
  offline: boolean;
  signOut: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;

    const load = () => {
      fetchAuthStatus()
        .then((next) => {
          if (!alive) return;
          setStatus(next);
          setOffline(false);
        })
        .catch(() => {
          if (!alive) return;
          setStatus((current) => current ?? EMPTY_AUTH_STATUS);
          setOffline(true);
        });
    };

    load();

    // 在另一个标签页完成知乎授权后，回到本页时重新读取 Cookie。
    const onFocus = () => load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutZhihu();
    } catch {
      // 即使请求失败也把界面切回未登录，服务端会话最多 1 小时后过期。
    }
    setStatus((prev) =>
      prev
        ? { ...prev, authorized: false, profile: null, expiresAt: null, reason: null }
        : EMPTY_AUTH_STATUS,
    );
  }, []);

  return { status, offline, signOut };
}
