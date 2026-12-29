// 言語に依存しない「共通の型」を置く場所。
// ここが固まっていれば、日本語・英語のエンジンも、保存・分析も、同じ形のデータでつながる。

import type { CpuSpeedId } from "@/lib/cpuSpeed";

/** 対応言語。増やすときは、ここに足すだけ。 */
export type Language = "ja" | "en";

/** 1回のキー入力の記録（言語共通）。苦手キー分析の元データになる。 */
export interface KeystrokeLog {
  /**
   * 押すべきだったキー（例: "a"）。
   * - 正しく押したとき: 実際に押したキー（小文字）。shi で打つ人の h など、別の打ち方のキーもそのまま残る
   * - ミスしたとき: 盤面が記録した時点では、その時点の基本の打ち方のキー（候補の先頭。si の i など）。
   *   試合を打ち切った後に、そのあと同じ場所で正しく押したキーに直してから、記録と「間違えやすいキー」に使う
   * 決めているのは keystrokeLog.ts の loggedExpectedKey と attributeMissesToNextCorrectKey
   */
  readonly expectedKey: string;
  /** 実際に押されたキー */
  readonly pressedKey: string;
  /** 正解だったか */
  readonly isCorrect: boolean;
  /** 前のキーからの経過ミリ秒（最初の1打は null） */
  readonly intervalMs: number | null;
  /** 記録した時刻（Unix時間のミリ秒） */
  readonly timestamp: number;
}

/** そのとき競走した CPU。固定の3段階か、成長する CPU か */
export type SessionCpu =
  | {
      readonly kind: "fixed";
      readonly speed: CpuSpeedId;
      /** 打つ速さ（WPM） */
      readonly wpm: number;
      /** 0 から1キー目を押すまでのミリ秒 */
      readonly reactionMs: number;
    }
  | {
      readonly kind: "growing";
      readonly wpm: number;
      readonly reactionMs: number;
    };

/** ミスした1打。押すべきだったキーと、実際に押したキー */
export interface SessionMiss {
  readonly expected: string;
  readonly pressed: string;
}

/**
 * 1回のプレイ結果（保存する形）。
 * 時刻は2つの時計を分けて持つ（おぐこう確定 2026-10-21）。
 * - いつ打ったか（playedAt）は Date.now
 * - 何秒かかったか（durationMs・reactionMs）は performance.now の時計で測ったミリ秒
 * 測ったままの値を保存し、丸めるのは使うときだけ。打つ速さの WPM などは、ここから計算で出す。
 * 版（version）で形を見分ける。版1と版2の共通の部分がこれ
 */
interface SessionRecordBase {
  readonly id: string;
  readonly language: Language;
  /** お題の id（topics.ts） */
  readonly topicId: string;
  readonly cpu: SessionCpu;
  /** いつ打ったか（Date.now、打ち切った時刻） */
  readonly playedAt: number;
  /** カウントダウンの 0 から打ち切りまでのミリ秒。画面に出すタイム */
  readonly durationMs: number;
  /** カウントダウンの 0 から、最初に押したキーまでのミリ秒（反応時間）。ミスのキーでも数える */
  readonly reactionMs: number;
  /** 最初に押したキーが正しかったか。打つ速さの WPM で「1 を引くか」を決めるのに使う */
  readonly firstKeyCorrect: boolean;
  /** 正しく打ったキーの数 */
  readonly correctKeys: number;
  readonly misses: readonly SessionMiss[];
  /**
   * 試合の種類（2026-11-23〜）。BATTLE RACE の回だけ "battle" が入る。
   * 無い記録は通常レース（それより前の記録も、通常レースの記録も、この欄を持たない）。
   * 打つ速さや正確さは、どちらの種類でも自分の打鍵だけから測るので、成長する CPU や RECORD 画面には区別せずに使える
   */
  readonly mode?: GameMode;
  /** CPU との勝敗と差（2026-12-29〜）。それより前の記録は持たない。CPU が止まった時間は残していないので、後からは計算できない */
  readonly result?: SessionResult;
}

/** 記録に残す勝敗。gapTenths は差の大きさ（0.1秒単位の整数） */
export interface SessionResult {
  readonly outcome: "win" | "lose" | "draw";
  readonly gapTenths: number;
}

/** 試合の種類。通常レースと、攻撃と防御のある BATTLE RACE */
export type GameMode = "race" | "battle";

/** 版1（2026-10-23〜）。押すべきキーごとの回数を持たない */
export interface SessionRecordV1 extends SessionRecordBase {
  readonly version: 1;
}

/**
 * 版2（2026-10-26〜、C2 の苦手キーのため）。
 * 押すべきキーごとに、何回押すべきだったか（ミスした回も含む）を持つ。例: { "a": 4, "k": 2 }
 */
export interface SessionRecordV2 extends SessionRecordBase {
  readonly version: 2;
  readonly expectedCounts: Readonly<Record<string, number>>;
}

/** 1回のプレイ結果。新しく保存するのは版2。版1は読めるようにしておく */
export type SessionRecord = SessionRecordV1 | SessionRecordV2;

/**
 * 保存の窓口。
 * いまはブラウザ内（localStorage）に保存する。後でDBに差し替えても、使う側のコードを変えずに済む。
 */
export interface SessionRepository {
  save(session: SessionRecord): Promise<void>;
  findAll(): Promise<readonly SessionRecord[]>;
}

/** handleKey の結果 */
export interface HandleKeyResult {
  /** そのキーが、お題の続きとして正しかったか */
  readonly isCorrect: boolean;
  /** お題を打ち切ったか */
  readonly isFinished: boolean;
}

/** 入力判定エンジン。言語ごとに1つ実装する。 */
export interface InputEngine {
  readonly language: Language;
  /**
   * お題をセットして、最初の状態にする。
   * @param text 画面に表示するお題
   * @param reading 打つ内容。日本語ならひらがな。英語なら text と同じでよい
   */
  start(text: string, reading: string): void;
  /** 1キー入力を判定する。 */
  handleKey(key: string): HandleKeyResult;
  /** 次に押すべきキー。打ち切り後や開始前は null。KeystrokeLog の expectedKey に使う。 */
  peekExpectedKey(): string | null;
}

/**
 * 盤面が使う進み具合。「文字」は、日本語ならかな1文字、英語なら英字や空白1文字（名前は日本語エンジンから来ている）
 */
export interface EngineProgress {
  /** 打ち終えた文字の数（日本語の きゃ は 2 と数える） */
  readonly completedKana: number;
  /** お題の文字の数 */
  readonly totalKana: number;
  /** いま打っている文字について、打ちかけのキー（日本語の「し」を s まで打った → "s"。英語はいつも空） */
  readonly typedInCurrentKana: string;
}

/** 盤面で使うエンジン（languageKit.ts の createEngine が作る）。判定に加えて、打ち切ったかと進み具合を返す */
export interface BoardEngine extends InputEngine {
  isFinished(): boolean;
  getProgress(): EngineProgress;
  /**
   * いまの状態から最後まで打つときのキーの並び（日本語のローマ字を画面に出すため、2026-11-29）。
   * 英語は打つ文字がそのまま見えているので持たない
   */
  previewKeys?(): string;
}
