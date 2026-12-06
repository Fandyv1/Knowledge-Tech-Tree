import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { goals } from '../data/goals';
import { groupFavorites } from '../lib/favorites';
import { useFavorites } from './FavoritesProvider';
import StarIcon from './StarIcon';

/** 顶栏收藏入口：按星图分组，点击条目回到对应节点。 */
export default function FavoritesMenu() {
  const { items, count } = useFavorites();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const groups = useMemo(() => groupFavorites(items, goals), [items]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className={`flex h-8 items-center gap-1.5 border px-2 transition-colors ${
          count > 0
            ? 'border-gold-400/35 bg-gold-400/[0.06] text-gold-300 hover:border-gold-400/60'
            : 'border-white/15 bg-white/[0.03] text-paper-400 hover:border-white/30 hover:text-paper-200'
        }`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`收藏夹，共 ${count} 个知识点`}
        title="收藏夹"
        onClick={() => setOpen((value) => !value)}
      >
        <StarIcon filled={count > 0} size={12} />
        <span className="mono text-[10px] tracking-[0.12em]">{count}</span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[19rem] max-w-[calc(100vw-2rem)] border border-white/15 bg-ink-900/98 shadow-2xl backdrop-blur-md"
          role="menu"
          aria-label="收藏夹"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="micro">FAVORITES</span>
            <span className="micro text-paper-500">{count} SAVED</span>
          </div>

          {groups.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <StarIcon size={20} className="mx-auto text-paper-500" />
              <p className="mt-2 text-[12.5px] text-paper-300">还没有收藏</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-paper-500">
                在星图里点节点右上角的星标，
                <br />
                就能把它收进这里。
              </p>
            </div>
          ) : (
            <div className="max-h-[min(60vh,28rem)] overflow-y-auto p-2">
              {groups.map(({ goal, items: groupItems }) => (
                <section key={goal.id} className="mb-1 last:mb-0">
                  <p
                    className="micro sticky top-0 z-10 bg-ink-900/98 px-1 py-1.5 text-paper-500"
                    style={{ textTransform: 'none' }}
                  >
                    {goal.title} · {groupItems.length}
                  </p>
                  <div className="flex flex-col">
                    {groupItems.map(({ entry, node, category }) => (
                      <button
                        key={`${entry.goalId}:${entry.nodeId}`}
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2.5 px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.055]"
                        onClick={() => {
                          setOpen(false);
                          navigate(
                            `/tree/${goal.id}?focus=${encodeURIComponent(node.id)}`,
                          );
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: category?.color ?? 'rgba(239,234,222,0.4)' }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-serif text-[12.5px] tracking-[0.02em] text-paper-200">
                            {node.title}
                          </span>
                          <span
                            className="micro mt-0.5 block truncate"
                            style={{ textTransform: 'none' }}
                          >
                            {category?.name ?? '知识点'}
                          </span>
                        </span>
                        <span className="micro text-paper-500" aria-hidden="true">
                          ↗
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          <p className="border-t border-white/10 px-3 py-2 text-[10.5px] text-paper-500">
            收藏保存在本机浏览器，不读取知乎数据
          </p>
        </div>
      )}
    </div>
  );
}
