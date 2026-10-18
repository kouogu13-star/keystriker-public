// 読み（ひらがな）を、画面に出すための形に直す。
// 画面の表示専用の小さな関数たち。判定そのものはエンジンの仕事で、ここでは書かない。

export interface ReadingParts {
  readonly done: string;
  readonly rest: string;
}

/** かな1文字の状態。打てた / いま打つ / まだ */
export type CellState = "done" | "current" | "rest";

/** 画面に並べる、かな1文字ぶんの情報 */
export interface ReadingCell {
  readonly char: string;
  readonly state: CellState;
  /** このかなで1回でもミスしたか（ミスの跡を残すため） */
  readonly missed: boolean;
}

/** 範囲外の値が来ても壊れないようにする（0 〜 length に収め、小数は切り捨て） */
function clampCount(count: number, length: number): number {
  return Math.min(Math.max(Math.trunc(count), 0), length);
}

/**
 * @param reading お題の読み
 * @param completedKana 打ち切ったかなの数（エンジンの getProgress().completedKana）
 */
export function splitReading(reading: string, completedKana: number): ReadingParts {
  // Array.from は、サロゲートペアも1文字として数える（エンジンの数え方に合わせる）
  const chars = Array.from(reading);
  const count = clampCount(completedKana, chars.length);
  return {
    done: chars.slice(0, count).join(""),
    rest: chars.slice(count).join(""),
  };
}

/**
 * 読みを、かな1文字ずつの表示情報に分ける。
 * 色だけに頼らない表示（下線・枠・✕印）を画面側で付けられるよう、状態を文字で持たせる。
 *
 * @param reading お題の読み
 * @param completedKana 打ち切ったかなの数（エンジンの getProgress().completedKana）
 * @param missedIndexes ミスしたかなの位置（0 始まり）
 */
export function buildReadingCells(
  reading: string,
  completedKana: number,
  missedIndexes: ReadonlySet<number>,
): ReadingCell[] {
  const chars = Array.from(reading);
  const count = clampCount(completedKana, chars.length);
  return chars.map((char, index) => {
    let state: CellState = "rest";
    if (index < count) {
      state = "done";
    } else if (index === count) {
      // 打ち切っていない最初のかなが「いま打つかな」。全部打ち切ったら、どれも current にならない
      state = "current";
    }
    return { char, state, missed: missedIndexes.has(index) };
  });
}

/** CPU のカーソル（▼）を置く場所 */
export interface CpuMarker {
  /** ▼ を置くかなの位置（0 始まり）。CPU が打っているかな。打ち切った後は最後のかな */
  readonly index: number;
  /** CPU がお題を打ち切ったか（「CPU ゴール」を出す） */
  readonly finished: boolean;
}

/**
 * CPU のカーソルの場所を決める。
 * @param cpuKana CPU が打ち切ったかなの数（cpuRival.ts の cpuKanaAt）
 * @param totalKana お題のかなの数
 */
export function cpuMarker(cpuKana: number, totalKana: number): CpuMarker {
  const lastIndex = Math.max(0, totalKana - 1);
  const count = clampCount(cpuKana, totalKana);
  return { index: Math.min(count, lastIndex), finished: totalKana > 0 && count >= totalKana };
}

/**
 * ミスしたかなの位置を足した、新しい集合を返す。
 * 元の集合は変えない（React の state は、作り直さないと再描画されないため）。
 */
export function addMissedIndex(missedIndexes: ReadonlySet<number>, index: number): ReadonlySet<number> {
  if (missedIndexes.has(index)) {
    // 変化がないときは同じものを返し、無駄な再描画を避ける
    return missedIndexes;
  }
  const next = new Set(missedIndexes);
  next.add(index);
  return next;
}
