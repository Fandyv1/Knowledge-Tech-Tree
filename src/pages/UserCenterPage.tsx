import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useFavorites } from '../components/FavoritesProvider';
import { useGoals } from '../components/GoalsProvider';
import AuthControl from '../components/AuthControl';
import StarIcon from '../components/StarIcon';
import { loginHref } from '../lib/auth';
import { groupFavorites } from '../lib/favorites';
import { recentCustomNodes, type CustomNodeRecord } from '../lib/customNodes';
import type { ResourceType } from '../types';

const RESOURCE_TYPES: { value: ResourceType; label: string }[] = [
  { value: 'article', label: '文章' },
  { value: 'video', label: '视频' },
  { value: 'course', label: '课程' },
  { value: 'book', label: '书籍' },
  { value: 'doc', label: '文档' },
  { value: 'paper', label: '论文' },
];

interface ResourceDraft {
  title: string;
  type: ResourceType;
  url: string;
  note: string;
}

interface Draft {
  title: string;
  category: string;
  summary: string;
  why: string;
  description: string;
  purposes: string;
  keywords: string;
  prerequisites: string[];
  resources: ResourceDraft[];
}

const emptyResource = (): ResourceDraft => ({
  title: '',
  type: 'article',
  url: '',
  note: '',
});

const initialDraft = (): Draft => ({
  title: '',
  category: '',
  summary: '',
  why: '',
  description: '',
  purposes: '',
  keywords: '',
  prerequisites: [],
  resources: [emptyResource()],
});

