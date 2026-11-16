// RECORD 画面の折れ線グラフの、点の位置（SVG の座標）を決める（2026-11-16）。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。描くのは RecordChart.tsx。

/** グラフの描く範囲（SVG の viewBox の中の座標） */
export interface ChartBox {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** 縦の目盛りの範囲。値がすべて同じでも、線がつぶれないように幅を持たせる */
export interface ChartRange {
  readonly min: number;
  readonly max: number;
}

/**
 * 縦の範囲を決める。下は 0 から（速さが 0 に近い人でも、増えたのが分かるように）。
 * 上は、いちばん大きい値に1割の余白を足し、step の倍数に切り上げる（目盛りの数をきりのいい数にするため）
 * @param fixedMax 上を決め打ちにするとき（正確率は 100%）。このときは下を 0 にせず、いちばん小さい値の少し下の
 *   step の倍数にする。正確率は 90% 台に集まりやすく、0〜100% だと変化が見えないため（画面確認 2026-11-16）
 */
export function chartRange(values: readonly (number | null)[], step: number, fixedMax?: number): ChartRange {
  const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (fixedMax !== undefined) {
    const safeStepForFixed = step > 0 ? step : 1;
    const lowest = numbers.length === 0 ? 0 : Math.min(...numbers);
    const min = Math.floor((lowest - safeStepForFixed / 2) / safeStepForFixed) * safeStepForFixed;
    return { min: Math.min(Math.max(0, min), fixedMax - safeStepForFixed), max: fixedMax };
  }
  const top = numbers.length === 0 ? 0 : Math.max(...numbers);
  const safeStep = step > 0 ? step : 1;
  return { min: 0, max: Math.max(safeStep, Math.ceil((top * 1.1) / safeStep) * safeStep) };
}

/**
 * 値の並びを、線の区切りごとの点の列にする。null の試合は線を切る（測れなかった試合をつながない）。
 * 1試合だけのときは、真ん中に置く
 */
export function chartSegments(
  values: readonly (number | null)[],
  range: ChartRange,
  box: ChartBox,
): { x: number; y: number }[][] {
  const innerWidth = box.width - box.left - box.right;
  const innerHeight = box.height - box.top - box.bottom;
  const span = range.max - range.min || 1;
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      if (current.length > 0) {
        segments.push(current);
      }
      current = [];
      return;
    }
    const x = values.length === 1 ? box.left + innerWidth / 2 : box.left + (innerWidth * index) / (values.length - 1);
    const clamped = Math.min(Math.max(value, range.min), range.max);
    const y = box.top + innerHeight * (1 - (clamped - range.min) / span);
    current.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  });
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}
