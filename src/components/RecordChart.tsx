// RECORD 画面の折れ線グラフ（2026-11-16）。外部のライブラリは使わず、SVG で描く。
// 色だけに頼らない: 1試合ごとは「細い線＋丸い点」、平均は「太い線」で、形で見分けられるようにする。
// 読み上げには、グラフの代わりに、最初と最後の値を文で伝える（role="img" と aria-label）。

import { chartRange, chartSegments, type ChartBox } from "@/lib/chartGeometry";
import styles from "./RecordScreen.module.css";

const BOX: ChartBox = { width: 800, height: 260, left: 52, right: 16, top: 16, bottom: 28 };

interface RecordChartProps {
  /** 1試合ごとの値（古い順） */
  readonly values: readonly (number | null)[];
  /** 移動平均（values と同じ長さ） */
  readonly averages: readonly (number | null)[];
  /** 目盛りの刻み */
  readonly step: number;
  /** 上を決め打ちにするとき（正確率は 100） */
  readonly fixedMax?: number;
  /** 目盛りの文字（「80」「100%」など） */
  readonly formatTick: (value: number) => string;
  /** 読み上げ用の説明 */
  readonly label: string;
}

/** 点の列を、SVG の polyline の points の文字にする */
function toPoints(segment: readonly { x: number; y: number }[]): string {
  return segment.map((point) => `${point.x},${point.y}`).join(" ");
}

export function RecordChart({ values, averages, step, fixedMax, formatTick, label }: RecordChartProps) {
  const range = chartRange([...values, ...averages], step, fixedMax);
  const ticks: number[] = [];
  // 目盛りの間は、数が多すぎて文字が重ならないように chartRange が広げることがある（step はいちばん細かい間）
  for (let tick = range.min; tick <= range.max; tick += range.step) {
    ticks.push(tick);
  }
  const tickSegments = ticks.map((tick) => ({ tick, y: chartSegments([tick], range, BOX)[0]?.[0]?.y ?? 0 }));
  const each = chartSegments(values, range, BOX);
  const average = chartSegments(averages, range, BOX);
  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${BOX.width} ${BOX.height}`}
      role="img"
      aria-label={label}
    >
      {tickSegments.map(({ tick, y }) => (
        <g key={tick}>
          <line className={styles.chartGrid} x1={BOX.left} x2={BOX.width - BOX.right} y1={y} y2={y} />
          <text className={styles.chartTick} x={BOX.left - 10} y={y + 5} textAnchor="end">
            {formatTick(tick)}
          </text>
        </g>
      ))}
      {each.map((segment, index) => (
        <polyline key={`each-${index}`} className={styles.chartEach} points={toPoints(segment)} />
      ))}
      {each.flat().map((point, index) => (
        <circle key={`dot-${index}`} className={styles.chartDot} cx={point.x} cy={point.y} r={4} />
      ))}
      {average.map((segment, index) => (
        <polyline key={`avg-${index}`} className={styles.chartAverage} points={toPoints(segment)} />
      ))}
    </svg>
  );
}
