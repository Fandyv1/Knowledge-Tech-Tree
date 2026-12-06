import { useFavorites } from './FavoritesProvider';
import StarIcon from './StarIcon';

interface FavoriteButtonProps {
  goalId: string;
  nodeId: string;
  title: string;
}

/** 星图节点右上角的收藏星标；点击不触发节点跳转。 */
export default function FavoriteButton({ goalId, nodeId, title }: FavoriteButtonProps) {
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(goalId, nodeId);

  return (
    <button
      type="button"
      className="favorite-star nodrag nopan"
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
      <StarIcon filled={active} size={12} />
    </button>
  );
}
