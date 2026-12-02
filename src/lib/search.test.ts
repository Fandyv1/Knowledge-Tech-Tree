import { describe, expect, it } from 'vitest';
import { goals } from '../data/goals';
import { buildLineageGoal, matchSearch } from './search';

describe('统一搜索', () => {
  it('学习目标仍然优先', () => {
    const match = matchSearch('大模型', goals);
    expect(match?.kind).toBe('goal');
    expect(match?.goal.id).toBe('ai-llm');
  });

  it('能搜到具体知识点', () => {
    const match = matchSearch('Transformer 架构', goals);
    expect(match?.kind).toBe('node');
    if (match?.kind === 'node') {
      expect(match.node.id).toBe('transformer');
      expect(match.goal.id).toBe('ai-llm');
    }
  });

  it('用关键词命中知识点', () => {
    const match = matchSearch('大模型推理加速', goals);
    expect(match?.kind).toBe('node');
    if (match?.kind === 'node') {
      expect(match.node.id).toBe('vllm-serving');
    }
  });

  it('pandas 命中学习目标而不是同名节点', () => {
    const match = matchSearch('pandas', goals);
    expect(match?.kind).toBe('goal');
    expect(match?.goal.id).toBe('python-data');
  });

  it('完全没有匹配时返回 null', () => {
    expect(matchSearch('如何做红烧肉', goals)).toBeNull();
  });
});

describe('前置星图', () => {
  const aiLlm = goals[0]!;

  it('包含目标节点与全部祖先，不包含后代', () => {
    const lineage = buildLineageGoal(aiLlm, 'transformer');
    expect(lineage).not.toBeNull();
    const ids = new Set(lineage!.nodes.map((node) => node.id));
    expect(ids.has('transformer')).toBe(true);
    expect(ids.has('attention')).toBe(true);
    expect(ids.has('linear-algebra')).toBe(true);
    expect(ids.has('rlhf')).toBe(false);
    expect(lineage!.id).toContain('::lineage::');
  });

  it('类别只保留子图里实际出现的', () => {
    const lineage = buildLineageGoal(aiLlm, 'transformer')!;
    const used = new Set(lineage.nodes.map((node) => node.category));
    for (const category of lineage.categories) {
      expect(used.has(category.id)).toBe(true);
    }
  });

  it('不存在的节点返回 null', () => {
    expect(buildLineageGoal(aiLlm, 'not-exist')).toBeNull();
  });
});
