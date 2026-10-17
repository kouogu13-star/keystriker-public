// お題を「基本の打ち方」で打ったときの、1キーごとの進み具合を求める。
// CPU ライバルは、この打ち方で一定のペースで進む。
//
// 基本の打ち方は、エンジンの peekExpectedKey（次に押すべきキー）を順に押した打ち方と同じにする。
// 「ん」を n 1回で打てるか、「っ」を重ね打ちにするか、といった決まりをここに書き直すと、
// エンジンと2か所に分かれてずれるため。エンジンに実際に打たせて、その進み具合を記録する。

import { BasicStrokeError } from "./errors";
import { JapaneseEngine } from "./japaneseEngine";

/** 1かなに付き、多くても4打（例: xtsu）で済む。無限ループを防ぐための上限の倍率 */
const MAX_KEYS_PER_KANA = 4;

/**
 * 基本の打ち方で、1キー押すごとに「打ち切ったかなの数」がいくつになるかを並べる。
 * 返り値の長さが、基本の打ち方のキー数。最後の値は、お題のかなの数。
 * 例: 「あん」→ a・n・n で [1, 1, 2]（最後の「ん」は nn が揃うまで打ち切らない）
 * @throws EmptyReadingError 読みが空のとき
 * @throws UnsupportedCharacterError 対応していない文字が入っているとき
 * @throws BasicStrokeError エンジンが示すキーで打ち切れなかったとき（エンジンの不具合）
 */
export function basicStrokeProgress(reading: string): readonly number[] {
  const engine = new JapaneseEngine();
  engine.start(reading, reading);

  const progress: number[] = [];
  const limit = Array.from(reading).length * MAX_KEYS_PER_KANA;
  while (!engine.isFinished()) {
    const key = engine.peekExpectedKey();
    if (key === null || progress.length >= limit) {
      throw new BasicStrokeError(reading);
    }
    const result = engine.handleKey(key);
    if (!result.isCorrect) {
      throw new BasicStrokeError(reading);
    }
    progress.push(engine.getProgress().completedKana);
  }
  return progress;
}
