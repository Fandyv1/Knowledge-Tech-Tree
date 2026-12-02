import type { KnowledgeNode, LearningGoal } from '../types';
import { buildGraphIndex } from './graph';
import { MATCH_THRESHOLD, normalize, scoreGoal } from './matchGoal';

export type SearchMatch =
  | { kind: 'goal'; goal: LearningGoal; score: number }
  | { kind: 'node'; goal: LearningGoal; node: KnowledgeNode; score: number };

/** 解析后的搜索目标：节点搜索会生成一张只含「自身 + 全部前置」的星图。 */
export interface SearchTarget {
  /** 节点所属的原始学习目标，用于路由与详情页 */
  baseGoal: LearningGoal;
  /** 命中的知识点；搜索学习目标时为 null */
  node: KnowledgeNode | null;
  /** 实际参与分析动画与星图渲染的目标（节点搜索时为前置子图） */
  goal: LearningGoal;
}

/**
 * 知识点打分：标题 > 知乎关键词 > 摘要。
 * 只使用用户明确要求的三类字段，避免弱相关结果过多。
 */
export function scoreNode(input: string, node: KnowledgeNode): number {
  const query = normalize(input);
  if (query.length === 0) return 0;

  const title = normalize(node.title);
  if (query === title) return 100;

  const longEnough = query.length >= 2;
  if (longEnough && title.includes(query)) return 80;
  if (longEnough && query.includes(title)) return 70;

  const keywords = node.zhihuKeywords.map((keyword) => normalize(keyword));
  if (keywords.some((keyword) => keyword === query)) return 65;
  if (longEnough && keywords.some((keyword) => keyword.includes(query))) return 55;
  if (longEnough && keywords.some((keyword) => query.includes(keyword) && keyword.length >= 2)) {
    return 50;
  }

  if (longEnough && normalize(node.summary).includes(query)) return 42;
  return 0;
}

/**
 * 统一匹配：学习目标与知识点一起打分。
 * 同分时目标优先；节点同分时优先更短的标题，再按目标顺序。
 */
export function matchSearch(
  input: string,
  goals: LearningGoal[],
): SearchMatch | null {
  let bestGoal: { goal: LearningGoal; score: number; order: number } | null = null;
  for (let order = 0; order < goals.length; order += 1) {
    const goal = goals[order];
    const score = scoreGoal(input, goal);
    if (score < MATCH_THRESHOLD) continue;
    if (!bestGoal || score > bestGoal.score) {
      bestGoal = { goal, score, order };
    }
  }

  let bestNode:
    | { goal: LearningGoal; node: KnowledgeNode; score: number; order: number }
    | null = null;
  for (let order = 0; order < goals.length; order += 1) {
    const goal = goals[order];
    for (const node of goal.nodes) {
      const score = scoreNode(input, node);
      if (score < MATCH_THRESHOLD) continue;
      const better =
        !bestNode ||
        score > bestNode.score ||
        (score === bestNode.score &&
          node.title.length < bestNode.node.title.length);
      if (better) bestNode = { goal, node, score, order };
    }
  }

  if (!bestGoal && !bestNode) return null;
  if (bestGoal && (!bestNode || bestGoal.score >= bestNode.score)) {
    return { kind: 'goal', goal: bestGoal.goal, score: bestGoal.score };
  }
  return {
    kind: 'node',
    goal: bestNode!.goal,
    node: bestNode!.node,
    score: bestNode!.score,
  };
}

/**
 * 生成「知识点 + 全部前置」的子图。
 * id 带上 node id，避免与完整星图的布局缓存/视口记忆互相覆盖。
 */
export function buildLineageGoal(
  goal: LearningGoal,
  nodeId: string,
): LearningGoal | null {
  const index = buildGraphIndex(goal);
  const node = index.byId.get(nodeId);
  if (!node) return null;

  const ids = new Set<string>([nodeId, ...(index.ancestors.get(nodeId) ?? [])]);
  const nodes = goal.nodes
    .filter((item) => ids.has(item.id))
    .map((item) => ({
      ...item,
      prerequisites: item.prerequisites.filter((id) => ids.has(id)),
    }));

  const usedCategories = new Set(nodes.map((item) => item.category));
  const categories = goal.categories.filter((category) =>
    usedCategories.has(category.id),
  );
  const ancestorCount = nodes.length - 1;

  return {
    ...goal,
    id: `${goal.id}::lineage::${nodeId}`,
    title: `${node.title} · 前置星图`,
    subtitle:
      ancestorCount > 0
        ? `从起点到「${node.title}」的 ${nodes.length} 个知识点，含 ${ancestorCount} 个前置`
        : `「${node.title}」是起点，无需前置知识`,
    aliases: [],
    searchHints: [node.title],
    categories,
    nodes,
  };
}

/** 把匹配结果转成分析/导航所需的目标。 */
export function buildSearchTarget(match: SearchMatch): SearchTarget {
  if (match.kind === 'goal') {
    return { baseGoal: match.goal, node: null, goal: match.goal };
  }

  return {
    baseGoal: match.goal,
    node: match.node,
    goal: buildLineageGoal(match.goal, match.node.id) ?? match.goal,
  };
}
