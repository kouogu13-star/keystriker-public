// 1回のプレイの成績（タイム・WPM・正確率・ミス数）を計算する。
// KeystrokeLog（言語共通の打鍵ログ）だけを見るので、英語エンジンを足してもそのまま使える。
// 画面に依存しない純粋な関数（同じ入力なら必ず同じ結果）にして、単体テストで確かめる。

import type { KeystrokeLog } from "@/types/typing";

/** 1単語を5打と数える（英語の WPM の決まりごと）。日本語もローマ字の打鍵数で数える */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

export interface SessionStats {
  /** タイム（カウントダウンの 0 から打ち切りまでのミリ秒） */
  readonly elapsedMs: number;
  /** 押したキーの数（判定に回したものだけ） */
  readonly totalKeys: number;
  /** 正しく押したキーの数 */
  readonly correctKeys: number;
  /** 違うキーを押した回数 */
  readonly missKeys: number;
  /** 正確率（0〜1）。1打もしていないときは null（0で割らないため） */
  readonly accuracy: number | null;
  /** WPM（正しいキー数 ÷ 5 ÷ 経過分）。経過時間が0のときは null（0で割らないため） */
  readonly wpm: number | null;
}

/**
 * @param logs 打鍵ログ（キーの数と正誤だけを使う。ログの時刻は使わない）
 * @param elapsedMs タイム（ミリ秒）。raceFlow の raceElapsedMs で、performance.now の時計から測った値を渡す。
 *   ログの時刻（Date.now）から出さないのは、勝ち負けと同じ時計にそろえ、2つの時計を混ぜないため
 */
export function computeStats(logs: readonly KeystrokeLog[], elapsedMs: number): SessionStats {
  const totalKeys = logs.length;
  const correctKeys = logs.filter((log) => log.isCorrect).length;
  const missKeys = totalKeys - correctKeys;

  // マイナスや数でない値が来ても、壊れた数を出さないよう 0 として扱う
  const safeElapsedMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;

  return {
    elapsedMs: safeElapsedMs,
    totalKeys,
    correctKeys,
    missKeys,
    accuracy: totalKeys === 0 ? null : correctKeys / totalKeys,
    wpm: safeElapsedMs === 0 ? null : correctKeys / KEYS_PER_WORD / (safeElapsedMs / MS_PER_MINUTE),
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
