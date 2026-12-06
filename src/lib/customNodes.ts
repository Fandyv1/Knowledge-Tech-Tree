import type { KnowledgeNode, LearningGoal } from '../types';

/** 后端 data/custom-nodes.json 中的一条记录。 */
export interface CustomNodeRecord {
  goalId: string;
  node: KnowledgeNode;
  createdAt?: string;
  authorName?: string;
}

export interface CustomNodesResponse {
  ok: boolean;
  nodes?: CustomNodeRecord[];
  error?: { code?: string; message?: string };
}

/**
 * 把用户新增的节点合并进对应星图。
 * 数据来自后端，仍然保持“节点 + 前置边”的原始结构；
 * 重复 id、未知星图、未知类别一律跳过，避免坏数据打穿布局。
 */
export function mergeCustomNodes(
  base: LearningGoal[],
  records: CustomNodeRecord[],
): LearningGoal[] {
  if (!records.length) return base;

  const extras = new Map<string, KnowledgeNode[]>();
  for (const record of records) {
    if (!record || typeof record.goalId !== 'string') continue;
    const node = record.node;
    if (!node || typeof node.id !== 'string' || typeof node.title !== 'string') continue;
    const list = extras.get(record.goalId) ?? [];
    list.push(node);
    extras.set(record.goalId, list);
  }

  if (!extras.size) return base;

  return base.map((goal) => {
    const extraNodes = extras.get(goal.id);
    if (!extraNodes?.length) return goal;

    const ids = new Set(goal.nodes.map((node) => node.id));
    const categories = new Set(goal.categories.map((category) => category.id));
    const merged = [...goal.nodes];

    for (const node of extraNodes) {
      if (ids.has(node.id) || !categories.has(node.category)) continue;
      ids.add(node.id);
      merged.push({
        ...node,
        prerequisites: Array.isArray(node.prerequisites) ? node.prerequisites : [],
      });
    }

    return merged.length === goal.nodes.length ? goal : { ...goal, nodes: merged };
  });
}

/** 分组展示“最近添加”，不依赖作者字段，后端没有用户表。 */
export function recentCustomNodes(
  records: CustomNodeRecord[],
  limit = 6,
): CustomNodeRecord[] {
  return [...records]
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    .slice(0, limit);
}
