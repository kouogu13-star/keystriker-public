// 言語ごとの部品（2026-11-18、英語のお題を足すため）。
// 盤面（TypingBoard.tsx）は、言語によって違う4つのことを、ここを通して呼ぶ。
//   - エンジンを作る（日本語はローマ字の打ち方を判定する JapaneseEngine）
//   - CPU の進み方（1キーごとに、何文字目まで打ち終えたか）
//   - 弱点の印 ◆ を付ける文字の位置
// 盤面の「文字」は、日本語ならかな1文字、英語なら英字や空白1文字。進み具合は、どちらも打ち終えた文字の数で数える。

// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { EnglishEngine } from "../engines/english/englishEngine";
import { shownKeys, shownStrokeProgress } from "../engines/japanese/basicStrokes";
import { JapaneseEngine } from "../engines/japanese/japaneseEngine";
import type { BoardEngine, Language } from "../types/typing";
import { weakKanaIndexes } from "./weakPoints";

export interface LanguageKit {
  readonly language: Language;
  /** 1語ぶんのエンジンを作る。start でお題をセットしてから使う */
  createEngine(): BoardEngine;
  /** そのお題を打つときに押すキーの集まり（小文字） */
  typedKeys(reading: string): ReadonlySet<string>;
  /** 画面に見せている打ち方で1キーずつ打ったとき、各キーの後に打ち終えている文字の数（CPU の進み方に使う） */
  strokeProgress(reading: string): readonly number[];
  /** 弱点の印 ◆ を付ける文字の位置（0 始まり） */
  weakIndexes(reading: string, weakKeys: readonly string[]): ReadonlySet<number>;
}

export const japaneseKit: LanguageKit = {
  language: "ja",
  // 盤面に出す打ち方（次のキー・ローマ字の行）は、よく見かけるヘボン式（shi・tsu・ju）を先に見せる（2026-11-29）。
  // 判定はどの打ち方でも通る。CPU も同じ打ち方の打数で進む（2026-12-29）
  createEngine: () => new JapaneseEngine({ preferHepburn: true }),
  strokeProgress: shownStrokeProgress,
  typedKeys: shownKeys,
  weakIndexes: weakKanaIndexes,
};

/** 英語は1文字を1キーで打つ（大文字の Shift は数えない）。各キーの後に打ち終えている文字の数は 1, 2, 3, … */
export function englishStrokeProgress(reading: string): readonly number[] {
  return Array.from(reading).map((_, index) => index + 1);
}

/** 英語の弱点の印。苦手キーを押して打つ文字に付ける。大文字は小文字と同じキーとして見る（苦手キーは小文字で残っている） */
export function englishWeakIndexes(reading: string, weakKeys: readonly string[]): ReadonlySet<number> {
  const weak = new Set(weakKeys.map((key) => key.toLowerCase()));
  const indexes = new Set<number>();
  Array.from(reading).forEach((char, index) => {
    if (weak.has(char.toLowerCase())) {
      indexes.add(index);
    }
  });
  return indexes;
}

export const englishKit: LanguageKit = {
  language: "en",
  createEngine: () => new EnglishEngine(),
  strokeProgress: englishStrokeProgress,
  typedKeys: (reading) => new Set(Array.from(reading.toLowerCase())),
  weakIndexes: englishWeakIndexes,
};

/**
 * 苦手キーのうち、この試合のお題で弱点の印が1つでも付くものだけを残す（並びはそのまま）。
 * 記録は言語を混ぜて数えるので、英語で空白が苦手キーになると、日本語の試合では印がどこにも付かないのに
 * 「苦手キー: スペース」と出てしまう（Claude Code のレビュー 2df8f32 の「低」）。印の付かないキーは見せない
 */
export function weakKeysInMatch(kit: LanguageKit, readings: readonly string[], weakKeys: readonly string[]): string[] {
  return weakKeys.filter((key) => readings.some((reading) => kit.weakIndexes(reading, [key]).size > 0));
}

/** 言語から部品を引く。switch で全部書くので、言語を足して書き忘れると型エラーになる */
export function kitFor(language: Language): LanguageKit {
  switch (language) {
    case "ja":
      return japaneseKit;
    case "en":
      return englishKit;
  }
}