function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitKeywords(value: string): string[] {
  return value
    .split(/[,，、\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function validateDraft(draft: Draft): string | null {
  if (!draft.category) return '请选择节点所属分类。';
  if (draft.title.trim().length < 2) return '标题至少 2 个字。';
  if (draft.title.trim().length > 40) return '标题最多 40 个字。';
  if (draft.summary.trim().length < 4) return '摘要至少 4 个字，用一句话说明它是什么。';
  if (draft.summary.trim().length > 80) return '摘要最多 80 个字。';
  if (draft.why.trim().length < 2) return '请补一句「为什么学」。';
  if (draft.why.trim().length > 60) return '「为什么学」最多 60 个字。';
  if (splitLines(draft.description).length === 0) return '至少写一段概述。';
  if (splitLines(draft.purposes).length === 0) return '至少写一条用途。';
  if (splitKeywords(draft.keywords).length === 0) return '至少写一个知乎搜索关键词。';
  if (splitKeywords(draft.keywords).length > 5) return '知乎关键词最多 5 个。';
  if (draft.prerequisites.length > 16) return '前置节点最多选 16 个。';

  const resources = draft.resources.filter(
    (resource) => resource.title.trim() || resource.url.trim(),
  );
  if (resources.length === 0) return '至少添加一条学习素材。';
  for (const resource of resources) {
    if (!resource.title.trim()) return '每条素材都需要标题。';
    if (!/^https?:\/\//i.test(resource.url.trim())) {
      return `素材「${resource.title.trim()}」的链接需要以 http:// 或 https:// 开头。`;
    }
  }
  return null;
}

export default function UserCenterPage() {
  const { goals, records, appendRecord } = useGoals();
  const { items, count, toggle } = useFavorites();
  const { status, offline } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [goalId, setGoalId] = useState('');
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [submitting, setSubmitting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(
    null,
  );

  const selectedGoal = goals.find((goal) => goal.id === goalId) ?? goals[0] ?? null;
  const activeGoalId = selectedGoal?.id ?? '';

  useEffect(() => {
    if (!selectedGoal) return;
    setGoalId((current) => (current ? current : selectedGoal.id));
    setDraft((current) =>
      current.category
        ? current
        : { ...current, category: selectedGoal.categories[0]?.id ?? '' },
    );
  }, [selectedGoal]);

  useEffect(() => {
    if (!location.hash) return;
    if (location.hash === '#new-node') {
      setFormOpen(true);
      return;
    }
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  useEffect(() => {
    if (!formOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFormOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [formOpen]);

  const groups = useMemo(() => groupFavorites(items, goals), [items, goals]);
  const recent = useMemo(() => recentCustomNodes(records, 6), [records]);

  const chooseGoal = (nextGoalId: string) => {
    const goal = goals.find((candidate) => candidate.id === nextGoalId);
    if (!goal) return;
    setGoalId(goal.id);
    setDraft((current) => ({
      ...current,
      category: goal.categories[0]?.id ?? '',
      prerequisites: [],
    }));
    setMessage(null);
  };

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const updateResource = (index: number, patch: Partial<ResourceDraft>) => {
    setDraft((current) => ({
      ...current,
      resources: current.resources.map((resource, i) =>
        i === index ? { ...resource, ...patch } : resource,
      ),
    }));
  };

  const removeResource = (index: number) => {
    setDraft((current) => ({
      ...current,
      resources:
        current.resources.length === 1
          ? [emptyResource()]
          : current.resources.filter((_, i) => i !== index),
    }));
  };

  const togglePrerequisite = (nodeId: string) => {
    setDraft((current) => {
      const checked = current.prerequisites.includes(nodeId);
      return {
        ...current,
        prerequisites: checked
          ? current.prerequisites.filter((id) => id !== nodeId)
          : [...current.prerequisites, nodeId],
      };
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!status?.authorized) {
      setMessage({ kind: 'error', text: '请先登录知乎，再新增节点。' });
      return;
    }
    const problem = validateDraft(draft);
    if (problem) {
      setMessage({ kind: 'error', text: problem });
      return;
    }
    if (!selectedGoal) return;

    setSubmitting(true);
    setMessage(null);
    try {
      const payload = {
        goalId: selectedGoal.id,
        node: {
          title: draft.title.trim(),
          category: draft.category,
          summary: draft.summary.trim(),
          why: draft.why.trim(),
          description: splitLines(draft.description),
          purposes: splitLines(draft.purposes),
          resources: draft.resources
            .filter((resource) => resource.title.trim() || resource.url.trim())
            .map((resource) => ({
              title: resource.title.trim(),
              type: resource.type,
              url: resource.url.trim(),
              ...(resource.note.trim() ? { note: resource.note.trim() } : {}),
            })),
          zhihuKeywords: splitKeywords(draft.keywords).slice(0, 5),
          prerequisites: draft.prerequisites,
        },
      };

      const response = await fetch('/api/custom-nodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        record?: CustomNodeRecord;
        error?: { code?: string; message?: string };
      };

      if (!response.ok || !data.ok || !data.record) {
        if (response.status === 401) {
          throw new Error('登录已过期，请重新登录后再提交。');
        }
        if (data.error?.code === 'READ_ONLY_STORAGE') {
          throw new Error(
            '当前托管是只读文件系统。请在 Vercel → Storage 创建 Blob Store 并连接项目，或部署到可写的 Node 主机。',
          );
        }
        throw new Error(data.error?.message || `保存失败（HTTP ${response.status}）`);
      }

      appendRecord(data.record);
      setMessage({ kind: 'ok', text: '节点已保存，正在打开详情页。' });
      setDraft({
        ...initialDraft(),
        category: selectedGoal.categories[0]?.id ?? '',
      });
      setFormOpen(false);
      navigate(`/tree/${data.record.goalId}/node/${data.record.node.id}`);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof Error ? error.message : '保存失败，请稍后再试。',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const profile = status?.profile;
  const name = profile?.name || '知乎用户';

  return (
    <main className="relative min-h-full pb-20">
      <div className="sticky top-0 z-20 border-b border-white/10 bg-ink-950/82 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-5 py-3">
          <Link to="/" className="btn-link">
            <span aria-hidden="true">←</span>
            返回首页
          </Link>
          <div className="flex items-center gap-2">
            <AuthControl compact />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-5">
        {!status ? (
          <div className="flex items-center gap-3 py-20 text-paper-500">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold-400" />
            <span className="micro">正在读取知乎登录状态</span>
          </div>
        ) : !status.authorized ? (
          <LoginGate
            offline={offline}
            configured={status.configured}
            credentialsConfigured={status.credentialsConfigured}
          />
        ) : (
          <>
            <header className="flex flex-col gap-5 border-b border-white/10 py-9 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded-full border border-gold-400/35 object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-gold-400/35 bg-gold-400/10 font-serif text-[24px] text-gold-200">
                    {name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="micro">MEMBER ARCHIVE · ZHIHU CONNECTED</p>
                  <h1 className="display mt-1.5 truncate text-[26px] sm:text-[30px]">
                    {name}
                  </h1>
                  {profile?.headline && (
                    <p className="mt-1.5 line-clamp-2 max-w-xl text-[12.5px] leading-relaxed text-paper-400">
                      {profile.headline}
                    </p>
                  )}
                  {profile?.url && (
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-link mt-1.5 text-[11.5px]"
                    >
                      知乎主页 ↗
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-5 border-white/10 sm:border-l sm:pl-6">
                <Stat label="收藏" value={count} />
                <Stat label="自定义" value={records.length} />
                <Stat label="星图" value={goals.length} />
              </div>
            </header>

            <div className="flex flex-wrap items-center gap-2 py-5">
              <a href="#favorites" className="btn h-8 px-3 text-[12px]">
                我的收藏
              </a>
              <button
                type="button"
                className="btn h-8 px-3 text-[12px]"
                onClick={() => setFormOpen(true)}
              >
                新增节点
              </button>
              <span className="micro ml-auto hidden sm:block">
                FAVORITES &amp; CUSTOM NODES
              </span>
            </div>

            <section id="favorites" className="scroll-mt-24 border-t border-white/10 py-8">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="display text-[22px]">我的收藏</h2>
                <span className="micro">{count} SAVED</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-paper-500">
                收藏保存在本机浏览器；登录后可以从这里统一回到对应知识点。
              </p>

              {groups.length === 0 ? (
                <div className="mt-5 border border-dashed border-white/12 px-5 py-8 text-center">
                  <StarIcon size={22} className="mx-auto text-paper-500" />
                  <p className="mt-2 text-[13px] text-paper-200">还没有收藏</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-paper-500">
                    在星图里点节点右上角的星标，或在详情页标题右侧点「收藏」。
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  {groups.map(({ goal, items: groupItems }) => (
                    <div key={goal.id}>
                      <p className="micro mb-2" style={{ textTransform: 'none' }}>
                        {goal.title} · {groupItems.length}
                      </p>
                      <ul className="border-t border-white/10">
                        {groupItems.map(({ entry, node, category }) => (
                          <li
                            key={`${entry.goalId}:${entry.nodeId}`}
                            className="flex items-center gap-3 border-b border-white/10 py-2.5"
                          >
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{
                                background: category?.color ?? 'rgba(239,234,222,0.4)',
                              }}
                              aria-hidden="true"
                            />
                            <Link
                              to={`/tree/${goal.id}/node/${node.id}`}
                              className="min-w-0 flex-1"
                            >
                              <span className="block truncate font-serif text-[14px] tracking-[0.02em] text-paper-100 hover:text-gold-300">
                                {node.title}
                              </span>
                              <span className="micro mt-0.5 block truncate" style={{ textTransform: 'none' }}>
                                {category?.name ?? '知识点'}
                              </span>
                            </Link>
                            <Link
                              to={`/tree/${goal.id}?focus=${encodeURIComponent(node.id)}`}
                              className="btn-link hidden text-[11.5px] sm:inline-flex"
                            >
                              定位
                            </Link>
                            <button
                              type="button"
                              className="btn-link px-1 text-[11.5px]"
                              onClick={() => toggle(goal.id, node.id)}
                              aria-label={`取消收藏「${node.title}」`}
                            >
                              移除
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {formOpen &&
              createPortal(
                <div
                  className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm sm:p-8"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setFormOpen(false);
                  }}
                >
                  <div
                    className="relative my-4 max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto border border-white/15 bg-ink-950 shadow-2xl sm:my-8"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="new-node-title"
                  >
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-white/10 bg-ink-950 px-5 py-3">
                      <div>
                        <p className="micro">CONTRIBUTE TO THE ATLAS</p>
                        <h2 id="new-node-title" className="display mt-1 text-[22px]">
                          新增节点
                        </h2>
                      </div>
                      <button
                        type="button"
                        className="btn h-8 px-3 text-[12px]"
                        onClick={() => setFormOpen(false)}
                        aria-label="关闭新增节点弹窗"
                      >
                        关闭
                      </button>
                    </div>

                    <section id="new-node" className="px-5 pb-6 pt-4">
                      <p className="max-w-2xl text-[12.5px] leading-relaxed text-paper-400">
                        按现有节点结构补一个知识点：标题、分类、摘要、为什么学、概述、用途、素材、知乎关键词和前置节点。
                        提交后写入后端 JSON，并出现在对应星图里。
                      </p>

              {message && (
                <p
                  className={`mt-4 border px-3 py-2 text-[12.5px] leading-relaxed ${
                    message.kind === 'error'
                      ? 'border-ember-400/40 bg-ember-400/[0.07] text-ember-200'
                      : 'border-gold-400/40 bg-gold-400/[0.07] text-gold-200'
                  }`}
                  role="status"
                >
                  {message.text}
                </p>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="所属星图" hint="节点会加入这张星图">
                    <select
                      className="form-select"
                      name="goalId"
                      value={activeGoalId}
                      onChange={(event) => chooseGoal(event.target.value)}
                    >
                      {goals.map((goal) => (
                        <option key={goal.id} value={goal.id}>
                          {goal.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="分类" hint="沿用该星图已有类别">
                    <select
                      className="form-select"
                      name="category"
                      value={draft.category}
                      onChange={(event) => update('category', event.target.value)}
                      required
                    >
                      {selectedGoal?.categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label="标题" hint="2–40 字，例如「注意力机制」">
                  <input
                    className="form-input"
                    name="title"
                    value={draft.title}
                    onChange={(event) => update('title', event.target.value)}
                    maxLength={40}
                    required
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="摘要" hint="悬浮卡片用，≤80 字">
                    <input
                      className="form-input"
                      name="summary"
                      value={draft.summary}
                      onChange={(event) => update('summary', event.target.value)}
                      maxLength={80}
                      required
                    />
                  </Field>
                  <Field label="为什么学" hint="≤60 字，说清动机">
                    <input
                      className="form-input"
                      name="why"
                      value={draft.why}
                      onChange={(event) => update('why', event.target.value)}
                      maxLength={60}
                      required
                    />
                  </Field>
                </div>

                <Field label="概述" hint="每行一段，2–4 段为宜">
                  <textarea
                    className="form-textarea"
                    name="description"
                    rows={4}
                    value={draft.description}
                    onChange={(event) => update('description', event.target.value)}
                    required
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="用途" hint="每行一条，3–6 条为宜">
                    <textarea
                      className="form-textarea"
                      name="purposes"
                      rows={4}
                      value={draft.purposes}
                      onChange={(event) => update('purposes', event.target.value)}
                      required
                    />
                  </Field>
                  <Field label="知乎搜索关键词" hint="逗号分隔，1–3 个">
                    <textarea
                      className="form-textarea"
                      name="keywords"
                      rows={4}
                      value={draft.keywords}
                      onChange={(event) => update('keywords', event.target.value)}
                      required
                    />
                  </Field>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="form-label">学习素材</p>
                    <button
                      type="button"
                      className="btn-link text-[11.5px]"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          resources: [...current.resources, emptyResource()],
                        }))
                      }
                    >
                      + 添加素材
                    </button>
                  </div>
                  <p className="form-hint">至少一条；类型、标题、链接，备注可选。</p>
                  <div className="mt-2 space-y-2">
                    {draft.resources.map((resource, index) => (
                      <div
                        key={index}
                        className="grid gap-2 border border-white/10 bg-white/[0.02] p-2.5 sm:grid-cols-[1fr_9rem]"
                      >
                        <input
                          className="form-input"
                          name={`resource-title-${index}`}
                          placeholder="素材标题"
                          value={resource.title}
                          onChange={(event) =>
                            updateResource(index, { title: event.target.value })
                          }
                        />
                        <select
                          className="form-select"
                          name={`resource-type-${index}`}
                          value={resource.type}
                          onChange={(event) =>
                            updateResource(index, {
                              type: event.target.value as ResourceType,
                            })
                          }
                        >
                          {RESOURCE_TYPES.map((type) => (
                            <option key={type.value} value={type.value}>
                              {type.label}
                            </option>
                          ))}
                        </select>
                        <input
                          className="form-input sm:col-span-2"
                          name={`resource-url-${index}`}
                          placeholder="https://..."
                          value={resource.url}
                          onChange={(event) =>
                            updateResource(index, { url: event.target.value })
                          }
                        />
                        <input
                          className="form-input sm:col-span-2"
                          name={`resource-note-${index}`}
                          placeholder="备注（可选）"
                          value={resource.note}
                          onChange={(event) =>
                            updateResource(index, { note: event.target.value })
                          }
                        />
                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            className="btn-link text-[11.5px] text-paper-500"
                            onClick={() => removeResource(index)}
                          >
                            移除此素材
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="form-label">前置节点</p>
                  <p className="form-hint">可多选；不选表示这是一条新的起点。</p>
                  <div className="mt-2 grid max-h-64 gap-1 overflow-y-auto border border-white/10 bg-white/[0.02] p-2 sm:grid-cols-2">
                    {selectedGoal?.nodes.map((node) => {
                      const category = selectedGoal.categories.find(
                        (item) => item.id === node.category,
                      );
                      const checked = draft.prerequisites.includes(node.id);
                      return (
                        <label
                          key={node.id}
                          className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[12px] text-paper-300 transition-colors hover:bg-white/[0.04]"
                        >
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-[#c9a96a]"
                            checked={checked}
                            onChange={() => togglePrerequisite(node.id)}
                          />
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ background: category?.color ?? 'rgba(239,234,222,0.4)' }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{node.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
                  <button type="submit" className="btn btn-gold" disabled={submitting}>
                    {submitting ? '正在保存…' : '保存节点'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={submitting}
                    onClick={() => {
                      setDraft({
                        ...initialDraft(),
                        category: selectedGoal?.categories[0]?.id ?? '',
                      });
                      setMessage(null);
                    }}
                  >
                    清空
                  </button>
                  <span className="text-[11.5px] leading-relaxed text-paper-500">
                    提交后会写入后端 JSON，并立即进入新节点详情页。
                  </span>
                </div>
              </form>
                    </section>
                  </div>
                </div>,
                document.body,
              )}

            <section id="recent" className="scroll-mt-24 border-t border-white/10 py-8">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="display text-[22px]">最近新增</h2>
                <span className="micro">{records.length} CUSTOM</span>
              </div>
              {recent.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-paper-500">
                  还没有自定义节点。点上方「新增节点」提交第一个，它会出现在星图和这里。
                </p>
              ) : (
                <ul className="mt-3 border-t border-white/10">
                  {recent.map((record) => {
                    const goal = goals.find((item) => item.id === record.goalId);
                    if (!goal) return null;
                    return (
                      <li
                        key={`${record.goalId}:${record.node.id}`}
                        className="flex items-center gap-3 border-b border-white/10 py-2.5"
                      >
                        <span className="micro shrink-0">{goal.title}</span>
                        <Link
                          to={`/tree/${record.goalId}/node/${record.node.id}`}
                          className="min-w-0 flex-1 truncate font-serif text-[13.5px] text-paper-100 hover:text-gold-300"
                        >
                          {record.node.title}
                        </Link>
                        <span className="micro text-paper-500">
                          {record.createdAt
                            ? new Date(record.createdAt).toLocaleDateString('zh-CN')
                            : '自定义'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function LoginGate({
  offline,
  configured,
  credentialsConfigured,
}: {
  offline: boolean;
  configured: boolean;
  credentialsConfigured: boolean;
}) {
  const title = offline
    ? '登录服务未连接'
    : !credentialsConfigured
      ? '登录服务尚未配置'
      : '登录后进入用户中心';
  const detail = offline
    ? '当前可能是纯静态预览，/api/auth/status 没有返回 JSON。'
    : !credentialsConfigured
      ? '需要在服务端配置知乎 OAuth 的 app_id 与 app_key。'
      : '用户中心会显示知乎头像、昵称、收藏和自定义节点入口。';

  return (
    <div className="py-20">
      <p className="micro">MEMBER ARCHIVE</p>
      <h1 className="display mt-2 text-[30px]">{title}</h1>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-paper-400">{detail}</p>
      {configured && !offline ? (
        <a href={loginHref()} className="btn btn-gold mt-6">
          登录知乎
        </a>
      ) : (
        <Link to="/" className="btn mt-6">
          返回首页
        </Link>
      )}
      <p className="mt-4 text-[11.5px] text-paper-500">
        收藏保存在本机；登录只用于显示知乎身份与新增节点。
      </p>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="form-label">{label}</span>
      {hint && <span className="form-hint">{hint}</span>}
      {children}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="micro">{label}</p>
      <p className="mono mt-1 text-[18px] tracking-[0.12em] text-paper-100">
        {String(value).padStart(2, '0')}
      </p>
    </div>
  );
}
