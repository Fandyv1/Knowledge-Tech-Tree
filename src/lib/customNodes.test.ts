import { describe, expect, it } from 'vitest';
import { goals } from '../data/goals';
import type { KnowledgeNode } from '../types';
import { mergeCustomNodes, recentCustomNodes } from './customNodes';

const goal = goals[0];

function customNode(overrides: Partial<KnowledgeNode> = {}): KnowledgeNode {
  return {
    id: 'custom-test-1',
    title: '自定义测试节点',
    category: goal.categories[0].id,
    summary: '一个用于测试的自定义节点',
    why: '验证合并逻辑',
    description: ['第一段'],
    purposes: ['验证星图合并'],
    resources: [
      { title: '示例', type: 'article', url: 'https://example.com' },
    ],
    zhihuKeywords: ['测试'],
    prerequisites: [],
    ...overrides,
  };
}

describe('mergeCustomNodes', () => {
  it('把自定义节点合并进对应星图', () => {
    const merged = mergeCustomNodes(goals, [
      { goalId: goal.id, node: customNode() },
    ]);
    const target = merged.find((item) => item.id === goal.id);
    expect(target?.nodes).toHaveLength(goal.nodes.length + 1);
    expect(target?.nodes.at(-1)?.title).toBe('自定义测试节点');
  });

  it('跳过未知星图与未知分类', () => {
    const merged = mergeCustomNodes(goals, [
      { goalId: 'not-a-goal', node: customNode({ id: 'custom-a' }) },
      { goalId: goal.id, node: customNode({ id: 'custom-b', category: 'nope' }) },
    ]);
    expect(merged).toEqual(goals);
  });

  it('跳过与内置节点重复的 id', () => {
    const merged = mergeCustomNodes(goals, [
      { goalId: goal.id, node: customNode({ id: goal.nodes[0].id }) },
    ]);
    expect(merged).toEqual(goals);
  });

  it('不修改原始 goals 数组', () => {
    const before = goal.nodes.length;
    mergeCustomNodes(goals, [{ goalId: goal.id, node: customNode() }]);
    expect(goal.nodes).toHaveLength(before);
  });
});

describe('recentCustomNodes', () => {
  it('按创建时间倒序截断', () => {
    const records = [
      { goalId: goal.id, node: customNode({ id: 'custom-1' }), createdAt: '2024-01-01' },
      { goalId: goal.id, node: customNode({ id: 'custom-2' }), createdAt: '2024-03-01' },
      { goalId: goal.id, node: customNode({ id: 'custom-3' }), createdAt: '2024-02-01' },
    ];
    expect(recentCustomNodes(records, 2).map((record) => record.node.id)).toEqual([
      'custom-2',
      'custom-3',
    ]);
  });
});
