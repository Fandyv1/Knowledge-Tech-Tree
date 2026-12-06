import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type NodeMouseHandler,
} from '@xyflow/react';
import type { LearningGoal } from '../types';
import {
  getLayout,
  NODE_HEIGHT,
  NODE_WIDTH,
  type FlowEdge,
  type FlowNode,
} from '../lib/layout';
import { getNeighborhood } from '../lib/graph';
import { HighlightContext, type HighlightState } from './HighlightContext';
import KnowledgeNodeCard from './KnowledgeNodeCard';
import ConstellationEdge from './ConstellationEdge';
import HoverCard, { type HoverTarget } from './HoverCard';
import RadialGuides, { CorePlate } from './RadialGuides';
import { StarLegend } from './CategoryLegend';

const HOVER_OPEN_DELAY = 250;
const HOVER_CLOSE_DELAY = 150;
const VIEWPORT_KEY_PREFIX = 'ktt:viewport:';

/** 触屏等无 hover 环境下跳过悬浮卡片，点击直接进详情 */
const supportsHover = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: hover)').matches;

const nodeTypes = { knowledge: KnowledgeNodeCard };
const edgeTypes = { constellation: ConstellationEdge };

export interface TechTreeHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitView: () => void;
  reset: () => void;
}

interface TechTreeProps {
  goal: LearningGoal;
  /** 仅从首页搜索跳转时为 true，播放入场生长动画 */
  playEntrance: boolean;
  /** ?focus=nodeId，进入时定位并高亮 */
  focusNodeId: string | null;
  onOpenNode: (nodeId: string) => void;
  onReady: (handle: TechTreeHandle) => void;
}

export default function TechTree(props: TechTreeProps) {
  return (
    <ReactFlowProvider>
      <TechTreeInner {...props} />
    </ReactFlowProvider>
  );
}

