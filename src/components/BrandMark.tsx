/**
 * 品牌星标「星枢 / ASTRA」
 * ---------------------------------------------------------------
 * 一颗凹边四芒星立在四段断续轨道之间，星芒正对轨道的断口；
 * 星心嵌一枚黄铜金晶核，代表"被点亮的知识点"。
 *
 * 几何与画布节点同源：星形 = KnowledgeNodeCard 里 SPARK 路径按半径缩放，
 * 因此 logo 与星图上的每个节点是同一颗星。
 *
 * 颜色只用 currentColor 表达纸白层级，晶核固定为黄铜金：
 * 暗底给它 text-paper-*，亮底给它 text-ink-*，即可自动反白。
 */

const SPARK = (h: number, c = 32) => {
  // 凹边四芒星：尖点在外、弧边内凹（控制点分别位于轴向 0.11h / 0.34h）
  const a = Number((0.11 * h).toFixed(4));
  const b = Number((0.34 * h).toFixed(4));
  const f = (v: number) => Number(v.toFixed(4));
  return [
    `M${f(c)} ${f(c - h)}`,
    `C${f(c + a)} ${f(c - b)} ${f(c + b)} ${f(c - a)} ${f(c + h)} ${f(c)}`,
    `C${f(c + b)} ${f(c + a)} ${f(c + a)} ${f(c + b)} ${f(c)} ${f(c + h)}`,
    `C${f(c - a)} ${f(c + b)} ${f(c - b)} ${f(c + a)} ${f(c - h)} ${f(c)}`,
    `C${f(c - b)} ${f(c - a)} ${f(c - a)} ${f(c - b)} ${f(c)} ${f(c - h)}Z`,
  ].join(' ');
};

/** 四段轨道弧：断口（26°）正对四根星芒 */
const ORBIT = [
  'M57.92 37.98A26.6 26.6 0 0 1 37.98 57.92',
  'M26.02 57.92A26.6 26.6 0 0 1 6.08 37.98',
  'M6.08 26.02A26.6 26.6 0 0 1 26.02 6.08',
  'M37.98 6.08A26.6 26.6 0 0 1 57.92 26.02',
];

/** 小尺寸 hinted 变体：轨道更短更粗、星形更大 */
const ORBIT_COMPACT = [
  'M58.34 39.55A27.4 27.4 0 0 1 39.55 58.34',
  'M24.45 58.34A27.4 27.4 0 0 1 5.66 39.55',
  'M5.66 24.45A27.4 27.4 0 0 1 24.45 5.66',
  'M39.55 5.66A27.4 27.4 0 0 1 58.34 24.45',
];

const STAR = SPARK(19.8);
const CORE = SPARK(6);
const STAR_COMPACT = SPARK(21.4);
const CORE_COMPACT = SPARK(7.4);

export const BRAND_GOLD = '#C9A96A';

export interface BrandMarkProps {
  /** 像素尺寸，默认 28 */
  size?: number;
  /** 用于 16–24px：轨道加粗、星形放大，避免发丝级线条糊掉 */
  compact?: boolean;
  className?: string;
}

export default function BrandMark({
  size = 28,
  compact = size <= 24,
  className = '',
}: BrandMarkProps) {
  const orbit = compact ? ORBIT_COMPACT : ORBIT;
  const star = compact ? STAR_COMPACT : STAR;
  const core = compact ? CORE_COMPACT : CORE;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g
        stroke="currentColor"
        strokeOpacity={compact ? 0.7 : 0.62}
        strokeWidth={compact ? 2.2 : 1}
        strokeLinecap="round"
      >
        {orbit.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path d={star} fill="currentColor" />
      <path d={core} fill={BRAND_GOLD} />
    </svg>
  );
}
