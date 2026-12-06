import { useFavorites } from './FavoritesProvider';
import StarIcon from './StarIcon';

interface FavoriteButtonProps {
  goalId: string;
  nodeId: string;
  title: string;
  /** corner：星图节点右上角；inline：详情页标题右侧。 */
  variant?: 'corner' | 'inline';
}

/** 收藏星标；点击不触发节点跳转。 */
export default function FavoriteButton({
  goalId,
  nodeId,
  title,
  variant = 'corner',
}: FavoriteButtonProps) {
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(goalId, nodeId);
  const inline = variant === 'inline';

  return (
    <button
      type="button"
      className={inline ? 'favorite-inline shrink-0 self-start' : 'favorite-star nodrag nopan'}
      data-active={active}
      aria-pressed={active}
      aria-label={active ? `取消收藏「${title}」` : `收藏「${title}」`}
      title={active ? '取消收藏' : '收藏这个知识点'}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(goalId, nodeId);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <StarIcon filled={active} size={inline ? 14 : 12} />
      {inline && <span>{active ? '已收藏' : '收藏'}</span>}
    </button>
  );
}
