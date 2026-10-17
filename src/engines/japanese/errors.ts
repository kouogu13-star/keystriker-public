// 日本語エンジンが投げるエラーの置き場所。
// 種類ごとに別の型にしてあるので、呼ぶ側は instanceof で見分けて、画面に適切な案内を出せる。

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

/**
 * 「次に押すべきキー」を順に押しても、お題を打ち切れなかったとき。
 * エンジンの不具合でしか起きない。CPU ライバルの進み方を作るとき（basicStrokes.ts）に投げる
 */
export class BasicStrokeError extends Error {
  readonly reading: string;

  constructor(reading: string) {
    super(`基本の打ち方で打ち切れませんでした: 「${reading}」`);
    this.name = "BasicStrokeError";
    this.reading = reading;
  }
}

/** start() を呼ぶ前に handleKey() を呼んだとき（使い方のミス） */
export class EngineNotStartedError extends Error {
  constructor() {
    super("start() を呼ぶ前に handleKey() が呼ばれました");
    this.name = "EngineNotStartedError";
  }
}
