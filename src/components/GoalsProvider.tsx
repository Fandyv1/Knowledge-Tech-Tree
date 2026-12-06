import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { goals as baseGoals } from '../data/goals';
import type { LearningGoal } from '../types';
import {
  mergeCustomNodes,
  type CustomNodeRecord,
  type CustomNodesResponse,
} from '../lib/customNodes';

interface GoalsContextValue {
  /** 内置星图 + 后端自定义节点，已合并。 */
  goals: LearningGoal[];
  /** 后端返回的原始自定义节点记录。 */
  records: CustomNodeRecord[];
  /** 拉取/重新拉取后端节点；失败时保留内置数据。 */
  refresh: () => Promise<void>;
  /** 新增成功后立即合并，避免等待下一次 GET。 */
  appendRecord: (record: CustomNodeRecord) => void;
  loading: boolean;
  error: string | null;
}

const GoalsContext = createContext<GoalsContextValue | null>(null);

export function GoalsProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<CustomNodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/custom-nodes', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as CustomNodesResponse;
      if (!data.ok || !Array.isArray(data.nodes)) {
        throw new Error(data.error?.message || '自定义节点返回格式不正确');
      }
      if (mounted.current) {
        setRecords(data.nodes);
        setError(null);
      }
    } catch {
      // 纯静态托管 / 未部署 API 时保持内置星图可用，不打断浏览。
      if (mounted.current) setError('自定义节点暂时不可用');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const appendRecord = useCallback((record: CustomNodeRecord) => {
    setRecords((current) => {
      if (current.some((item) => item.node?.id === record.node?.id)) return current;
      return [...current, record];
    });
  }, []);

  const goals = useMemo(() => mergeCustomNodes(baseGoals, records), [records]);

  const value = useMemo(
    () => ({ goals, records, refresh, appendRecord, loading, error }),
    [goals, records, refresh, appendRecord, loading, error],
  );

  return <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>;
}

export function useGoals(): GoalsContextValue {
  const value = useContext(GoalsContext);
  if (!value) throw new Error('useGoals 必须在 GoalsProvider 内使用');
  return value;
}
