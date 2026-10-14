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
 * 間違えやすい「押すべきキー」を、ミスの多い順に返す。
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
    if (!log.isCorrect) {
      counts.set(log.expectedKey, (counts.get(log.expectedKey) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, Math.trunc(limit));
}
