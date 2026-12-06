/**
 * 自定义节点的 JSON 文件存储。
 *
 * 设计取舍：不引入数据库，与内置节点保持一致，仍然是一条条 JSON 记录。
 * 本地 Node / 可写磁盘主机可以直接落盘；Vercel Functions 的文件系统只读，
 * 写入会抛出 READ_ONLY_STORAGE，由上层返回明确提示。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const DEFAULT_FILE = path.join(process.cwd(), 'data', 'custom-nodes.json');
export const CUSTOM_NODES_FILE =
  process.env.KTT_CUSTOM_NODES_FILE || DEFAULT_FILE;

const GOAL_IDS = new Set(['ai-llm', 'python-data', 'math-exam']);
const GOAL_CATEGORIES = new Map([
  ['ai-llm', new Set(['math', 'programming', 'ml', 'llm-core', 'engineering', 'practice', 'multimodal', 'inference'])],
  ['python-data', new Set(['py-basics', 'data-tools', 'stats', 'viz', 'business'])],
  ['math-exam', new Set(['calc', 'linear', 'prob', 'methods', 'exam'])],
]);
const RESOURCE_TYPES = new Set(['article', 'video', 'course', 'book', 'doc', 'paper']);
const MAX_NODES = 500;

export class CustomNodeError extends Error {
  constructor(message, { status = 400, code = 'INVALID_NODE' } = {}) {
    super(message);
    this.name = 'CustomNodeError';
    this.status = status;
    this.code = code;
  }
}

function asString(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function asStringArray(value, { min = 0, max = 20, itemMax = 200 } = {}) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const item of value) {
    const text = asString(item, itemMax);
    if (text) result.push(text);
    if (result.length >= max) break;
  }
  if (result.length < min) {
    throw new CustomNodeError(`至少需要 ${min} 条内容。`);
  }
  return result;
}

function normalizeResources(value) {
  if (!Array.isArray(value)) {
    throw new CustomNodeError('学习素材必须是数组。');
  }
  const resources = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const title = asString(item.title, 80);
    const url = asString(item.url, 500);
    const note = asString(item.note, 120);
    const type = asString(item.type, 20);
    if (!title && !url) continue;
    if (!title) throw new CustomNodeError('每条素材都需要标题。');
    if (!/^https?:\/\//i.test(url)) {
      throw new CustomNodeError(`素材「${title}」的链接需要以 http:// 或 https:// 开头。`);
    }
    resources.push({
      title,
      type: RESOURCE_TYPES.has(type) ? type : 'article',
      url,
      ...(note ? { note } : {}),
    });
    if (resources.length >= 10) break;
  }
  if (!resources.length) throw new CustomNodeError('至少添加一条学习素材。');
  return resources;
}

function normalizeNode(input, id, goalId) {
  if (!input || typeof input !== 'object') {
    throw new CustomNodeError('缺少节点内容。');
  }

  const title = asString(input.title, 40);
  const summary = asString(input.summary, 80);
  const why = asString(input.why, 60);
  const category = asString(input.category, 40);
  if (title.length < 2) throw new CustomNodeError('标题至少 2 个字。');
  if (summary.length < 4) throw new CustomNodeError('摘要至少 4 个字。');
  if (!why) throw new CustomNodeError('请填写「为什么学」。');
  if (!category) throw new CustomNodeError('请选择分类。');
  if (!GOAL_CATEGORIES.get(goalId)?.has(category)) {
    throw new CustomNodeError('分类不属于所选星图。');
  }

  const description = asStringArray(input.description, {
    min: 1,
    max: 8,
    itemMax: 2000,
  });
  const purposes = asStringArray(input.purposes, { min: 1, max: 10, itemMax: 300 });
  const zhihuKeywords = asStringArray(input.zhihuKeywords, {
    min: 1,
    max: 5,
    itemMax: 40,
  });
  const prerequisites = Array.isArray(input.prerequisites)
    ? Array.from(
        new Set(
          input.prerequisites
            .map((item) => asString(item, 80))
            .filter(Boolean),
        ),
      ).slice(0, 16)
    : [];

  return {
    id,
    title,
    category,
    summary,
    why,
    description,
    purposes,
    resources: normalizeResources(input.resources),
    zhihuKeywords,
    prerequisites,
  };
}

export function readStore() {
  if (!existsSync(CUSTOM_NODES_FILE)) {
    return { nodes: [] };
  }
  try {
    const raw = readFileSync(CUSTOM_NODES_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.nodes)) return { nodes: [] };
    return { nodes: data.nodes };
  } catch (error) {
    if (error?.code === 'ENOENT') return { nodes: [] };
    throw new CustomNodeError('自定义节点文件无法解析。', {
      status: 500,
      code: 'STORE_CORRUPT',
    });
  }
}

export function listCustomNodes() {
  return readStore().nodes;
}

function writeStore(store) {
  const dir = path.dirname(CUSTOM_NODES_FILE);
  const temp = `${CUSTOM_NODES_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(temp, `${JSON.stringify({ nodes: store.nodes }, null, 2)}\n`, 'utf8');
    renameSync(temp, CUSTOM_NODES_FILE);
  } catch (error) {
    if (error?.code === 'EROFS' || error?.code === 'EACCES' || error?.code === 'EPERM') {
      throw new CustomNodeError(
        '当前托管的文件系统只读，无法写入 JSON。请部署到可写的 Node 主机。',
        { status: 503, code: 'READ_ONLY_STORAGE' },
      );
    }
    throw error;
  }
}

export function buildCustomNode(
  input,
  { authorName = '', existingNodes = [] } = {},
) {
  if (!input || typeof input !== 'object') {
    throw new CustomNodeError('缺少请求内容。');
  }
  const goalId = asString(input.goalId, 40);
  if (!GOAL_IDS.has(goalId)) {
    throw new CustomNodeError('未知的学习目标。');
  }
  if (existingNodes.length >= MAX_NODES) {
    throw new CustomNodeError('自定义节点数量已达上限。', {
      status: 429,
      code: 'TOO_MANY_NODES',
    });
  }

  const id = `custom-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  if (existingNodes.some((record) => record?.node?.id === id)) {
    throw new CustomNodeError('节点 id 冲突，请重试。', {
      status: 409,
      code: 'ID_CONFLICT',
    });
  }

  const node = normalizeNode(input.node, id, goalId);
  return {
    goalId,
    node,
    createdAt: new Date().toISOString(),
    ...(authorName ? { authorName: asString(authorName, 60) } : {}),
  };
}

export function addCustomNode(input, { authorName = '' } = {}) {
  const store = readStore();
  const record = buildCustomNode(input, {
    authorName,
    existingNodes: store.nodes,
  });

  store.nodes.push(record);
  writeStore(store);
  return record;
}

/** 删除自定义节点；作者名匹配时只允许作者删除。 */
export function removeCustomNode(id, { authorName = '' } = {}) {
  const store = readStore();
  const index = store.nodes.findIndex((record) => record?.node?.id === id);
  if (index < 0) {
    throw new CustomNodeError('没有找到这个自定义节点。', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  const record = store.nodes[index];
  if (authorName && record.authorName && record.authorName !== authorName) {
    throw new CustomNodeError('只能删除自己新增的节点。', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  store.nodes.splice(index, 1);
  writeStore(store);
  return record;
}
