import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const REASON_TEXT: Record<string, string> = {
  APP_ID_MISSING: '登录服务缺少 app_id，请联系维护者。',
  APP_KEY_MISSING: '登录服务缺少 app_key，请联系维护者。',
  DEPLOYMENT_REQUIRED: '本地地址无法完成知乎登录，请使用公网部署地址。',
  CODE_MISSING: '授权没有完成，请重试。',
  STATE_MISMATCH: '登录校验未通过，请重试。',
  AUTHORIZATION_DENIED: '你取消了知乎授权。',
  TOKEN_FAILED: '换取授权失败，请重试。',
  NETWORK: '连接知乎失败，请检查网络后重试。',
};

interface ToastMessage {
  kind: 'success' | 'error';
  text: string;
}

export default function AuthToast() {
  const location = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState<ToastMessage | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const oauth = params.get('oauth');
    if (!oauth) return;

    if (oauth === 'success') {
      setMessage({ kind: 'success', text: '已登录知乎账号' });
    } else {
      const reason = params.get('reason') || '';
      setMessage({
        kind: 'error',
        text: REASON_TEXT[reason] || '登录失败，请重试。',
      });
    }

    params.delete('oauth');
    params.delete('reason');
    const query = params.toString();
    navigate(`${location.pathname}${query ? `?${query}` : ''}`, {
      replace: true,
      state: location.state,
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 8000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (!message) return null;
  const success = message.kind === 'success';

  return (
    <div
      className={`fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 border px-4 py-2.5 shadow-2xl backdrop-blur-md ${
        success
          ? 'border-gold-400/40 bg-ink-900/96 text-paper-100'
          : 'border-ember-400/45 bg-ink-900/96 text-paper-200'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            success ? 'bg-gold-400' : 'bg-ember-400'
          }`}
          aria-hidden="true"
        />
        <span className="text-[12.5px] tracking-[0.02em]">{message.text}</span>
        <button
          type="button"
          className="micro text-paper-500 transition-colors hover:text-paper-200"
          onClick={() => setMessage(null)}
          aria-label="关闭提示"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
