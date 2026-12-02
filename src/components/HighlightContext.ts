import { createContext, useContext } from 'react';

export interface HighlightState {
  hoveredId: string | null;
  selectedId: string | null;
  /** 当前高亮中心：优先 hover，其次 selected */
  activeId: string | null;
  /** 自身 + 全部祖先（上游） */
  ancestors: Set<string>;
  /** 自身 + 全部后代（下游） */
  descendants: Set<string>;
  /** 上下游并集 */
  related: Set<string>;
}

const EMPTY: HighlightState = {
  hoveredId: null,
  selectedId: null,
  activeId: null,
  ancestors: new Set(),
  descendants: new Set(),
  related: new Set(),
};

export const HighlightContext = createContext<HighlightState>(EMPTY);

export const useHighlight = (): HighlightState => useContext(HighlightContext);
