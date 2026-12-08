import { describe, expect, it } from "vitest";
// テスト実行（Vitest）には @/ の別名の設定が無いので、実体を読み込むものは相対パスにする
import { splitNumbers } from "./resultView";

describe("splitNumbers（数と単位を分ける）", () => {
  it("数と単位に分ける", () => {
    expect(splitNumbers("13 回")).toEqual([
      { text: "13", numeric: true },
      { text: " 回", numeric: false },
    ]);
    expect(splitNumbers("38.0 秒")).toEqual([
      { text: "38.0", numeric: true },
      { text: " 秒", numeric: false },
    ]);
    expect(splitNumbers("87.6%")).toEqual([
      { text: "87.6", numeric: true },
      { text: "%", numeric: false },
    ]);
  });

  it("数がいくつあっても分ける（弱点ヒットの「2 回（ひるみ 1.0 秒）」）", () => {
    expect(splitNumbers("2 回（ひるみ 1.0 秒）").map((part) => part.numeric)).toEqual([true, false, true, false]);
  });

  it("数の無い文字（「—」や「成功」）は、そのまま1つ", () => {
    expect(splitNumbers("—")).toEqual([{ text: "—", numeric: false }]);
    expect(splitNumbers("成功")).toEqual([{ text: "成功", numeric: false }]);
  });

  it("つなげると元の文字に戻る", () => {
    for (const text of ["13 回", "0.4 秒", "29.0", "98.1%", "2 回（ひるみ 0.4 秒）"]) {
      expect(splitNumbers(text).map((part) => part.text).join("")).toBe(text);
    }
  });
});
