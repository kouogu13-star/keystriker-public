// CPU ライバルの進み方を計算する。
// CPU は、お題を「基本の打ち方」で打つ。動き方は1つだけ（おぐこう確定 2026-10-23）:
//   反応時間（reactionMs）の時刻に1キー目を押し、その後は決まった速さ（WPM）のまま一定のペースで打つ。
//   k キー目を押すのは「反応時間 + (k − 1) × 1キーの時間」。1キーの時間 = 60,000 ÷ (WPM × 5) ミリ秒
// 固定の3段階（反応 0.4秒）も、成長する CPU（自分の記録から決めた反応時間と WPM）も、この同じ関数で動かす。
// 自分の打つ速さを「最初に押したキーから」測るのと、ぴったり同じ形にするため（sessionRecord.ts の typingWpm）。
// 画面に依存しない純粋な関数にして、「経過時間 → いま何かな目か」を単体テストで確かめる。
// 位置は毎回「経過時間」から計算し直す（前の位置に足していかない）。
// タブを裏に回して画面の更新が止まっても、ずれがたまらず、戻った瞬間に正しい位置へ飛ぶため。

/** 1単語を5打と数える（stats.ts の WPM と同じ物差しにする） */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

/** CPU の動き方。速さと、1キー目を押すまでの時間 */
export interface CpuPace {
  /** 打つ速さ（WPM）。0 より大きい数 */
  readonly wpm: number;
  /** カウントダウンの 0 から、1キー目を押すまでのミリ秒。0 以上 */
  readonly reactionMs: number;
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

/** CPU の反応時間が、0 以上の有限の数でないとき（使い方のミス） */
export class InvalidReactionError extends Error {
  readonly reactionMs: number;

  constructor(reactionMs: number) {
    super(`CPU の反応時間は 0 以上の数にしてください: ${reactionMs}`);
    this.name = "InvalidReactionError";
    this.reactionMs = reactionMs;
  }
}

function assertValidWpm(wpm: number): void {
  if (!Number.isFinite(wpm) || wpm <= 0) {
    throw new InvalidWpmError(wpm);
  }
}

function assertValidPace(pace: CpuPace): void {
  assertValidWpm(pace.wpm);
  if (!Number.isFinite(pace.reactionMs) || pace.reactionMs < 0) {
    throw new InvalidReactionError(pace.reactionMs);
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
 * k キー目（1 始まり）を押す時刻（カウントダウンの 0 からのミリ秒）。
 * 呼ぶ前に assertValidPace で確かめておくこと
 */
function keyPressedAtMs(pace: CpuPace, key: number): number {
  return pace.reactionMs + (Math.max(0, key - 1) * MS_PER_MINUTE) / (pace.wpm * KEYS_PER_WORD);
}

/**
 * CPU が、いま何かな打ち切ったか。
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒。反応時間より前は 0かな
 * @param pace CPU の動き方
 * @param progress 基本の打ち方で、1キーごとの「打ち切ったかなの数」（basicStrokeProgress の返り値）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuKanaAt(elapsedMs: number, pace: CpuPace, progress: readonly number[]): number {
  assertValidPace(pace);
  if (!(elapsedMs >= pace.reactionMs)) {
    // 反応時間より前（と、数でない時間）は、まだ1キーも押していない
    return 0;
  }
  // 反応時間に1キー目、その後は1キーの時間ごとに1キーずつ。
  // 小数の秒 × キー数/秒 にすると誤差が出るので、ミリ秒のまま掛けてから、最後に1回だけ割る
  const typedKeys = 1 + Math.floor(((elapsedMs - pace.reactionMs) * pace.wpm * KEYS_PER_WORD) / MS_PER_MINUTE);
  const index = Math.min(typedKeys, progress.length) - 1;
  // お題が空なら、0かな
  return index < 0 ? 0 : (progress[index] ?? 0);
}

/**
 * CPU の位置（何かな目か）が、次に変わるまでのミリ秒。もう変わらない（打ち切った）なら null。
 * 画面は、この時間だけ待ってから CPU のカーソルを動かす。1秒に何十回も描き直さずに済み、
 * 動く時刻もずれない（「スタート！」の表示と同じ考え方。raceFlow.ts の nextDisplayChangeMs）
 * @param elapsedMs カウントダウンの 0 からの経過ミリ秒
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuNextChangeMs(elapsedMs: number, pace: CpuPace, progress: readonly number[]): number | null {
  const current = cpuKanaAt(elapsedMs, pace, progress);
  // 「ん」の nn の1打目のように、キーを打ってもかなの数が増えないところは飛ばして、次に増えるキーを探す
  const nextIndex = progress.findIndex((kana) => kana > current);
  if (nextIndex < 0) {
    return null;
  }
  // nextIndex 番目（0 始まり）のキーは、(nextIndex + 1) キー目。それを押す時刻まで待つ。
  // 切り上げて整数のミリ秒にし、待った後に確実に次の位置へ進んでいるようにする
  const changeAtMs = keyPressedAtMs(pace, nextIndex + 1);
  return Math.max(0, Math.ceil(changeAtMs - Math.max(0, elapsedMs)));
}

/**
 * CPU がお題を打ち切るまでの、カウントダウンの 0 からのミリ秒（CPU のタイム）。
 * 最後のキーを押す時刻 = 反応時間 + (キー数 − 1) × 1キーの時間
 * @param pace CPU の動き方
 * @param totalKeys 基本の打ち方のキー数（basicStrokeProgress の返り値の長さ）
 * @throws InvalidWpmError wpm が 0 以下、または数でないとき
 * @throws InvalidReactionError reactionMs がマイナス、または数でないとき
 */
export function cpuFinishMs(pace: CpuPace, totalKeys: number): number {
  assertValidPace(pace);
  return keyPressedAtMs(pace, totalKeys);
}
