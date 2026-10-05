import type { HandleKeyResult, InputEngine, Language } from "../../types/typing";
import { getRomajiCandidates } from "./romajiTable";

/** 読みの中に、まだ対応していない文字があるとき */
export class UnsupportedCharacterError extends Error {
  readonly character: string;
  /** 読みの中で、何文字目か（0 始まり） */
  readonly index: number;

  constructor(character: string, index: number) {
    super(`未対応の文字です: 「${character}」（${index + 1} 文字目）`);
    this.name = "UnsupportedCharacterError";
    this.character = character;
    this.index = index;
  }
}

/** 読みが空のとき */
export class EmptyReadingError extends Error {
  constructor() {
    super("読みが空です。1 文字以上のひらがなが必要です");
    this.name = "EmptyReadingError";
  }
}

/** start() を呼ぶ前に handleKey() を呼んだとき（使い方のミス） */
export class EngineNotStartedError extends Error {
  constructor() {
    super("start() を呼ぶ前に handleKey() が呼ばれました");
    this.name = "EngineNotStartedError";
  }
}

/** 画面の進捗表示に使う、打ち具合 */
export interface JapaneseEngineProgress {
  /** 打ち切ったかなの数 */
  readonly completedKana: number;
  /** お題のかなの数 */
  readonly totalKana: number;
  /** いま打っているかなについて、打ちかけのローマ字（例: 「し」を "s" まで打った → "s"） */
  readonly typedInCurrentKana: string;
}

/**
 * 日本語（ローマ字入力）の判定エンジン。画面には依存しない。
 *
 * 仕組み:
 *  1. お題の読み（ひらがな）を1文字ずつに分け、それぞれの打ち方の候補をテーブルから引く。
 *  2. キーが押されたら、「いま打っているかなの、どれかの候補の続き」になっているかを調べる。
 *  3. なっていれば正解。候補と完全に一致したら、そのかなを打ち切って次へ進む。
 *
 * 例: 「し」は "si" と "shi" の2通り。"s" を打つと、どちらの候補にも合うので正解。
 *     次に "h" を打てば "shi" の途中、"i" を打てば "si" で打ち切り。
 */
export class JapaneseEngine implements InputEngine {
  readonly language: Language = "ja";

  /** かなごとの打ち方の候補。例: 「ねこ」→ [["ne"], ["ko"]] */
  private candidatesPerKana: readonly (readonly string[])[] = [];
  /** いま何文字目のかなを打っているか（0 始まり） */
  private kanaIndex = 0;
  /** いま打っているかなの、打ちかけのローマ字 */
  private typed = "";
  private started = false;

  /**
   * お題をセットして、最初の状態にする。
   * @param _text 画面に表示するお題。この判定では使わない
   * @param reading 打つ内容（ひらがな）
   * @throws EmptyReadingError 読みが空のとき
   * @throws UnsupportedCharacterError 対応していない文字が入っているとき
   */
  start(_text: string, reading: string): void {
    // Array.from は、サロゲートペア（𠮷 のような文字）も1文字として数える
    const chars = Array.from(reading);
    if (chars.length === 0) {
      throw new EmptyReadingError();
    }

    const parsed: (readonly string[])[] = [];
    for (const [index, char] of chars.entries()) {
      const candidates = getRomajiCandidates(char);
      if (candidates === undefined) {
        throw new UnsupportedCharacterError(char, index);
      }
      parsed.push(candidates);
    }

    // すべて問題なく読めた後で、はじめて内部の状態を書き換える。
    // 途中で失敗しても、前の状態が壊れない。
    this.candidatesPerKana = parsed;
    this.kanaIndex = 0;
    this.typed = "";
    this.started = true;
  }

  /**
   * 1キー入力を判定する。
   * - 不正解のキーは状態を変えない（打ち直せる）。
   * - "Enter" や "Shift" のような複数文字のキー名は、判定の対象外（不正解として返すだけ）。
   * - 打ち切った後のキーは無視する（isCorrect は false、isFinished は true）。
   *   ミス数に数えたくなければ、呼ぶ側で isFinished を先に確認すること。
   * @throws EngineNotStartedError start() の前に呼んだとき
   */
  handleKey(key: string): HandleKeyResult {
    if (!this.started) {
      throw new EngineNotStartedError();
    }
    if (this.isFinished()) {
      return { isCorrect: false, isFinished: true };
    }
    if (key.length !== 1) {
      return { isCorrect: false, isFinished: false };
    }

    const next = this.typed + key.toLowerCase();
    const candidates = this.currentCandidates();

    if (!candidates.some((candidate) => candidate.startsWith(next))) {
      return { isCorrect: false, isFinished: false };
    }

    if (candidates.includes(next)) {
      // 候補と完全に一致した → このかなを打ち切って、次のかなへ
      this.kanaIndex += 1;
      this.typed = "";
    } else {
      this.typed = next;
    }
    return { isCorrect: true, isFinished: this.isFinished() };
  }

  /** 次に押すべきキー。候補が複数あるときは、先頭（基本の打ち方）の候補のキー。 */
  peekExpectedKey(): string | null {
    if (!this.started || this.isFinished()) {
      return null;
    }
    const candidate = this.currentCandidates().find((c) => c.startsWith(this.typed));
    if (candidate === undefined) {
      return null;
    }
    return candidate.charAt(this.typed.length);
  }

  /** お題を打ち切ったか */
  isFinished(): boolean {
    return this.started && this.kanaIndex >= this.candidatesPerKana.length;
  }

  /** 打ち具合（進捗バーなどの表示用） */
  getProgress(): JapaneseEngineProgress {
    return {
      completedKana: this.kanaIndex,
      totalKana: this.candidatesPerKana.length,
      typedInCurrentKana: this.typed,
    };
  }

  private currentCandidates(): readonly string[] {
    return this.candidatesPerKana[this.kanaIndex] ?? [];
  }
}
