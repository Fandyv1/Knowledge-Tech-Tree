import type { LearningGoal } from '../types';

/**
 * 输入框占位符的静态候选池：每个目标挑 4 个代表节点。
 * 存 id 而不是标题，节点改名后占位符仍能取到最新标题。
 */
const FEATURED_NODE_IDS: Record<string, string[]> = {
  'ai-llm': ['transformer', 'rag', 'sft', 'vllm-serving'],
  'python-data': ['pandas-dataframe', 'sql-joins', 'ab-testing', 'dashboard'],
  'math-exam': ['mean-value', 'eigenvalues', 'hypothesis', 'exam-papers'],
};

/** 收集候选池里真实存在的节点标题。 */
export function featuredKnowledgeTitles(goals: LearningGoal[]): string[] {
  const titles: string[] = [];
  for (const goal of goals) {
    const ids = FEATURED_NODE_IDS[goal.id] ?? [];
    for (const id of ids) {
      const node = goal.nodes.find((item) => item.id === id);
      if (node) titles.push(node.title);
    }
  }
  return titles;
}

/** 每次打开首页随机抽一个知识点；random 可注入，便于测试。 */
export function pickKnowledgePlaceholder(
  goals: LearningGoal[],
  random: () => number = Math.random,
): string {
  const titles = featuredKnowledgeTitles(goals);
  if (titles.length === 0) return 'AI 大模型';
  const index = Math.min(
    titles.length - 1,
    Math.max(0, Math.floor(random() * titles.length)),
  );
  return titles[index];
}
