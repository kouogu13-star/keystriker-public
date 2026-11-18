// キー別ミス集計。どのキーを押すべきところで間違えやすいかを数える。
// KeystrokeLog（言語共通の打鍵ログ）だけを見るので、英語エンジンを足してもそのまま使える。
// 「押してしまったキー」ではなく「押すべきだったキー（expectedKey）」で数える。
// 苦手なのは、押すべきキーの方だから（例: k を押すべきところで毎回 j を押す → 苦手は k）。

import type { KeystrokeLog } from "@/types/typing";

export interface MissKeyCount {
  /** 押すべきだったキー */
  readonly key: string;
  /** そのキーで間違えた回数 */
  readonly count: number;
}

/** 結果に出す上位の数（Phase 1 の決定: 上位3つ） */
export const TOP_MISS_KEY_LIMIT = 3;

/**
 * Shift の押し間違いか（英語の大文字、2026-11-18 おぐこう確定）。
 * 英語の記録は、押す場所で数えるので、押すべきキーを小文字で残す（keystrokeLog.ts の loggedExpectedKey）。
 * そのため、A を打つところで Shift を押し忘れて a を押したミスは「押すべき a・押した a」になり、
 * 何も知らない人には「a が苦手」に見える（Claude Code のレビュー 2df8f32 の「低」）。
 * 押した文字を小文字にすると押すべきキーと同じになるミス（Shift の押し忘れと、余計に押した Shift の両方）を、これと見なす。
 * 日本語のお題では起きない（日本語エンジンは大文字と小文字を区別しないので、同じ文字のキーはミスにならない）
 */
export function isShiftMiss(log: KeystrokeLog): boolean {
  return !log.isCorrect && /^[a-z]$/i.test(log.pressedKey) && log.pressedKey.toLowerCase() === log.expectedKey;
}

/** Shift の押し間違いの回数（結果の画面で、間違えやすいキーとは別に出す） */
export function countShiftMisses(logs: readonly KeystrokeLog[]): number {
  return logs.filter(isShiftMiss).length;
}

/**
 * 間違えやすい「押すべきキー」を、ミスの多い順に返す。
 * Shift の押し間違い（isShiftMiss）は数えない。キーの場所は合っているので、そのキーが苦手なわけではないため。
 * 結果の画面では、別に「Shift の押し間違い ◯回」と出す。苦手キー（weakKeys.ts）の数え方は変えない。
 * 同じ回数のときは、キーの文字順（a → z）に並べる。毎回同じ順に出るようにするため。
 * @param logs 打鍵ログ
 * @param limit 上位いくつまで返すか
 */
export function topMissedKeys(logs: readonly KeystrokeLog[], limit: number = TOP_MISS_KEY_LIMIT): MissKeyCount[] {
  if (limit <= 0) {
    return [];
  }
  const counts = new Map<string, number>();
  for (const log of logs) {
    if (!log.isCorrect && !isShiftMiss(log)) {
      counts.set(log.expectedKey, (counts.get(log.expectedKey) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, Math.trunc(limit));
}