function TechTreeInner({
  goal,
  playEntrance,
  focusNodeId,
  onOpenNode,
  onReady,
}: TechTreeProps) {
  const { nodes, edges, index, radial } = useMemo(() => getLayout(goal), [goal]);
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const viewport = useViewport();

  // 窄屏上「全局适配」会把 20 个节点压到 0.3 倍，标签不可读。
  // 因此窄屏改为以星图原点为中心的局部视图：先看清内核，再向外漫游。
  const narrow = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 639px)').matches,
    [],
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(focusNodeId);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const [container, setContainer] = useState({ width: 0, height: 0 });
  const appliedFocusRef = useRef<string | null>(focusNodeId);

  /**
   * 全景取景：显式把「节点矩形 + 下方标签溢出 + 外圈轨道」纳入包围盒，
   * 再尽量把星图原点保持在画布水平中心。
   */
  const fitAll = useCallback(
    (duration = 0) => {
      const element = wrapperRef.current;
      if (!element) return;
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;

      const labelOverflow = 34;
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;

      for (const node of nodes) {
        minX = Math.min(minX, node.position.x);
        maxX = Math.max(maxX, node.position.x + NODE_WIDTH);
        minY = Math.min(minY, node.position.y);
        maxY = Math.max(maxY, node.position.y + NODE_HEIGHT + labelOverflow);
      }

      const outer = radial.maxRadius + 34;
      minX = Math.min(minX, -outer);
      maxX = Math.max(maxX, outer);
      minY = Math.min(minY, -outer);
      maxY = Math.max(maxY, outer);

      const margin = 14;
      const zoom = Math.min(
        1,
        Math.max(
          0.25,
          Math.min(
            (width - margin * 2) / Math.max(maxX - minX, 1),
            (height - margin * 2) / Math.max(maxY - minY, 1),
          ),
        ),
      );

      const minViewX = margin - minX * zoom;
      const maxViewX = width - margin - maxX * zoom;
      const preferredX = width / 2;
      const x =
        minViewX > maxViewX
          ? (minViewX + maxViewX) / 2
          : Math.min(maxViewX, Math.max(minViewX, preferredX));
      const y = height / 2 - ((minY + maxY) / 2) * zoom;

      flow.setViewport({ x, y, zoom }, { duration });
    },
    [flow, nodes, radial.maxRadius],
  );

  const clearTimers = useCallback(() => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // 容器尺寸用于悬浮卡片的边界翻转
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setContainer({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const highlight = useMemo<HighlightState>(() => {
    const activeId = hoveredId ?? selectedId;
    if (!activeId) {
      return {
        hoveredId,
        selectedId,
        activeId: null,
        upstream: new Set<string>(),
        downstream: new Set<string>(),
        related: new Set<string>(),
      };
    }

    const { upstream, downstream, related } = getNeighborhood(index, activeId);
    return { hoveredId, selectedId, activeId, upstream, downstream, related };
  }, [hoveredId, selectedId, index]);

  // 边的高亮：上游链转黄铜金、下游链转冷青，其余变淡。节点坐标不受影响。
  const styledEdges = useMemo<FlowEdge[]>(() => {
    if (!highlight.activeId) return edges;

    const { upstream, downstream } = highlight;
    return edges.map((edge) => {
      // 只点亮与当前节点直接相连的边：前置 → 当前、当前 → 后继
      const isUpstream =
        edge.target === highlight.activeId && upstream.has(edge.source);
      const isDownstream =
        edge.source === highlight.activeId && downstream.has(edge.target);
      return {
        ...edge,
        className: isUpstream
          ? 'ktt-edge-up'
          : isDownstream
            ? 'ktt-edge-down'
            : 'ktt-edge-faded',
      };
    });
  }, [edges, highlight]);

  const scheduleOpen = useCallback(
    (nodeId: string, immediate = false) => {
      clearTimers();
      if (immediate) {
        setHoverNodeId(nodeId);
        return;
      }
      openTimer.current = window.setTimeout(() => {
        setHoverNodeId(nodeId);
      }, HOVER_OPEN_DELAY);
    },
    [clearTimers],
  );

  const scheduleClose = useCallback(() => {
    if (openTimer.current !== null) {
      window.clearTimeout(openTimer.current);
      openTimer.current = null;
    }
    closeTimer.current = window.setTimeout(() => {
      setHoverNodeId(null);
      setHoveredId(null);
    }, HOVER_CLOSE_DELAY);
  }, []);

  const onNodeMouseEnter = useCallback<NodeMouseHandler<FlowNode>>(
    (_, node) => {
      // 触屏环境不弹卡片，避免与滚动手势冲突
      if (!supportsHover()) return;
      setHoveredId(node.id);
      scheduleOpen(node.id);
    },
    [scheduleOpen],
  );

  const onNodeMouseLeave = useCallback(() => scheduleClose(), [scheduleClose]);

  const onNodeClick = useCallback<NodeMouseHandler<FlowNode>>(
    (_, node) => {
      setSelectedId(node.id);
      onOpenNode(node.id);
    },
    [onOpenNode],
  );

  // 键盘可达：focus 立即显示卡片，Enter / Space 进详情
  const onKeyDownCapture = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      // 星标按钮自己处理 Enter / Space，不能触发节点跳转
      if ((event.target as HTMLElement)?.closest('.favorite-star')) return;
      if (event.key === 'Escape') {
        clearTimers();
        setHoverNodeId(null);
        setHoveredId(null);
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ') return;

      const element = (event.target as HTMLElement)?.closest('.react-flow__node');
      const nodeId = element?.getAttribute('data-id');
      if (!nodeId) return;
      event.preventDefault();
      setSelectedId(nodeId);
      onOpenNode(nodeId);
    },
    [clearTimers, onOpenNode],
  );

  const onFocusCapture = useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement)?.closest('.favorite-star')) return;
      const element = (event.target as HTMLElement)?.closest('.react-flow__node');
      const nodeId = element?.getAttribute('data-id');
      if (!nodeId) return;
      setHoveredId(nodeId);
      scheduleOpen(nodeId, true);
    },
    [scheduleOpen],
  );

  // 控制按钮与视口恢复
  useEffect(() => {
    const storageKey = `${VIEWPORT_KEY_PREFIX}${goal.id}`;

    onReady({
      zoomIn: () => flow.zoomIn({ duration: 180 }),
      zoomOut: () => flow.zoomOut({ duration: 180 }),
      fitView: () => fitAll(),
      reset: () => {
        window.sessionStorage.removeItem(storageKey);
        fitAll();
      },
    });
  }, [flow, goal.id, onReady, fitAll]);

  // 初始视口：focus 参数 > 会话记忆 > 以罗盘为中心取景
  const initialisedRef = useRef(false);
  useEffect(() => {
    if (initialisedRef.current) return;
    initialisedRef.current = true;

    const storageKey = `${VIEWPORT_KEY_PREFIX}${goal.id}`;

    // 等一帧，确保 React Flow 完成容器测量后再设置视口
    const raf = window.requestAnimationFrame(() => {
      if (focusNodeId) {
        const target = nodes.find((node) => node.id === focusNodeId);
        if (target) {
          flow.setCenter(
            target.position.x + NODE_WIDTH / 2,
            target.position.y + NODE_HEIGHT / 2,
            { zoom: 1.1, duration: 420 },
          );
        } else {
          fitAll();
        }
        return;
      }

      // 从详情页返回时恢复之前的缩放与位置（入场动画时不恢复）
      const saved = playEntrance
        ? null
        : window.sessionStorage.getItem(storageKey);
      if (saved) {
        try {
          const viewport = JSON.parse(saved) as {
            x: number;
            y: number;
            zoom: number;
          };
          if (
            Number.isFinite(viewport.x) &&
            Number.isFinite(viewport.y) &&
            Number.isFinite(viewport.zoom)
          ) {
            flow.setViewport(viewport);
            return;
          }
        } catch {
          // 数据损坏则清除，走下方兜底
        }
        window.sessionStorage.removeItem(storageKey);
      }

      if (narrow) {
        // 以星图原点为中心：中心罗盘 + 前两层轨道先入镜，外侧靠平移浏览
        const width = wrapperRef.current?.clientWidth ?? 0;
        const height = wrapperRef.current?.clientHeight ?? 0;
        flow.setViewport({
          x: width / 2,
          y: height / 2,
          zoom: 0.6,
        });
        return;
      }

      fitAll();
      // 字体加载会改变页眉高度，等布局稳定后再取景一次
      window.requestAnimationFrame(() => fitAll());
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => fitAll()).catch(() => undefined);
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      // StrictMode 下 effect 会被双调用：cleanup 时同步重置守卫，
      // 否则第二次挂载会因守卫已置位而跳过，rAF 永远不执行。
      initialisedRef.current = false;
    };
  }, [flow, focusNodeId, goal.id, nodes, narrow, playEntrance, fitAll]);

  // 收藏列表跳转：同页 focus 变化时重新取景（首次挂载由上面的初始化逻辑处理）
  useEffect(() => {
    if (!focusNodeId || appliedFocusRef.current === focusNodeId) return;
    appliedFocusRef.current = focusNodeId;
    const target = nodes.find((node) => node.id === focusNodeId);
    if (!target) return;
    setSelectedId(focusNodeId);
    const raf = window.requestAnimationFrame(() => {
      flow.setCenter(
        target.position.x + NODE_WIDTH / 2,
        target.position.y + NODE_HEIGHT / 2,
        { zoom: 1.1, duration: 420 },
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [flow, focusNodeId, nodes]);

  const persistViewport = useCallback(() => {
    const viewport = flow.getViewport();
    window.sessionStorage.setItem(
      `${VIEWPORT_KEY_PREFIX}${goal.id}`,
      JSON.stringify(viewport),
    );
  }, [flow, goal.id]);

  const hoverTarget = useMemo<HoverTarget | null>(() => {
    if (!hoverNodeId) return null;
    const flowNode = nodes.find((node) => node.id === hoverNodeId);
    if (!flowNode) return null;

    const { x: offsetX, y: offsetY, zoom } = viewport;
    return {
      node: flowNode.data.node,
      category: flowNode.data.category,
      starClass: flowNode.data.starClass,
      order: flowNode.data.order,
      coord: flowNode.data.coord,
      rect: {
        x: flowNode.position.x * zoom + offsetX,
        y: flowNode.position.y * zoom + offsetY,
        width: NODE_WIDTH * zoom,
        height: NODE_HEIGHT * zoom,
      },
    };
  }, [hoverNodeId, nodes, viewport]);

  const zoomLabel = viewport.zoom.toFixed(2);

  return (
    <HighlightContext.Provider value={highlight}>
      <div
        ref={wrapperRef}
        className={`relative h-full w-full overflow-hidden ${
          playEntrance ? 'tree-entering' : ''
        }`}
        onKeyDownCapture={onKeyDownCapture}
        onFocusCapture={onFocusCapture}
      >
        {/* 星云与漂移星尘层，置于画布之下 */}
        <div className="canvas-nebula" aria-hidden="true" />
        <div className="starfield" aria-hidden="true" />

        {/* 同心轨道、类别射线与中心罗盘 */}
        <RadialGuides radial={radial} viewport={viewport} />

        {/* 缩小时放大标签字号，保证远观仍可读 */}
        <style>{`
          .react-flow__viewport { --label-scale: ${Math.min(1.9, Math.max(1, 0.86 / Math.max(viewport.zoom, 0.2)))}; }
        `}</style>

        <ReactFlow<FlowNode, FlowEdge>
          nodes={nodes}
          edges={styledEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeMouseEnter={onNodeMouseEnter}
          onNodeMouseLeave={onNodeMouseLeave}
          onNodeClick={onNodeClick}
          onMoveEnd={persistViewport}
          onPaneClick={() => setSelectedId(null)}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesFocusable={false}
          elementsSelectable
          minZoom={0.25}
          maxZoom={1.8}
          fitView={false}
          zoomOnScroll
          panOnDrag
          panOnScroll={false}
          proOptions={{ hideAttribution: false }}
          style={{ background: 'transparent' }}
        />

        {/* 中心罗盘：盖住汇聚到原点的连线，形成视觉内核 */}
        <CorePlate viewport={viewport} />

        {/* 画布 HUD：图号、比例、刻度、星等图例 */}
        <div className="hud left-4 top-3 hidden sm:block sm:left-6 sm:top-4">
          <p className="micro">FIG. 02 — CONSTELLATION MAP</p>
          <p className="mt-1 font-serif text-[12px] tracking-[0.14em] text-paper-300">
            知识点依赖星图
          </p>
        </div>

        <div className="hud right-4 top-3 text-right sm:right-6 sm:top-4">
          <p className="micro">SCALE</p>
          <p className="mono mt-1 text-[11px] tracking-[0.16em] text-paper-300">
            ×{zoomLabel}
          </p>
        </div>

        <div className="hud bottom-8 left-4 hidden sm:block">
          <div className="flex items-end gap-2">
            <div className="ruler-x w-24 opacity-60" aria-hidden="true" />
            <span className="micro pb-0.5">1 UNIT</span>
          </div>
        </div>

        <div className="hud bottom-7 right-3 max-w-[calc(100%-1.5rem)] sm:right-6">
          <StarLegend />
        </div>

        <div
          className="hud bottom-8 left-1/2 hidden -translate-x-1/2 md:block"
          aria-hidden="true"
        >
          <span className="micro">
            {String(nodes.length).padStart(2, '0')} STARS ·{' '}
            {String(edges.length).padStart(2, '0')} LINKS
          </span>
        </div>

        {hoverTarget && (
          <div className="pointer-events-none absolute inset-0">
            <HoverCard
              target={hoverTarget}
              container={container}
              onEnter={clearTimers}
              onLeave={scheduleClose}
              onOpen={() => onOpenNode(hoverTarget.node.id)}
            />
          </div>
        )}
      </div>
    </HighlightContext.Provider>
  );
}
