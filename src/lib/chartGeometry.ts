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

/**
 * 目盛りの間の候補。最初は渡された step そのもの、そのあとは step より大きい、きりのいい数（1・2・2.5・5 の 10 倍ずつ）。
 * fixedMax があるときは、それを割り切れる数だけを残す（上の端に目盛りがちょうど来るように）。
 * 前は step もきりのいい数に切り上げていたので、30 を渡すと 50 から始まっていた（Claude Code のレビュー ef649b1 の「低」）
 */
function stepCandidates(step: number, fixedMax: number | undefined): number[] {
  const divides = (candidate: number): boolean => fixedMax === undefined || fixedMax % candidate === 0;
  const steps: number[] = divides(step) ? [step] : [];
  for (let power = -2; power <= 15; power += 1) {
    for (const base of [1, 2, 2.5, 5]) {
      const candidate = base * 10 ** power;
      if (candidate > step && divides(candidate)) {
        steps.push(candidate);
      }
    }
  }
  // fixedMax を割り切れるきりのいい数が少ないとき（90 なら 5・10 だけ）でも目盛りが収まるように、
  // fixedMax を 1〜MAX_TICK_INTERVALS 等分した数（90 なら 18・22.5・30・45・90）も候補に入れる
  if (fixedMax !== undefined) {
    for (let parts = 1; parts <= MAX_TICK_INTERVALS; parts += 1) {
      const candidate = fixedMax / parts;
      if (candidate > step && !steps.includes(candidate)) {
        steps.push(candidate);
      }
    }
  }
  // 細かい間から順に試す（最初の候補 step は、いちばん小さいので先頭のまま）
  return steps.sort((a, b) => a - b);
}

/**
 * 縦の範囲と目盛りの間を決める。目盛りの間は step から始めて、目盛りが MAX_TICK_INTERVALS + 1 本に収まるまで、
 * きりのいい数（20 → 25 → 50 → 100 …）に広げる。
 * 下は 0 から（速さが 0 に近い人でも、増えたのが分かるように）。
 * 上は、いちばん大きい値に1割の余白を足し、目盛りの間の倍数に切り上げる（目盛りの数をきりのいい数にするため）
 * @param step いちばん細かい目盛りの間
 * @param fixedMax 上を決め打ちにするとき（正確率は 100%）。このときは下を 0 にせず、いちばん小さい値の少し下の
 *   目盛りの間の倍数にする。正確率は 90% 台に集まりやすく、0〜100% だと変化が見えないため（画面確認 2026-11-16）。
 *   目盛りの間は、fixedMax を割り切れるものだけを使う
 */
export function chartRange(values: readonly (number | null)[], step: number, fixedMax?: number): ChartScale {
  const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value));
  const safeStep = step > 0 && Number.isFinite(step) ? step : 1;
  const steps = stepCandidates(safeStep, fixedMax);
  // 割り切れる候補が1つも無いとき（fixedMax が小数など）は、渡された step のまま使う
  if (steps.length === 0) {
    return scaleFor(numbers, safeStep, fixedMax);
  }
  let scale: ChartScale = { min: 0, max: 0, step: safeStep };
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
