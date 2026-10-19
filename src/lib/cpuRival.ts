// CPU ライバルの進み方を計算する。
// CPU は、お題を「基本の打ち方」で、決まった速さ（WPM）のまま一定のペースで打つ。
// 画面に依存しない純粋な関数にして、「経過時間 → いま何かな目か」を単体テストで確かめる。
// 位置は毎回「経過時間」から計算し直す（前の位置に足していかない）。
// タブを裏に回して画面の更新が止まっても、ずれがたまらず、戻った瞬間に正しい位置へ飛ぶため。
// CPU は 0 ちょうどではなく、反応時間（cpuSpeed.ts の CPU_REACTION_MS）だけ遅れて打ち始める。

import { CPU_REACTION_MS } from "./cpuSpeed";

/** 1単語を5打と数える（stats.ts の WPM と同じ物差しにする） */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

/** 0 からの経過時間のうち、CPU が実際に打っていた時間。反応時間の分を引き、それより前なら 0 */
function typingMsAt(elapsedMs: number): number {
  return Math.max(0, elapsedMs - CPU_REACTION_MS);
}

/** CPU の速さ（WPM）が、正の有限の数でないとき（使い方のミス） */
export class InvalidWpmError extends Error {
  readonly wpm: number;

  constructor(wpm: number) {
    super(`CPU の速さは 0 より大きい数にしてください: ${wpm}`);
    this.name = "InvalidWpmError";
    this.wpm = wpm;
  }
}

function assertValidWpm(wpm: number): void {
  if (!Number.isFinite(wpm) || wpm <= 0) {
    throw new InvalidWpmError(wpm);
  }
}

/**
 * CPU が1秒に打つキーの数（WPM × 5 ÷ 60）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 */
export function cpuKeysPerSecond(wpm: number): number {
  assertValidWpm(wpm);
  return (wpm * KEYS_PER_WORD) / 60;
}

/**
 * CPU が、いま何かな打ち切ったか。
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒。反応時間が過ぎるまでは 0かな
 * @param wpm CPU の速さ
 * @param progress 基本の打ち方で、1キーごとの「打ち切ったかなの数」（basicStrokeProgress の返り値）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 */
export function cpuKanaAt(elapsedMs: number, wpm: number, progress: readonly number[]): number {
  assertValidWpm(wpm);
  // 小数の秒 × キー数/秒 にすると誤差が出るので、ミリ秒のまま掛けてから、最後に1回だけ割る
  const typedKeys = Math.floor((typingMsAt(elapsedMs) * wpm * KEYS_PER_WORD) / MS_PER_MINUTE);
  const index = Math.min(typedKeys, progress.length) - 1;
  // 1キーも打っていなければ、0かな
  return index < 0 ? 0 : (progress[index] ?? 0);
}

/**
 * CPU の位置（何かな目か）が、次に変わるまでのミリ秒。もう変わらない（打ち切った）なら null。
 * 画面は、この時間だけ待ってから CPU のカーソルを動かす。1秒に何十回も描き直さずに済み、
 * 動く時刻もずれない（「スタート！」の表示と同じ考え方。raceFlow.ts の nextDisplayChangeMs）
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 */
export function cpuNextChangeMs(elapsedMs: number, wpm: number, progress: readonly number[]): number | null {
  const current = cpuKanaAt(elapsedMs, wpm, progress);
  // 「ん」の nn の1打目のように、キーを打ってもかなの数が増えないところは飛ばして、次に増えるキーを探す
  const nextIndex = progress.findIndex((kana) => kana > current);
  if (nextIndex < 0) {
    return null;
  }
  // nextIndex 番目（0 始まり）のキーを打ち終えるのは、反応時間 + (nextIndex + 1) キー分の時間がたったとき。
  // 切り上げて整数のミリ秒にし、待った後に確実に次の位置へ進んでいるようにする
  const changeAtMs = cpuFinishMs(wpm, nextIndex + 1);
  return Math.max(0, Math.ceil(changeAtMs - Math.max(0, elapsedMs)));
}

/**
 * CPU がお題を打ち切るまでの、カウントダウンの 0 からのミリ秒（CPU のタイム）。反応時間も含める。
 * @param wpm CPU の速さ
 * @param totalKeys 基本の打ち方のキー数（basicStrokeProgress の返り値の長さ）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 */
export function cpuFinishMs(wpm: number, totalKeys: number): number {
  assertValidWpm(wpm);
  return CPU_REACTION_MS + (Math.max(0, totalKeys) * MS_PER_MINUTE) / (wpm * KEYS_PER_WORD);
}
