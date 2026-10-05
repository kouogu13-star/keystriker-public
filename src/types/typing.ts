// 言語に依存しない「共通の型」を置く場所。
// ここが固まっていれば、日本語・英語のエンジンも、保存・分析も、同じ形のデータでつながる。

/** 対応言語。増やすときは、ここに足すだけ。 */
export type Language = "ja" | "en";

/** 1回のキー入力の記録（言語共通）。苦手キー分析の元データになる。 */
export interface KeystrokeLog {
  /** 押すべきだったキー（例: "a"）。候補が複数あるときは、先頭の候補のキー。 */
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

/** 1回のプレイ結果 */
export interface SessionRecord {
  readonly id: string;
  readonly language: Language;
  readonly startedAt: number;
  readonly logs: readonly KeystrokeLog[];
}

/**
 * 保存の窓口。
 * 最初はブラウザ内（IndexedDB）に保存し、後でDBに差し替えても、使う側のコードを変えずに済む。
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
