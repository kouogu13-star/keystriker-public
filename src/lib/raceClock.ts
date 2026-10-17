// 競走（カウントダウン・タイム・勝ち負け）で使う時計。
// performance.now() の時計だけを使い、打鍵の記録に入れている Date.now() とは混ぜない。
// - performance.now() は、PC の時計の自動修正で戻ったり飛んだりしない（Date.now() はそれが起きうる）
// - キーを押したときの event.timeStamp も、performance.now() と同じ時計の時刻
//
// 混ざりを型で止めるため、この時計の時刻には PerfMs という印付きの型を使う（ブランド型）。
// 中身はただの数だが、ふつうの number（Date.now() の値など）をそのまま PerfMs として渡すと型エラーになる。
// PerfMs を作れるのは、このファイルの perfNow / fromEventTime / addMs だけ。

declare const perfMsBrand: unique symbol;

/** performance.now() の時計の時刻（ミリ秒） */
export type PerfMs = number & { readonly [perfMsBrand]: true };

/** いまの時刻（performance.now()） */
export function perfNow(): PerfMs {
  return performance.now() as PerfMs;
}

/**
 * キーを押した時刻（event.timeStamp）を、この時計の時刻として受け取る。
 * 今のブラウザでは、event.timeStamp は performance.now() と同じ時計の値
 */
export function fromEventTime(timeStamp: number): PerfMs {
  return timeStamp as PerfMs;
}

/** 時刻に、ミリ秒を足す（カウントダウンの 0 の時刻を、始めた時刻から決めるときなど） */
export function addMs(time: PerfMs, ms: number): PerfMs {
  return (time + ms) as PerfMs;
}

/** from から to までのミリ秒。to の方が前なら 0（マイナスにしない） */
export function elapsedMsBetween(from: PerfMs, to: PerfMs): number {
  return Math.max(0, to - from);
}
