// 1回のプレイの成績（タイム・反応時間・WPM・正確率・ミス数）を計算する。
// KeystrokeLog（言語共通の打鍵ログ）だけを見るので、英語エンジンを足してもそのまま使える。
// 画面に依存しない純粋な関数（同じ入力なら必ず同じ結果）にして、単体テストで確かめる。

import type { KeystrokeLog } from "@/types/typing";
import { typingWpm } from "./sessionRecord";

export interface SessionStats {
  /** タイム（カウントダウンの 0 から打ち切りまでのミリ秒） */
  readonly elapsedMs: number;
  /** 反応時間（カウントダウンの 0 から、最初に押したキーまでのミリ秒） */
  readonly reactionMs: number;
  /** 押したキーの数（判定に回したものだけ） */
  readonly totalKeys: number;
  /** 正しく押したキーの数 */
  readonly correctKeys: number;
  /** 違うキーを押した回数 */
  readonly missKeys: number;
  /** 正確率（0〜1）。1打もしていないときは null（0で割らないため） */
  readonly accuracy: number | null;
  /**
   * WPM（打つ速さ。最初に押したキーから打ち切りまでで測る。sessionRecord.ts の typingWpm）。
   * 成長する CPU の WPM と同じ物差しにして、結果の欄で見比べられるようにする（おぐこう確定 2026-10-23）。
   * 測れないとき（数えるキーが 0、打っていた時間が 0）は null（0で割らないため）
   */
  readonly wpm: number | null;
}

/**
 * @param logs 打鍵ログ（キーの数と正誤だけを使う。ログの時刻は使わない）
 * @param elapsedMs タイム（ミリ秒）。raceFlow の raceElapsedMs で、performance.now の時計から測った値を渡す。
 *   ログの時刻（Date.now）から出さないのは、勝ち負けと同じ時計にそろえ、2つの時計を混ぜないため
 * @param reactionMs 反応時間（ミリ秒）。0 の時刻から最初のキーの event.timeStamp までを、同じ時計で測った値
 */
export function computeStats(logs: readonly KeystrokeLog[], elapsedMs: number, reactionMs: number): SessionStats {
  const totalKeys = logs.length;
  const correctKeys = logs.filter((log) => log.isCorrect).length;
  const missKeys = totalKeys - correctKeys;

  // マイナスや数でない値が来ても、壊れた数を出さないよう 0 として扱う
  const safeElapsedMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  // 反応時間は、0 からタイムまでの間に収める（最初のキーは、打ち切るより後には押せないため）
  const safeReactionMs = Number.isFinite(reactionMs) ? Math.min(Math.max(0, reactionMs), safeElapsedMs) : 0;

  return {
    elapsedMs: safeElapsedMs,
    reactionMs: safeReactionMs,
    totalKeys,
    correctKeys,
    missKeys,
    accuracy: totalKeys === 0 ? null : correctKeys / totalKeys,
    wpm: typingWpm({
      durationMs: safeElapsedMs,
      reactionMs: safeReactionMs,
      correctKeys,
      // 最初のキーが正しかったときだけ、そのキーを数えない（測り始めのキーを打つ時間は入っていないため）
      firstKeyCorrect: logs[0]?.isCorrect ?? false,
    }),
  };
}

/**
 * 数を小数1桁の文字にする。null なら empty（「—」など）を返す。
 * toFixed だけだと 0.05 のような境目で丸めがずれることがあるので、先に10倍して四捨五入する。
 */
export function formatOneDecimal(value: number | null, empty: string): string {
  if (value === null || !Number.isFinite(value)) {
    return empty;
  }
  return (Math.round(value * 10) / 10).toFixed(1);
}
