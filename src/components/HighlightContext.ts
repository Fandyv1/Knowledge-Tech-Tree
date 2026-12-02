import { createContext, useContext } from 'react';

export interface HighlightState {
  hoveredId: string | null;
  selectedId: string | null;
  /** 当前高亮中心：优先 hover，其次 selected */
  activeId: string | null;
  /** 自身 + 直接前置（上游） */
  upstream: Set<string>;
  /** 自身 + 直接后继（下游） */
  downstream: Set<string>;
  /** 直接前后并集 */
  related: Set<string>;
}

const EMPTY: HighlightState = {
  hoveredId: null,
  selectedId: null,
  activeId: null,
  upstream: new Set(),
  downstream: new Set(),
  related: new Set(),
};

export const HighlightContext = createContext<HighlightState>(EMPTY);

export const useHighlight = (): HighlightState => useContext(HighlightContext);
