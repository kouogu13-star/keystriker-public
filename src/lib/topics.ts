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

/**
 * 全部のお題。カテゴリごとに20個ずつ（5カテゴリで100個）、この順に並べる。
 * 2026-11-23 に、各カテゴリ5個から20個に増やした（06〜20 は AI が作成。おぐこうの確認が要る）。
 * 25個だと1試合10語を選ぶので、2〜3試合で全部の語を見終わってしまったため（おぐこうの試遊）
 */
export const TOPICS: readonly Topic[] = [
  // IT用語
  { id: "it-01", category: "it", text: "プログラミング", reading: "ぷろぐらみんぐ" },
  { id: "it-02", category: "it", text: "データベース", reading: "でーたべーす" },
  { id: "it-03", category: "it", text: "人工知能", reading: "じんこうちのう" },
  { id: "it-04", category: "it", text: "クラウド", reading: "くらうど" },
  { id: "it-05", category: "it", text: "API", reading: "えーぴーあい" },
  { id: "it-06", category: "it", text: "パスワード", reading: "ぱすわーど" },
  { id: "it-07", category: "it", text: "キーボード", reading: "きーぼーど" },
  { id: "it-08", category: "it", text: "ネットワーク", reading: "ねっとわーく" },
  { id: "it-09", category: "it", text: "アルゴリズム", reading: "あるごりずむ" },
  { id: "it-10", category: "it", text: "セキュリティ", reading: "せきゅりてぃ" },
  { id: "it-11", category: "it", text: "スマートフォン", reading: "すまーとふぉん" },
  { id: "it-12", category: "it", text: "検索エンジン", reading: "けんさくえんじん" },
  { id: "it-13", category: "it", text: "ダウンロード", reading: "だうんろーど" },
  { id: "it-14", category: "it", text: "バグ修正", reading: "ばぐしゅうせい" },
  { id: "it-15", category: "it", text: "ウェブサイト", reading: "うぇぶさいと" },
  { id: "it-16", category: "it", text: "情報処理", reading: "じょうほうしょり" },
  { id: "it-17", category: "it", text: "ソースコード", reading: "そーすこーど" },
  { id: "it-18", category: "it", text: "自動運転", reading: "じどううんてん" },
  { id: "it-19", category: "it", text: "半導体", reading: "はんどうたい" },
  { id: "it-20", category: "it", text: "通信速度", reading: "つうしんそくど" },
  // 就活
  { id: "jobHunting-01", category: "jobHunting", text: "面接", reading: "めんせつ" },
  { id: "jobHunting-02", category: "jobHunting", text: "履歴書", reading: "りれきしょ" },
  { id: "jobHunting-03", category: "jobHunting", text: "自己分析", reading: "じこぶんせき" },
  { id: "jobHunting-04", category: "jobHunting", text: "内定", reading: "ないてい" },
  { id: "jobHunting-05", category: "jobHunting", text: "エントリーシート", reading: "えんとりーしーと" },
  { id: "jobHunting-06", category: "jobHunting", text: "志望動機", reading: "しぼうどうき" },
  { id: "jobHunting-07", category: "jobHunting", text: "企業研究", reading: "きぎょうけんきゅう" },
  { id: "jobHunting-08", category: "jobHunting", text: "説明会", reading: "せつめいかい" },
  { id: "jobHunting-09", category: "jobHunting", text: "インターン", reading: "いんたーん" },
  { id: "jobHunting-10", category: "jobHunting", text: "グループ討論", reading: "ぐるーぷとうろん" },
  { id: "jobHunting-11", category: "jobHunting", text: "適性検査", reading: "てきせいけんさ" },
  { id: "jobHunting-12", category: "jobHunting", text: "リクルートスーツ", reading: "りくるーとすーつ" },
  { id: "jobHunting-13", category: "jobHunting", text: "初任給", reading: "しょにんきゅう" },
  { id: "jobHunting-14", category: "jobHunting", text: "業界研究", reading: "ぎょうかいけんきゅう" },
  { id: "jobHunting-15", category: "jobHunting", text: "最終面接", reading: "さいしゅうめんせつ" },
  // 16 は「ガクチカ」だったが、就活の言葉を知らない人に分かりにくいので差し替えた（2026-11-25、おぐこうが判断を任せた）
  { id: "jobHunting-16", category: "jobHunting", text: "自己PR", reading: "じこぴーあーる" },
  { id: "jobHunting-17", category: "jobHunting", text: "逆質問", reading: "ぎゃくしつもん" },
  { id: "jobHunting-18", category: "jobHunting", text: "OB訪問", reading: "おーびーほうもん" },
  { id: "jobHunting-19", category: "jobHunting", text: "社会人", reading: "しゃかいじん" },
  { id: "jobHunting-20", category: "jobHunting", text: "入社式", reading: "にゅうしゃしき" },
  // スポーツ
  { id: "sports-01", category: "sports", text: "サッカー", reading: "さっかー" },
  { id: "sports-02", category: "sports", text: "野球", reading: "やきゅう" },
  { id: "sports-03", category: "sports", text: "全力疾走", reading: "ぜんりょくしっそう" },
  { id: "sports-04", category: "sports", text: "金メダル", reading: "きんめだる" },
  { id: "sports-05", category: "sports", text: "バスケットボール", reading: "ばすけっとぼーる" },
  { id: "sports-06", category: "sports", text: "テニス", reading: "てにす" },
  { id: "sports-07", category: "sports", text: "マラソン", reading: "まらそん" },
  { id: "sports-08", category: "sports", text: "水泳", reading: "すいえい" },
  { id: "sports-09", category: "sports", text: "卓球", reading: "たっきゅう" },
  { id: "sports-10", category: "sports", text: "バレーボール", reading: "ばれーぼーる" },
  { id: "sports-11", category: "sports", text: "スリーポイント", reading: "すりーぽいんと" },
  { id: "sports-12", category: "sports", text: "逆転勝利", reading: "ぎゃくてんしょうり" },
  { id: "sports-13", category: "sports", text: "延長戦", reading: "えんちょうせん" },
  { id: "sports-14", category: "sports", text: "ゴールキーパー", reading: "ごーるきーぱー" },
  { id: "sports-15", category: "sports", text: "体育祭", reading: "たいいくさい" },
  { id: "sports-16", category: "sports", text: "世界記録", reading: "せかいきろく" },
  { id: "sports-17", category: "sports", text: "ストレッチ", reading: "すとれっち" },
  { id: "sports-18", category: "sports", text: "準決勝", reading: "じゅんけっしょう" },
  { id: "sports-19", category: "sports", text: "柔道", reading: "じゅうどう" },
  { id: "sports-20", category: "sports", text: "応援団", reading: "おうえんだん" },
  // ゲーム
  { id: "games-01", category: "games", text: "経験値", reading: "けいけんち" },
  { id: "games-02", category: "games", text: "ボス戦", reading: "ぼすせん" },
  { id: "games-03", category: "games", text: "セーブデータ", reading: "せーぶでーた" },
  { id: "games-04", category: "games", text: "協力プレイ", reading: "きょうりょくぷれい" },
  { id: "games-05", category: "games", text: "レベルアップ", reading: "れべるあっぷ" },
  { id: "games-06", category: "games", text: "ガチャ", reading: "がちゃ" },
  { id: "games-07", category: "games", text: "回復アイテム", reading: "かいふくあいてむ" },
  { id: "games-08", category: "games", text: "隠しステージ", reading: "かくしすてーじ" },
  { id: "games-09", category: "games", text: "ラスボス", reading: "らすぼす" },
  { id: "games-10", category: "games", text: "コントローラー", reading: "こんとろーらー" },
  { id: "games-11", category: "games", text: "対戦相手", reading: "たいせんあいて" },
  { id: "games-12", category: "games", text: "ランキング", reading: "らんきんぐ" },
  { id: "games-13", category: "games", text: "必殺技", reading: "ひっさつわざ" },
  { id: "games-14", category: "games", text: "ロールプレイング", reading: "ろーるぷれいんぐ" },
  { id: "games-15", category: "games", text: "オンライン対戦", reading: "おんらいんたいせん" },
  { id: "games-16", category: "games", text: "クリア特典", reading: "くりあとくてん" },
  { id: "games-17", category: "games", text: "宝箱", reading: "たからばこ" },
  { id: "games-18", category: "games", text: "魔法使い", reading: "まほうつかい" },
  { id: "games-19", category: "games", text: "裏技", reading: "うらわざ" },
  { id: "games-20", category: "games", text: "ゲーム実況", reading: "げーむじっきょう" },
  // 娯楽
  { id: "entertainment-01", category: "entertainment", text: "映画館", reading: "えいがかん" },
  { id: "entertainment-02", category: "entertainment", text: "遊園地", reading: "ゆうえんち" },
  { id: "entertainment-03", category: "entertainment", text: "カラオケ", reading: "からおけ" },
  { id: "entertainment-04", category: "entertainment", text: "漫画", reading: "まんが" },
  { id: "entertainment-05", category: "entertainment", text: "温泉旅行", reading: "おんせんりょこう" },
  { id: "entertainment-06", category: "entertainment", text: "水族館", reading: "すいぞくかん" },
  { id: "entertainment-07", category: "entertainment", text: "動物園", reading: "どうぶつえん" },
  { id: "entertainment-08", category: "entertainment", text: "花火大会", reading: "はなびたいかい" },
  { id: "entertainment-09", category: "entertainment", text: "ライブ会場", reading: "らいぶかいじょう" },
  { id: "entertainment-10", category: "entertainment", text: "アニメ", reading: "あにめ" },
  { id: "entertainment-11", category: "entertainment", text: "映画鑑賞", reading: "えいがかんしょう" },
  { id: "entertainment-12", category: "entertainment", text: "ボウリング", reading: "ぼうりんぐ" },
  { id: "entertainment-13", category: "entertainment", text: "ショッピング", reading: "しょっぴんぐ" },
  { id: "entertainment-14", category: "entertainment", text: "キャンプ", reading: "きゃんぷ" },
  { id: "entertainment-15", category: "entertainment", text: "お祭り", reading: "おまつり" },
  { id: "entertainment-16", category: "entertainment", text: "美術館", reading: "びじゅつかん" },
  { id: "entertainment-17", category: "entertainment", text: "ドラマ", reading: "どらま" },
  { id: "entertainment-18", category: "entertainment", text: "写真撮影", reading: "しゃしんさつえい" },
  { id: "entertainment-19", category: "entertainment", text: "食べ放題", reading: "たべほうだい" },
  { id: "entertainment-20", category: "entertainment", text: "夏休み", reading: "なつやすみ" },
];

