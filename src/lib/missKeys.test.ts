import { describe, expect, it } from "vitest";
import type { KeystrokeLog } from "@/types/typing";
import { topMissedKeys } from "./missKeys";

/** テスト用のログ。[押すべきキー, 押したキー] の組を並べる。同じなら正解 */
function logs(pairs: readonly (readonly [string, string])[]): KeystrokeLog[] {
  return pairs.map(([expectedKey, pressedKey], index) => ({
    expectedKey,
    pressedKey,
    isCorrect: expectedKey === pressedKey,
    intervalMs: index === 0 ? null : 100,
    timestamp: index * 100,
  }));
}

describe("topMissedKeys", () => {
  it("ミスが無ければ、空の配列", () => {
    expect(topMissedKeys(logs([["a", "a"], ["k", "k"]]))).toEqual([]);
  });

  it("ログが0件でも、空の配列", () => {
    expect(topMissedKeys([])).toEqual([]);
  });

  it("押してしまったキーではなく、押すべきだったキーで数える", () => {
    expect(topMissedKeys(logs([["k", "j"], ["k", "l"], ["k", "k"]]))).toEqual([{ key: "k", count: 2 }]);
  });

  it("ミスの多い順に、上位3つまで返す", () => {
    const result = topMissedKeys(
      logs([
        ["a", "s"],
        ["k", "j"],
        ["k", "j"],
        ["k", "j"],
        ["t", "r"],
        ["t", "r"],
        ["n", "m"],
        ["n", "m"],
        ["n", "m"],
        ["n", "m"],
      ]),
    );
    expect(result).toEqual([
      { key: "n", count: 4 },
      { key: "k", count: 3 },
      { key: "t", count: 2 },
    ]);
  });

  it("同じ回数なら、キーの文字順に並べる（毎回同じ順にする）", () => {
    const result = topMissedKeys(logs([["t", "r"], ["a", "s"], ["k", "j"], ["e", "w"]]));
    expect(result.map((item) => item.key)).toEqual(["a", "e", "k"]);
  });

  it("ミスのあるキーが3つ未満なら、あるぶんだけ返す", () => {
    expect(topMissedKeys(logs([["a", "s"], ["k", "j"]]))).toHaveLength(2);
  });

  it("上位の数を変えられる。0 以下なら空", () => {
    const sample = logs([["a", "s"], ["k", "j"], ["t", "r"]]);
    expect(topMissedKeys(sample, 1)).toEqual([{ key: "a", count: 1 }]);
    expect(topMissedKeys(sample, 0)).toEqual([]);
    expect(topMissedKeys(sample, -1)).toEqual([]);
  });
});
