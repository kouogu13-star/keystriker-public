import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { englishKit, englishStrokeProgress, englishWeakIndexes, japaneseKit, kitFor, weakKeysInMatch } from "./languageKit";

describe("languageKit", () => {
  it("言語から部品を引ける", () => {
    expect(kitFor("ja")).toBe(japaneseKit);
    expect(kitFor("en")).toBe(englishKit);
  });

  it("部品が作るエンジンは、その言語のもの", () => {
    expect(japaneseKit.createEngine().language).toBe("ja");
    expect(englishKit.createEngine().language).toBe("en");
  });

  it("英語の CPU の進み方は、1キーで1文字", () => {
    expect(englishStrokeProgress("Go up")).toEqual([1, 2, 3, 4, 5]);
  });

  it("日本語の CPU は、画面に見せている打ち方の打数で進む（し は shi の3キー、2026-12-29）", () => {
    expect(japaneseKit.strokeProgress("しか")).toEqual([0, 0, 1, 1, 2]);
  });

  it("英語の弱点の印は、苦手キーで打つ文字に付く。大文字も同じキーとして見る", () => {
    expect([...englishWeakIndexes("Game over", ["g", "e"])]).toEqual([0, 3, 7]);
  });

  it("苦手キーが無ければ、印は付かない", () => {
    expect(englishWeakIndexes("game", []).size).toBe(0);
  });

  it("日本語の試合では、お題に出てこない苦手キー（英語の空白）は説明に出さない。並びは保つ", () => {
    expect(weakKeysInMatch(japaneseKit, ["かき", "さっかー"], [" ", "k", "a"])).toEqual(["k", "a"]);
  });

  it("英語の試合では、お題に空白があれば空白も出す", () => {
    expect(weakKeysInMatch(englishKit, ["game over"], [" ", "z"])).toEqual([" "]);
  });
});
