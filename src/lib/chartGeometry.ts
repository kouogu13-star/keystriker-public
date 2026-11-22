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

/** 縦の目盛りの範囲と、目盛りの間（chartRange が決める） */
export interface ChartScale extends ChartRange {
  readonly step: number;
}

/**
 * 目盛りの間の数（6本の目盛りなら 5）の上限。グラフの高さ（約 220px）に、目盛りの文字が重ならずに並ぶ数。
 * 前は目盛りの間を決め打ちにしていたので、360 WPM の記録で 0〜400 に 21本並び、文字が重なっていた
 * （Claude Code が本番で見つけた。2026-11-22）
 */
export const MAX_TICK_INTERVALS = 5;

/** 目盛りの間に使う、きりのいい数（1・2・2.5・5 の 10 倍ずつ） */
function niceSteps(minimum: number): number[] {
  const steps: number[] = [];
  for (let power = 0; steps.length < 40; power += 1) {
    for (const base of [1, 2, 2.5, 5]) {
      const step = base * 10 ** power;
      if (step >= minimum) {
        steps.push(step);
      }
    }
  }
  return steps;
}

/**
 * 縦の範囲と目盛りの間を決める。目盛りの間は step から始めて、目盛りが MAX_TICK_INTERVALS + 1 本に収まるまで、
 * きりのいい数（20 → 25 → 50 → 100 …）に広げる。
 * 下は 0 から（速さが 0 に近い人でも、増えたのが分かるように）。
 * 上は、いちばん大きい値に1割の余白を足し、目盛りの間の倍数に切り上げる（目盛りの数をきりのいい数にするため）
 * @param step いちばん細かい目盛りの間
 * @param fixedMax 上を決め打ちにするとき（正確率は 100%）。このときは下を 0 にせず、いちばん小さい値の少し下の
 *   目盛りの間の倍数にする。正確率は 90% 台に集まりやすく、0〜100% だと変化が見えないため（画面確認 2026-11-16）。
 *   fixedMax は、使う目盛りの間（5・10・20・25・50 など）で割り切れる数にすること
 */
export function chartRange(values: readonly (number | null)[], step: number, fixedMax?: number): ChartScale {
  const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value));
  const steps = niceSteps(step > 0 ? step : 1);
  let scale: ChartScale = { min: 0, max: 0, step: steps[0] ?? 1 };
  for (const candidate of steps) {
    scale = scaleFor(numbers, candidate, fixedMax);
    if ((scale.max - scale.min) / candidate <= MAX_TICK_INTERVALS) {
      return scale;
    }
  }
  return scale;
}

/** 目盛りの間を1つに決めたときの範囲 */
function scaleFor(numbers: readonly number[], step: number, fixedMax: number | undefined): ChartScale {
  if (fixedMax !== undefined) {
    const lowest = numbers.length === 0 ? 0 : Math.min(...numbers);
    const min = Math.floor((lowest - step / 2) / step) * step;
    return { min: Math.min(Math.max(0, min), fixedMax - step), max: fixedMax, step };
  }
  const top = numbers.length === 0 ? 0 : Math.max(...numbers);
  return { min: 0, max: Math.max(step, Math.ceil((top * 1.1) / step) * step), step };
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
