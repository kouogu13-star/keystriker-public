// お題のどのかなが「CPU の弱点」かを決める（C2「苦手キーが敵の弱点」）。
// 苦手キー（weakKeys.ts）を打ち方に含むかなが弱点。例: 苦手キーが h なら「は（ha）」と「し（shi）」に印が付く。
// 画面に依存しない純粋な関数にして、単体テストで確かめる。

import { basicStrokeKeysByKana } from "../engines/japanese/basicStrokes";
import { buildUnits } from "../engines/japanese/units";

/**
 * 弱点のかなの位置（0 始まり）。苦手キーが無ければ空（印を出さない）。
 * 次のどちらかに苦手キーが入っているかなに付ける（2026-11-13 おぐこう確定）
 * - 基本の打ち方で、そのかなを打つときに押すキー（前からの決まり。っ の重ね打ちの子音もここで入る）
 * - 普通のかな（拗音の組も含む）の、どれかの打ち方（romajiTable の候補すべて）。
 *   shi・chi・tsu・fu・ji のような別の打ち方で打つ人の苦手キー（h・c・s・f・j）は、基本の打ち方には出てこないので、
 *   基本の打ち方だけで見ると、し・ち・つ・ふ・じ に印が付かず、c・j・f が苦手キーの人にはどこにも付かなかった
 *   （0a11c87 のレビューの 4-a）。基本の打ち方の人にも同じ印が付くが、その人の苦手キーに h などが選ばれるのは、
 *   は行などのミスが多いときだけなので、困ることは少ない
 * 「ん」と「っ」は、別の打ち方（xn・xtu・ltu など）を見ない。見ると、苦手キーが x・u・t などの人で、
 * ほとんど使われない打ち方のために、ん・っ に印が付いてしまうため
 * 拗音の組（しゃ など）は、前からの決まりどおり、組の1文字目（し）に付ける（ゃ には付けない）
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
  // 普通のかなは、どれかの打ち方に苦手キーが入っていれば付ける。position は、その単位の1文字目の位置
  let position = 0;
  for (const unit of buildUnits(reading)) {
    const inSomeSpelling = unit.candidates.some((candidate) => Array.from(candidate).some((key) => weak.has(key)));
    if (unit.kind === "normal" && inSomeSpelling) {
      indexes.add(position);
    }
    position += unit.kanaLength;
  }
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
