// 1回のプレイの成績（タイム・WPM・正確率・ミス数）を計算する。
// KeystrokeLog（言語共通の打鍵ログ）だけを見るので、英語エンジンを足してもそのまま使える。
// 画面に依存しない純粋な関数（同じ入力なら必ず同じ結果）にして、単体テストで確かめる。

import type { KeystrokeLog } from "@/types/typing";

/** 1単語を5打と数える（英語の WPM の決まりごと）。日本語もローマ字の打鍵数で数える */
const KEYS_PER_WORD = 5;
const MS_PER_MINUTE = 60_000;

export interface SessionStats {
  /** 最初の1打から最後の1打までのミリ秒 */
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

export function computeStats(logs: readonly KeystrokeLog[]): SessionStats {
  const totalKeys = logs.length;
  const correctKeys = logs.filter((log) => log.isCorrect).length;
  const missKeys = totalKeys - correctKeys;

  const first = logs[0];
  const last = logs[logs.length - 1];
  // ログが0件なら経過時間も0。時計が戻ってもマイナスにしない
  const elapsedMs = first === undefined || last === undefined ? 0 : Math.max(0, last.timestamp - first.timestamp);

  return {
    elapsedMs,
    totalKeys,
    correctKeys,
    missKeys,
    accuracy: totalKeys === 0 ? null : correctKeys / totalKeys,
    wpm: elapsedMs === 0 ? null : correctKeys / KEYS_PER_WORD / (elapsedMs / MS_PER_MINUTE),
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
