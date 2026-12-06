import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  FAVORITES_KEY,
  isFavorited,
  loadFavorites,
  parseFavorites,
  saveFavorites,
  toggleFavorite,
  type FavoriteEntry,
} from '../lib/favorites';

interface FavoritesValue {
  items: FavoriteEntry[];
  count: number;
  isFavorite: (goalId: string, nodeId: string) => boolean;
  toggle: (goalId: string, nodeId: string) => void;
}

const FavoritesContext = createContext<FavoritesValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FavoriteEntry[]>(() => loadFavorites());

  // 跨标签页同步；同标签页由 toggle 直接更新状态。
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY || event.key === null) {
        setItems(parseFavorites(event.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = useCallback((goalId: string, nodeId: string) => {
    setItems((prev) => {
      const next = toggleFavorite(prev, goalId, nodeId);
      saveFavorites(next);
      return next;
    });
  }, []);

  const isFavorite = useCallback(
    (goalId: string, nodeId: string) => isFavorited(items, goalId, nodeId),
    [items],
  );

  const value = useMemo<FavoritesValue>(
    () => ({ items, count: items.length, isFavorite, toggle }),
    [items, isFavorite, toggle],
  );

  return (
    <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesValue {
  const value = useContext(FavoritesContext);
  if (!value) throw new Error('useFavorites 必须在 FavoritesProvider 内使用');
  return value;
}
