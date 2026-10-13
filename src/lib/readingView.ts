// 読み（ひらがな）を、「もう打てた部分」と「まだの部分」に分ける。
// 画面の表示専用の小さな関数。判定そのものはエンジンの仕事で、ここでは書かない。

export interface ReadingParts {
  readonly done: string;
  readonly rest: string;
}

/**
 * @param reading お題の読み
 * @param completedKana 打ち切ったかなの数（エンジンの getProgress().completedKana）
 */
export function splitReading(reading: string, completedKana: number): ReadingParts {
  // Array.from は、サロゲートペアも1文字として数える（エンジンの数え方に合わせる）
  const chars = Array.from(reading);
  // 範囲外の値が来ても壊れないようにする（0 〜 文字数 に収める）
  const count = Math.min(Math.max(Math.trunc(completedKana), 0), chars.length);
  return {
    done: chars.slice(0, count).join(""),
    rest: chars.slice(count).join(""),
  };
}
