// お題を「基本の打ち方」で打ったときの、1キーごとの進み具合を求める。
// 弱点の印 ◆ は、この打ち方で決める。CPU ライバルは、画面に見せている打ち方（shownStrokeProgress）で進む。
//
// 基本の打ち方は、エンジンの peekExpectedKey（次に押すべきキー）を順に押した打ち方と同じにする。
// 「ん」を n 1回で打てるか、「っ」を重ね打ちにするか、といった決まりをここに書き直すと、
// エンジンと2か所に分かれてずれるため。エンジンに実際に打たせて、その進み具合を記録する。

import { BasicStrokeError } from "./errors";
import { JapaneseEngine } from "./japaneseEngine";

/** 1かなに付き、多くても4打（例: xtsu）で済む。無限ループを防ぐための上限の倍率 */
const MAX_KEYS_PER_KANA = 4;

/** 基本の打ち方で打ったときの、1キーごとの記録 */
interface BasicStroke {
  /** 押したキー */
  readonly key: string;
  /** そのキーを押した後の「打ち切ったかなの数」 */
  readonly completedKana: number;
}

/**
 * エンジンに基本の打ち方（peekExpectedKey の順）で打たせて、1キーごとに記録する。
 * 判定の決まりはエンジンのまま（ここでは書き直さない）
 */
function typeBasicStrokes(reading: string, preferHepburn = false): BasicStroke[] {
  const engine = new JapaneseEngine({ preferHepburn });
  engine.start(reading, reading);

  const strokes: BasicStroke[] = [];
  const limit = Array.from(reading).length * MAX_KEYS_PER_KANA;
  while (!engine.isFinished()) {
    const key = engine.peekExpectedKey();
    if (key === null || strokes.length >= limit) {
      throw new BasicStrokeError(reading);
    }
    const result = engine.handleKey(key);
    if (!result.isCorrect) {
      throw new BasicStrokeError(reading);
    }
    strokes.push({ key, completedKana: engine.getProgress().completedKana });
  }
  return strokes;
}

/**
 * 基本の打ち方で、1キー押すごとに「打ち切ったかなの数」がいくつになるかを並べる。
 * 返り値の長さが、基本の打ち方のキー数。最後の値は、お題のかなの数。
 * 例: 「あん」→ a・n・n で [1, 1, 2]（最後の「ん」は nn が揃うまで打ち切らない）
 * @throws EmptyReadingError 読みが空のとき
 * @throws UnsupportedCharacterError 対応していない文字が入っているとき
 * @throws BasicStrokeError エンジンが示すキーで打ち切れなかったとき（エンジンの不具合）
 */
export function basicStrokeProgress(reading: string): readonly number[] {
  return typeBasicStrokes(reading).map((stroke) => stroke.completedKana);
}

/**
 * 画面に見せている打ち方（ヘボン式。shi・tsu・ju）で打ったときの、1キーごとの進み具合。CPU の進み方に使う（2026-12-29）。
 * 前は CPU だけ基本の打ち方（si・tu・zyu）の打数で走り、見せたとおりに打つ人は1試合に平均2打ぶん不利だった。
 * si と打つ人は、逆に平均2打ぶん有利になる。見せている打ち方を基準にする
 */
export function shownStrokeProgress(reading: string): readonly number[] {
  return typeBasicStrokes(reading, true).map((stroke) => stroke.completedKana);
}

/** 画面に見せている打ち方で押すキーの集まり。苦手キーを練習できる語を選ぶのに使う（match.ts） */
export function shownKeys(reading: string): ReadonlySet<string> {
  return new Set(typeBasicStrokes(reading, true).map((stroke) => stroke.key));
}

/**
 * 基本の打ち方で、かな1文字ごとに押すキーを集める（C2 の弱点の印に使う）。
 * キーは、押す直前に「打っている途中だったかな」のものとして数える。
 * 例: 「しか」→ [["s", "h", "i"], ["k", "a"]]
 * @throws EmptyReadingError / UnsupportedCharacterError / BasicStrokeError（basicStrokeProgress と同じ）
 */
export function basicStrokeKeysByKana(reading: string): readonly (readonly string[])[] {
  const kanaCount = Array.from(reading).length;
  const keysByKana: string[][] = Array.from({ length: kanaCount }, () => []);
  let typing = 0;
  for (const stroke of typeBasicStrokes(reading)) {
    // 押す直前に打っていたかな。打ち切った数を超えないよう、最後のかなで止める
    keysByKana[Math.min(typing, kanaCount - 1)]?.push(stroke.key);
    typing = stroke.completedKana;
  }
  return keysByKana;
}
