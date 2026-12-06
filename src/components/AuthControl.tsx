import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { loginHref } from '../lib/auth';
import { useAuth } from '../hooks/useAuth';
import { useFavorites } from './FavoritesProvider';

interface AuthControlProps {
  /** 紧凑模式：用于星图页与详情页的顶栏。 */
  compact?: boolean;
}

interface MenuPosition {
  top: number;
  right: number;
}

export default function AuthControl({ compact = false }: AuthControlProps) {
  const { status, offline, signOut } = useAuth();
  const { count } = useFavorites();
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return;
    }

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuHeight = 260;
      setMenuPosition({
        top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - menuHeight)),
        right: Math.max(8, window.innerWidth - rect.right),
      });
    };

    updatePosition();

    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const closeOnScroll = () => setOpen(false);

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', closeOnScroll, true);
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', closeOnScroll, true);
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!status) {
    return (
      <span
        className="inline-flex h-8 items-center"
        aria-label="正在读取知乎登录状态"
      >
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-paper-500" />
      </span>
    );
  }

  const setupIssue = offline
    ? {
        label: '登录未连接',
        title: '没有连接到登录服务（当前可能是纯静态预览）',
      }
    : !status.credentialsConfigured
      ? {
          label: '登录未配置',
          title: '登录服务尚未配置：需要 app_id 与 app_key',
        }
      : !status.configured
        ? {
            label: '需部署后登录',
            title: '本地地址无法完成知乎授权，部署到公网 HTTPS 域名后即可登录',
          }
        : null;

  if (setupIssue) {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 text-paper-500" title={setupIssue.title}>
        <span className="h-1.5 w-1.5 rounded-full bg-ember-400/60" aria-hidden="true" />
        <span className={`micro ${compact ? 'hidden md:inline' : 'hidden sm:inline'}`}>
          {setupIssue.label}
        </span>
      </span>
    );
  }

  if (!status.authorized) {
    return (
      <a
        href={loginHref()}
        className="btn h-8 gap-1.5 px-2.5 text-[12px]"
        title="使用知乎账号登录"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-gold-400" aria-hidden="true" />
        登录知乎
      </a>
    );
  }

  const profile = status.profile;
  const name = profile?.name || '知乎用户';
  const initial = name.slice(0, 1).toUpperCase();

  const menu =
    open && menuPosition
      ? createPortal(
          <div
            ref={menuRef}
            className="w-56 border border-white/15 bg-ink-900 p-3 shadow-2xl"
            style={{
              position: 'fixed',
              top: menuPosition.top,
              right: menuPosition.right,
              zIndex: 1000,
            }}
            role="menu"
            aria-label="知乎账号菜单"
          >
            <p className="micro">ZHIHU CONNECTED</p>
            <p className="mt-1 truncate font-serif text-[13px] text-paper-100">{name}</p>
            {profile?.headline && (
              <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-paper-400">
                {profile.headline}
              </p>
            )}
            {!status.profileAvailable && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-paper-500">
                未配置 Access Secret，只显示登录状态
              </p>
            )}

            <div className="mt-2.5 flex flex-col gap-1 border-t border-white/10 pt-2">
              <Link
                to="/me"
                className="btn-link justify-between px-1 py-1 text-[12px]"
                onClick={() => setOpen(false)}
                role="menuitem"
              >
                <span>用户中心</span>
                <span className="mono text-[10px] tracking-[0.12em] text-paper-500">
                  {count} 收藏
                </span>
              </Link>
              {profile?.url && (
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-link px-1 py-1 text-[12px]"
                  role="menuitem"
                >
                  打开知乎主页 ↗
                </a>
              )}
              <button
                type="button"
                className="btn-link px-1 py-1 text-left text-[12px]"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                role="menuitem"
              >
                退出登录
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="flex h-8 items-center gap-2 border border-white/15 bg-white/[0.03] px-1.5 pr-2 text-paper-200 transition-colors hover:border-gold-400/45"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title={`已登录：${name}`}
      >
        {profile?.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt=""
            className="h-6 w-6 rounded-full border border-white/15 object-cover"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-400/20 font-serif text-[11px] text-gold-200">
            {initial}
          </span>
        )}
        <span
          className={`max-w-[7rem] truncate text-[12px] tracking-[0.02em] ${
            compact ? 'hidden md:inline' : 'hidden sm:inline'
          }`}
        >
          {name}
        </span>
        <span className="micro text-paper-500" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>

      {menu}
    </div>
  );
}
