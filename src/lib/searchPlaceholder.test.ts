import { describe, expect, it } from 'vitest';
import { goals } from '../data/goals';
import { featuredKnowledgeTitles, pickKnowledgePlaceholder } from './searchPlaceholder';

describe('随机知识点占位', () => {
  it('每个目标 4 个候选，共 12 个且都真实存在', () => {
    const titles = featuredKnowledgeTitles(goals);
    expect(titles).toHaveLength(12);
    const allTitles = new Set(goals.flatMap((goal) => goal.nodes.map((node) => node.title)));
    for (const title of titles) {
      expect(allTitles.has(title)).toBe(true);
    }
  });

  it('可以稳定注入随机值', () => {
    const titles = featuredKnowledgeTitles(goals);
    expect(pickKnowledgePlaceholder(goals, () => 0)).toBe(titles[0]);
    expect(pickKnowledgePlaceholder(goals, () => 0.9999)).toBe(titles[titles.length - 1]);
  });

  it('空目标时回退到 AI 大模型', () => {
    expect(pickKnowledgePlaceholder([], () => 0.5)).toBe('AI 大模型');
  });
});
