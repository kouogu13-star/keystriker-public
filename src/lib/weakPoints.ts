// お題のどのかなが「CPU の弱点」かを決める（C2「苦手キーが敵の弱点」）。
// 苦手キー（weakKeys.ts）を、基本の打ち方に含むかなが弱点。例: 苦手キーが h なら「は（ha）」に印が付く。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import { basicStrokeKeysByKana } from "../engines/japanese/basicStrokes";

/**
 * 弱点のかなの位置（0 始まり）。苦手キーが無ければ空（印を出さない）
 * @param reading お題の読み
 * @param weakKeys 苦手キー（weakKeysFrom の key。多くて3つ）
 */
export function weakKanaIndexes(reading: string, weakKeys: readonly string[]): ReadonlySet<number> {
  const indexes = new Set<number>();
  if (weakKeys.length === 0) {
    return indexes;
  }
  const weak = new Set(weakKeys);
  basicStrokeKeysByKana(reading).forEach((keys, index) => {
    if (keys.some((key) => weak.has(key))) {
      indexes.add(index);
    }
  });
  return indexes;
}

/**
 * 1キーで打ち終えたかなのうち、「弱点を正しく打った」ことになる位置（0 始まり）。
 * 弱点のかなを、ミスなしで打ち終えたときだけ数える（おぐこう確定 2026-10-26）。
 * 1キーで2かな以上打ち終えることがある（拗音、「ん」の次のキーなど）ので、間のかなを全部見る
 * @param completedBefore キーを押す前に打ち終えていたかなの数
 * @param completedAfter キーを押した後に打ち終えていたかなの数
 * @param weakIndexes 弱点のかなの位置（weakKanaIndexes）
 * @param missedIndexes ミスしたかなの位置（このキーのミスも含めて渡す）
 */
export function weakHitsOnKey(
  completedBefore: number,
  completedAfter: number,
  weakIndexes: ReadonlySet<number>,
  missedIndexes: ReadonlySet<number>,
): number[] {
  const hits: number[] = [];
  for (let index = completedBefore; index < completedAfter; index += 1) {
    if (weakIndexes.has(index) && !missedIndexes.has(index)) {
      hits.push(index);
    }
  }
  return hits;
}
