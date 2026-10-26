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
