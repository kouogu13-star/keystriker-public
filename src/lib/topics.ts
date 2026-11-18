// お題のデータ。画面とエンジンから切り離して、ここに置く。
// reading は「打つ内容」（日本語ならひらがな）。text は画面に見せる文字。
// 内容は仮置き（2026-10-14、AIが作成）。おぐこうの確認が要るものは docs/progress.md に書いてある。
// 日本語のお題の英字の語（API など）は、読みをひらがなにして日本語として打つ。英語のお題は下の TOPICS_EN。

import type { Language } from "../types/typing";

/** お題のカテゴリ。増やすときは、ここと TOPICS の両方に足す */
export type TopicCategory = "it" | "jobHunting" | "sports" | "games" | "entertainment";

export interface Topic {
  /**
   * お題を見分ける名前。「カテゴリのキー-2桁の番号」（例: "it-01"）。
   * 並び順から計算せず、データに直接書いておく。並びを変えても id が変わらないようにするため
   * （Phase 1.5 で、お題ごとの記録をこの id で結び付ける）
   */
  readonly id: string;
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
  { id: "it-01", category: "it", text: "プログラミング", reading: "ぷろぐらみんぐ" },
  { id: "it-02", category: "it", text: "データベース", reading: "でーたべーす" },
  { id: "it-03", category: "it", text: "人工知能", reading: "じんこうちのう" },
  { id: "it-04", category: "it", text: "クラウド", reading: "くらうど" },
  { id: "it-05", category: "it", text: "API", reading: "えーぴーあい" },
  // 就活
  { id: "jobHunting-01", category: "jobHunting", text: "面接", reading: "めんせつ" },
  { id: "jobHunting-02", category: "jobHunting", text: "履歴書", reading: "りれきしょ" },
  { id: "jobHunting-03", category: "jobHunting", text: "自己分析", reading: "じこぶんせき" },
  { id: "jobHunting-04", category: "jobHunting", text: "内定", reading: "ないてい" },
  { id: "jobHunting-05", category: "jobHunting", text: "エントリーシート", reading: "えんとりーしーと" },
  // スポーツ
  { id: "sports-01", category: "sports", text: "サッカー", reading: "さっかー" },
  { id: "sports-02", category: "sports", text: "野球", reading: "やきゅう" },
  { id: "sports-03", category: "sports", text: "全力疾走", reading: "ぜんりょくしっそう" },
  { id: "sports-04", category: "sports", text: "金メダル", reading: "きんめだる" },
  { id: "sports-05", category: "sports", text: "バスケットボール", reading: "ばすけっとぼーる" },
  // ゲーム
  { id: "games-01", category: "games", text: "経験値", reading: "けいけんち" },
  { id: "games-02", category: "games", text: "ボス戦", reading: "ぼすせん" },
  { id: "games-03", category: "games", text: "セーブデータ", reading: "せーぶでーた" },
  { id: "games-04", category: "games", text: "協力プレイ", reading: "きょうりょくぷれい" },
  { id: "games-05", category: "games", text: "レベルアップ", reading: "れべるあっぷ" },
  // 娯楽
  { id: "entertainment-01", category: "entertainment", text: "映画館", reading: "えいがかん" },
  { id: "entertainment-02", category: "entertainment", text: "遊園地", reading: "ゆうえんち" },
  { id: "entertainment-03", category: "entertainment", text: "カラオケ", reading: "からおけ" },
  { id: "entertainment-04", category: "entertainment", text: "漫画", reading: "まんが" },
  { id: "entertainment-05", category: "entertainment", text: "温泉旅行", reading: "おんせんりょこう" },
];

/**
 * 英語のお題（2026-11-18、AIが作成。おぐこうの確認が要る）。1語と、短い2〜3語（おぐこう確定）。大文字も打つ。
 * text（大きく見せる見出し）は日本語の意味、reading（打つ内容）は英語。英語を2回並べるより、意味が分かって遊べるため。
 * id は日本語と重ならないよう「en-」から始める（記録の topicId に残るため）
 */
export const TOPICS_EN: readonly Topic[] = [
  // IT用語
  { id: "en-it-01", category: "it", text: "データベース", reading: "database" },
  { id: "en-it-02", category: "it", text: "機械学習", reading: "machine learning" },
  { id: "en-it-03", category: "it", text: "ジャバスクリプト", reading: "JavaScript" },
  { id: "en-it-04", category: "it", text: "クラウドサーバー", reading: "cloud server" },
  { id: "en-it-05", category: "it", text: "API キー", reading: "API key" },
  // 就活
  { id: "en-jobHunting-01", category: "jobHunting", text: "面接", reading: "job interview" },
  { id: "en-jobHunting-02", category: "jobHunting", text: "履歴書", reading: "resume" },
  { id: "en-jobHunting-03", category: "jobHunting", text: "インターンシップ", reading: "internship" },
  { id: "en-jobHunting-04", category: "jobHunting", text: "合同説明会", reading: "career fair" },
  { id: "en-jobHunting-05", category: "jobHunting", text: "内定", reading: "job offer" },
  // スポーツ
  { id: "en-sports-01", category: "sports", text: "サッカー", reading: "soccer" },
  { id: "en-sports-02", category: "sports", text: "ホームラン", reading: "home run" },
  { id: "en-sports-03", category: "sports", text: "全力疾走", reading: "full sprint" },
  { id: "en-sports-04", category: "sports", text: "金メダル", reading: "gold medal" },
  { id: "en-sports-05", category: "sports", text: "バスケットボール", reading: "basketball" },
  // ゲーム
  { id: "en-games-01", category: "games", text: "レベルアップ", reading: "level up" },
  { id: "en-games-02", category: "games", text: "ボス戦", reading: "boss battle" },
  { id: "en-games-03", category: "games", text: "セーブデータ", reading: "save data" },
  { id: "en-games-04", category: "games", text: "ゲームオーバー", reading: "game over" },
  { id: "en-games-05", category: "games", text: "協力プレイ", reading: "co-op mode" },
  // 娯楽
  { id: "en-entertainment-01", category: "entertainment", text: "映画館", reading: "movie theater" },
  { id: "en-entertainment-02", category: "entertainment", text: "遊園地", reading: "theme park" },
  { id: "en-entertainment-03", category: "entertainment", text: "カラオケ", reading: "karaoke" },
  { id: "en-entertainment-04", category: "entertainment", text: "漫画", reading: "comic book" },
  { id: "en-entertainment-05", category: "entertainment", text: "温泉旅行", reading: "hot spring trip" },
];

/** 言語ごとのお題。switch で全部書くので、言語を足して書き忘れると型エラーになる */
export function topicsFor(language: Language): readonly Topic[] {
  switch (language) {
    case "ja":
      return TOPICS;
    case "en":
      return TOPICS_EN;
  }
}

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
