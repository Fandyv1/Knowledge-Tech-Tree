import type { Category, KnowledgeNode, LearningGoal } from '../types';

export const FAVORITES_KEY = 'ktt:favorites:v1';
const MAX_ITEMS = 500;

export interface FavoriteEntry {
  goalId: string;
  nodeId: string;
  addedAt: number;
}

export interface FavoriteGroupItem {
  entry: FavoriteEntry;
  node: KnowledgeNode;
  category: Category | null;
}

export interface FavoriteGroup {
  goal: LearningGoal;
  items: FavoriteGroupItem[];
}

const keyOf = (goalId: string, nodeId: string) => `${goalId}::${nodeId}`;

/** 宽松解析：损坏的 JSON、旧字段、重复项都不会让页面崩掉。 */
export function parseFavorites(raw: string | null): FavoriteEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const seen = new Set<string>();
  const result: FavoriteEntry[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const goalId = typeof record.goalId === 'string' ? record.goalId : '';
    const nodeId = typeof record.nodeId === 'string' ? record.nodeId : '';
    if (!goalId || !nodeId) continue;
    const key = keyOf(goalId, nodeId);
    if (seen.has(key)) continue;
    seen.add(key);
    const addedAt =
      typeof record.addedAt === 'number' && Number.isFinite(record.addedAt)
        ? record.addedAt
        : 0;
    result.push({ goalId, nodeId, addedAt });
    if (result.length >= MAX_ITEMS) break;
  }
  return result;
}

export function serializeFavorites(items: FavoriteEntry[]): string {
  return JSON.stringify(items.slice(0, MAX_ITEMS));
}

export function isFavorited(
  items: FavoriteEntry[],
  goalId: string,
  nodeId: string,
): boolean {
  return items.some((item) => item.goalId === goalId && item.nodeId === nodeId);
}

/** 新增放最前，列表天然按收藏时间倒序。 */
export function toggleFavorite(
  items: FavoriteEntry[],
  goalId: string,
  nodeId: string,
  now = Date.now(),
): FavoriteEntry[] {
  const exists = isFavorited(items, goalId, nodeId);
  if (exists) {
    return items.filter((item) => !(item.goalId === goalId && item.nodeId === nodeId));
  }
  return [{ goalId, nodeId, addedAt: now }, ...items].slice(0, MAX_ITEMS);
}

export function groupFavorites(
  items: FavoriteEntry[],
  goals: LearningGoal[],
): FavoriteGroup[] {
  const byGoal = new Map<string, Map<string, FavoriteEntry>>();
  for (const item of items) {
    let nodes = byGoal.get(item.goalId);
    if (!nodes) {
      nodes = new Map();
      byGoal.set(item.goalId, nodes);
    }
    nodes.set(item.nodeId, item);
  }

  const groups: FavoriteGroup[] = [];
  for (const goal of goals) {
    const entries = byGoal.get(goal.id);
    if (!entries) continue;
    const itemsOfGoal: FavoriteGroupItem[] = [];
    for (const entry of entries.values()) {
      const node = goal.nodes.find((candidate) => candidate.id === entry.nodeId);
      if (!node) continue;
      const category =
        goal.categories.find((candidate) => candidate.id === node.category) ?? null;
      itemsOfGoal.push({ entry, node, category });
    }
    if (!itemsOfGoal.length) continue;
    itemsOfGoal.sort((a, b) => b.entry.addedAt - a.entry.addedAt);
    groups.push({ goal, items: itemsOfGoal });
  }
  return groups;
}

function storageOrNull(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadFavorites(storage: Storage | null = storageOrNull()): FavoriteEntry[] {
  if (!storage) return [];
  try {
    return parseFavorites(storage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

export function saveFavorites(
  items: FavoriteEntry[],
  storage: Storage | null = storageOrNull(),
): void {
  if (!storage) return;
  try {
    storage.setItem(FAVORITES_KEY, serializeFavorites(items));
  } catch {
    // 隐私模式或配额不足时保持内存态，不打断交互。
  }
}
