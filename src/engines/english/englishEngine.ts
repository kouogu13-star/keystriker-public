// 英語エンジン（2026-11-18）。お題を1文字ずつ、押したキーの文字とそのまま比べる。
// 大文字も打つ（おぐこう確定 2026-11-18）。Shift+a で届く "A" と、お題の "A" が同じなら正しい。
// 打ち方が1つしかないので、日本語エンジンのような「解釈を複数持つ」仕組みは要らない。

import type { BoardEngine, EngineProgress, HandleKeyResult, Language } from "../../types/typing";
import { EmptyReadingError, EngineNotStartedError, UnsupportedCharacterError } from "../japanese/errors";

/** 打てる文字。半角の空白から ~ まで（キーボードで1キーか Shift+1キーで打てる文字） */
const TYPABLE = /^[\x20-\x7e]$/;

export class EnglishEngine implements BoardEngine {
  readonly language: Language = "en";
  private chars: readonly string[] = [];
  private position = 0;
  private started = false;

  /**
   * @param _text 画面に見せる文字（英語は reading と同じなので使わない）
   * @param reading 打つ内容
   * @throws EmptyReadingError 空のとき
   * @throws UnsupportedCharacterError 打てない文字（全角・改行など）があるとき
   */
  start(_text: string, reading: string): void {
    const chars = Array.from(reading);
    if (chars.length === 0) {
      throw new EmptyReadingError();
    }
    chars.forEach((char, index) => {
      if (!TYPABLE.test(char)) {
        throw new UnsupportedCharacterError(char, index);
      }
    });
    this.chars = chars;
    this.position = 0;
    this.started = true;
  }

  handleKey(key: string): HandleKeyResult {
    if (!this.started) {
      throw new EngineNotStartedError();
    }
    if (this.isFinished()) {
      return { isCorrect: false, isFinished: true };
    }
    if (key !== this.chars[this.position]) {
      return { isCorrect: false, isFinished: false };
    }
    this.position += 1;
    return { isCorrect: true, isFinished: this.isFinished() };
  }

  /** 次に押す文字。大文字ならそのまま "A" を返す（NEXT KEY に大文字で出すため。記録には小文字で残す） */
  peekExpectedKey(): string | null {
    if (!this.started || this.isFinished()) {
      return null;
    }
    return this.chars[this.position] ?? null;
  }

  isFinished(): boolean {
    return this.started && this.position >= this.chars.length;
  }

  getProgress(): EngineProgress {
    return { completedKana: this.position, totalKana: this.chars.length, typedInCurrentKana: "" };
  }
}