/**
 * 英語のお題（2026-11-18、AIが作成。おぐこうの確認が要る）。1語と、短い2〜3語（おぐこう確定）。大文字も打つ。
 * text（大きく見せる見出し）は日本語の意味、reading（打つ内容）は英語。英語を2回並べるより、意味が分かって遊べるため。
 * id は日本語と重ならないよう「en-」から始める（記録の topicId に残るため）。
 * 2026-11-23 に、日本語と同じく各カテゴリ20個に増やした（06〜20 は AI が作成。おぐこうの確認が要る）
 */
export const TOPICS_EN: readonly Topic[] = [
  // IT用語
  { id: "en-it-01", category: "it", text: "データベース", reading: "database" },
  { id: "en-it-02", category: "it", text: "機械学習", reading: "machine learning" },
  { id: "en-it-03", category: "it", text: "ジャバスクリプト", reading: "JavaScript" },
  { id: "en-it-04", category: "it", text: "クラウドサーバー", reading: "cloud server" },
  { id: "en-it-05", category: "it", text: "API キー", reading: "API key" },
  { id: "en-it-06", category: "it", text: "パスワード", reading: "password" },
  { id: "en-it-07", category: "it", text: "キーボード", reading: "keyboard" },
  { id: "en-it-08", category: "it", text: "ネットワーク", reading: "network" },
  { id: "en-it-09", category: "it", text: "アルゴリズム", reading: "algorithm" },
  { id: "en-it-10", category: "it", text: "セキュリティ", reading: "security" },
  { id: "en-it-11", category: "it", text: "スマートフォン", reading: "smartphone" },
  { id: "en-it-12", category: "it", text: "検索エンジン", reading: "search engine" },
  { id: "en-it-13", category: "it", text: "ダウンロード", reading: "download" },
  { id: "en-it-14", category: "it", text: "バグ修正", reading: "bug fix" },
  { id: "en-it-15", category: "it", text: "ウェブサイト", reading: "website" },
  { id: "en-it-16", category: "it", text: "ソースコード", reading: "source code" },
  { id: "en-it-17", category: "it", text: "パイソン", reading: "Python" },
  { id: "en-it-18", category: "it", text: "USB メモリ", reading: "USB drive" },
  { id: "en-it-19", category: "it", text: "オープンソース", reading: "open source" },
  { id: "en-it-20", category: "it", text: "ログイン画面", reading: "login screen" },
  // 就活
  { id: "en-jobHunting-01", category: "jobHunting", text: "面接", reading: "job interview" },
  { id: "en-jobHunting-02", category: "jobHunting", text: "履歴書", reading: "resume" },
  { id: "en-jobHunting-03", category: "jobHunting", text: "インターンシップ", reading: "internship" },
  { id: "en-jobHunting-04", category: "jobHunting", text: "合同説明会", reading: "career fair" },
  { id: "en-jobHunting-05", category: "jobHunting", text: "内定", reading: "job offer" },
  { id: "en-jobHunting-06", category: "jobHunting", text: "志望動機", reading: "reason for applying" },
  { id: "en-jobHunting-07", category: "jobHunting", text: "説明会", reading: "info session" },
  { id: "en-jobHunting-08", category: "jobHunting", text: "初任給", reading: "starting salary" },
  { id: "en-jobHunting-09", category: "jobHunting", text: "リクルートスーツ", reading: "interview suit" },
  { id: "en-jobHunting-10", category: "jobHunting", text: "適性検査", reading: "aptitude test" },
  { id: "en-jobHunting-11", category: "jobHunting", text: "業界研究", reading: "industry research" },
  { id: "en-jobHunting-12", category: "jobHunting", text: "最終面接", reading: "final interview" },
  { id: "en-jobHunting-13", category: "jobHunting", text: "グループ討論", reading: "group discussion" },
  { id: "en-jobHunting-14", category: "jobHunting", text: "自己紹介", reading: "self-introduction" },
  { id: "en-jobHunting-15", category: "jobHunting", text: "名刺", reading: "business card" },
  { id: "en-jobHunting-16", category: "jobHunting", text: "締め切り", reading: "deadline" },
  { id: "en-jobHunting-17", category: "jobHunting", text: "正社員", reading: "full-time employee" },
  { id: "en-jobHunting-18", category: "jobHunting", text: "入社式", reading: "welcome ceremony" },
  { id: "en-jobHunting-19", category: "jobHunting", text: "社会人", reading: "working adult" },
  { id: "en-jobHunting-20", category: "jobHunting", text: "ポートフォリオ", reading: "portfolio" },
  // スポーツ
  { id: "en-sports-01", category: "sports", text: "サッカー", reading: "soccer" },
  { id: "en-sports-02", category: "sports", text: "ホームラン", reading: "home run" },
  { id: "en-sports-03", category: "sports", text: "全力疾走", reading: "full sprint" },
  { id: "en-sports-04", category: "sports", text: "金メダル", reading: "gold medal" },
  { id: "en-sports-05", category: "sports", text: "バスケットボール", reading: "basketball" },
  { id: "en-sports-06", category: "sports", text: "テニス", reading: "tennis" },
  { id: "en-sports-07", category: "sports", text: "マラソン", reading: "marathon" },
  { id: "en-sports-08", category: "sports", text: "水泳", reading: "swimming" },
  { id: "en-sports-09", category: "sports", text: "卓球", reading: "table tennis" },
  { id: "en-sports-10", category: "sports", text: "バレーボール", reading: "volleyball" },
  { id: "en-sports-11", category: "sports", text: "延長戦", reading: "overtime" },
  { id: "en-sports-12", category: "sports", text: "逆転勝利", reading: "comeback win" },
  { id: "en-sports-13", category: "sports", text: "ゴールキーパー", reading: "goalkeeper" },
  { id: "en-sports-14", category: "sports", text: "世界記録", reading: "world record" },
  { id: "en-sports-15", category: "sports", text: "準決勝", reading: "semifinal" },
  { id: "en-sports-16", category: "sports", text: "柔道", reading: "judo" },
  { id: "en-sports-17", category: "sports", text: "決勝ゴール", reading: "winning goal" },
  { id: "en-sports-18", category: "sports", text: "ストレッチ", reading: "stretching" },
  { id: "en-sports-19", category: "sports", text: "スタジアム", reading: "stadium" },
  { id: "en-sports-20", category: "sports", text: "審判", reading: "referee" },
  // ゲーム
  { id: "en-games-01", category: "games", text: "レベルアップ", reading: "level up" },
  { id: "en-games-02", category: "games", text: "ボス戦", reading: "boss battle" },
  { id: "en-games-03", category: "games", text: "セーブデータ", reading: "save data" },
  { id: "en-games-04", category: "games", text: "ゲームオーバー", reading: "game over" },
  { id: "en-games-05", category: "games", text: "協力プレイ", reading: "co-op mode" },
  { id: "en-games-06", category: "games", text: "回復アイテム", reading: "healing item" },
  { id: "en-games-07", category: "games", text: "隠しステージ", reading: "secret stage" },
  { id: "en-games-08", category: "games", text: "ラスボス", reading: "final boss" },
  { id: "en-games-09", category: "games", text: "コントローラー", reading: "controller" },
  { id: "en-games-10", category: "games", text: "ランキング", reading: "leaderboard" },
  { id: "en-games-11", category: "games", text: "必殺技", reading: "special move" },
  { id: "en-games-12", category: "games", text: "宝箱", reading: "treasure chest" },
  { id: "en-games-13", category: "games", text: "魔法使い", reading: "wizard" },
  { id: "en-games-14", category: "games", text: "裏技", reading: "cheat code" },
  { id: "en-games-15", category: "games", text: "実況配信", reading: "live stream" },
  { id: "en-games-16", category: "games", text: "オンライン対戦", reading: "online match" },
  { id: "en-games-17", category: "games", text: "体力ゲージ", reading: "health bar" },
  { id: "en-games-18", category: "games", text: "チュートリアル", reading: "tutorial" },
  { id: "en-games-19", category: "games", text: "ハイスコア", reading: "high score" },
  { id: "en-games-20", category: "games", text: "ガチャ", reading: "loot box" },
  // 娯楽
  { id: "en-entertainment-01", category: "entertainment", text: "映画館", reading: "movie theater" },
  { id: "en-entertainment-02", category: "entertainment", text: "遊園地", reading: "theme park" },
  { id: "en-entertainment-03", category: "entertainment", text: "カラオケ", reading: "karaoke" },
  { id: "en-entertainment-04", category: "entertainment", text: "漫画", reading: "comic book" },
  { id: "en-entertainment-05", category: "entertainment", text: "温泉旅行", reading: "hot spring trip" },
  { id: "en-entertainment-06", category: "entertainment", text: "水族館", reading: "aquarium" },
  { id: "en-entertainment-07", category: "entertainment", text: "動物園", reading: "zoo" },
  { id: "en-entertainment-08", category: "entertainment", text: "花火大会", reading: "fireworks show" },
  { id: "en-entertainment-09", category: "entertainment", text: "ライブ会場", reading: "concert venue" },
  { id: "en-entertainment-10", category: "entertainment", text: "アニメ", reading: "anime" },
  { id: "en-entertainment-11", category: "entertainment", text: "ボウリング", reading: "bowling" },
  { id: "en-entertainment-12", category: "entertainment", text: "ショッピング", reading: "shopping" },
  { id: "en-entertainment-13", category: "entertainment", text: "キャンプ", reading: "camping" },
  { id: "en-entertainment-14", category: "entertainment", text: "お祭り", reading: "festival" },
  { id: "en-entertainment-15", category: "entertainment", text: "美術館", reading: "art museum" },
  { id: "en-entertainment-16", category: "entertainment", text: "ドラマ", reading: "TV drama" },
  { id: "en-entertainment-17", category: "entertainment", text: "写真撮影", reading: "photo shoot" },
  { id: "en-entertainment-18", category: "entertainment", text: "食べ放題", reading: "buffet" },
  { id: "en-entertainment-19", category: "entertainment", text: "夏休み", reading: "summer vacation" },
  { id: "en-entertainment-20", category: "entertainment", text: "ボードゲーム", reading: "board game" },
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
