// お題のデータ。画面とエンジンから切り離して、ここに置く。
// reading は「打つ内容」（日本語ならひらがな）。text は画面に見せる文字。
// 内容は仮置き（2026-10-14、AIが作成）。おぐこうの確認が要るものは docs/progress.md に書いてある。
// 英字の語（API など）は、英語エンジンができるまで、読みをひらがなにして日本語として打つ。

/** お題のカテゴリ。増やすときは、ここと TOPICS の両方に足す */
export type TopicCategory = "it" | "jobHunting" | "sports" | "games" | "entertainment";

export interface Topic {
  /** 画面に表示するお題 */
  readonly text: string;
  /** 打つ内容。日本語エンジンは、ひらがな（と長音・句読点）だけを受け付ける */
  readonly reading: string;
  /** カテゴリ */
  readonly category: TopicCategory;
}

/** 全部のお題。カテゴリごとに5個ずつ、この順に出す */
export const TOPICS: readonly Topic[] = [
  // IT用語
  { category: "it", text: "プログラミング", reading: "ぷろぐらみんぐ" },
  { category: "it", text: "データベース", reading: "でーたべーす" },
  { category: "it", text: "人工知能", reading: "じんこうちのう" },
  { category: "it", text: "クラウド", reading: "くらうど" },
  { category: "it", text: "API", reading: "えーぴーあい" },
  // 就活
  { category: "jobHunting", text: "面接", reading: "めんせつ" },
  { category: "jobHunting", text: "履歴書", reading: "りれきしょ" },
  { category: "jobHunting", text: "自己分析", reading: "じこぶんせき" },
  { category: "jobHunting", text: "内定", reading: "ないてい" },
  { category: "jobHunting", text: "エントリーシート", reading: "えんとりーしーと" },
  // スポーツ
  { category: "sports", text: "サッカー", reading: "さっかー" },
  { category: "sports", text: "野球", reading: "やきゅう" },
  { category: "sports", text: "全力疾走", reading: "ぜんりょくしっそう" },
  { category: "sports", text: "金メダル", reading: "きんめだる" },
  { category: "sports", text: "バスケットボール", reading: "ばすけっとぼーる" },
  // ゲーム
  { category: "games", text: "経験値", reading: "けいけんち" },
  { category: "games", text: "ボス戦", reading: "ぼすせん" },
  { category: "games", text: "セーブデータ", reading: "せーぶでーた" },
  { category: "games", text: "協力プレイ", reading: "きょうりょくぷれい" },
  { category: "games", text: "レベルアップ", reading: "れべるあっぷ" },
  // 娯楽
  { category: "entertainment", text: "映画館", reading: "えいがかん" },
  { category: "entertainment", text: "遊園地", reading: "ゆうえんち" },
  { category: "entertainment", text: "カラオケ", reading: "からおけ" },
  { category: "entertainment", text: "漫画", reading: "まんが" },
  { category: "entertainment", text: "温泉旅行", reading: "おんせんりょこう" },
];

/**
 * 次のお題の番号。最後まで行ったら、最初に戻る。
 * @param current いまのお題の番号（0 始まり）
 * @param total お題の数
 */
export function nextTopicIndex(current: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  // 範囲外の番号が来ても、0 〜 total-1 に収める（マイナスにも対応）
  const safe = ((Math.trunc(current) % total) + total) % total;
  return (safe + 1) % total;
}
