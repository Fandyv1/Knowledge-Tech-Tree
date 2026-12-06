import { describe, expect, it } from 'vitest';
import type { LearningGoal } from '../types';
import {
  FAVORITES_KEY,
  groupFavorites,
  isFavorited,
  loadFavorites,
  parseFavorites,
  saveFavorites,
  serializeFavorites,
  toggleFavorite,
} from './favorites';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

function goal(id: string, title: string, nodeIds: string[]): LearningGoal {
  return {
    id,
    title,
    subtitle: '',
    aliases: [],
    searchHints: [],
    categories: [
      { id: 'cat', name: '分类', color: '#fff', colorSoft: '#000' },
    ],
    nodes: nodeIds.map((nodeId) => ({
      id: nodeId,
      title: nodeId.toUpperCase(),
      category: 'cat',
      summary: '',
      why: '',
      description: [],
      purposes: [],
      resources: [],
      zhihuKeywords: [],
      prerequisites: [],
    })),
  };
}

describe('parseFavorites', () => {
  it('returns [] for broken or non-array payloads', () => {
    expect(parseFavorites(null)).toEqual([]);
    expect(parseFavorites('not json')).toEqual([]);
    expect(parseFavorites('{"goalId":"a"}')).toEqual([]);
  });

  it('drops invalid and duplicate entries', () => {
    const raw = JSON.stringify([
      { goalId: 'g1', nodeId: 'n1', addedAt: 10 },
      { goalId: 'g1', nodeId: 'n1', addedAt: 20 },
      { goalId: '', nodeId: 'n2' },
      { goalId: 'g1', nodeId: 'n2' },
      null,
      'x',
    ]);
    expect(parseFavorites(raw)).toEqual([
      { goalId: 'g1', nodeId: 'n1', addedAt: 10 },
      { goalId: 'g1', nodeId: 'n2', addedAt: 0 },
    ]);
  });
});

describe('toggleFavorite', () => {
  it('adds to the front and removes on second toggle', () => {
    const first = toggleFavorite([], 'g1', 'n1', 100);
    expect(first).toEqual([{ goalId: 'g1', nodeId: 'n1', addedAt: 100 }]);
    expect(isFavorited(first, 'g1', 'n1')).toBe(true);

    const second = toggleFavorite(first, 'g1', 'n2', 200);
    expect(second.map((item) => item.nodeId)).toEqual(['n2', 'n1']);

    expect(toggleFavorite(second, 'g1', 'n1', 300)).toEqual([
      { goalId: 'g1', nodeId: 'n2', addedAt: 200 },
    ]);
  });

  it('keeps the same node in different goals independent', () => {
    const items = toggleFavorite([], 'g1', 'shared', 1);
    expect(toggleFavorite(items, 'g2', 'shared', 2)).toHaveLength(2);
    expect(isFavorited(items, 'g2', 'shared')).toBe(false);
  });
});

describe('groupFavorites', () => {
  it('groups by goal, resolves categories and sorts newest first', () => {
    const goals = [goal('g1', '目标一', ['a', 'b']), goal('g2', '目标二', ['c'])];
    const items = [
      { goalId: 'g2', nodeId: 'c', addedAt: 5 },
      { goalId: 'g1', nodeId: 'b', addedAt: 20 },
      { goalId: 'g1', nodeId: 'a', addedAt: 30 },
      { goalId: 'missing', nodeId: 'x', addedAt: 40 },
      { goalId: 'g1', nodeId: 'missing', addedAt: 50 },
    ];
    const groups = groupFavorites(items, goals);
    expect(groups.map((group) => group.goal.id)).toEqual(['g1', 'g2']);
    expect(groups[0].items.map((item) => item.node.id)).toEqual(['a', 'b']);
    expect(groups[0].items[0].category?.name).toBe('分类');
    expect(groups[1].items[0].node.id).toBe('c');
  });

  it('omits goals with no favorites', () => {
    expect(groupFavorites([], [goal('g1', '目标一', ['a'])])).toEqual([]);
  });
});

describe('storage helpers', () => {
  it('round-trips through a Storage-like object', () => {
    const storage = new MemoryStorage() as unknown as Storage;
    const items = [{ goalId: 'g1', nodeId: 'n1', addedAt: 42 }];
    saveFavorites(items, storage);
    expect(storage.getItem(FAVORITES_KEY)).toBe(serializeFavorites(items));
    expect(loadFavorites(storage)).toEqual(items);
  });

  it('survives a storage write failure', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    expect(() => saveFavorites([], storage)).not.toThrow();
    expect(loadFavorites(storage)).toEqual([]);
  });
});
